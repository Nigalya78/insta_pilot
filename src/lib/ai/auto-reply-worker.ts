import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";
import { checkAutoReplyEligibilityForMessage, AutoReplyDecision } from "./eligibility";
import { generateConversationSuggestionForTenant } from "./ai-service";
import {
  sendAIOutboundInstagramMessage,
  HumanTakeoverCancelledError,
} from "@/lib/instagram/outbound-service";
import {
  AIConfigurationError,
  AIRateLimitError,
  AITimeoutError,
} from "./errors";
import {
  MessagingWindowExpiredError,
  RateLimitExceededError,
  TokenExpiredOrRevokedError,
} from "@/lib/instagram/graph-api-client";

export interface EnqueueAutoReplyResult {
  enqueued: boolean;
  jobId?: string;
  batched?: boolean;
  decision: AutoReplyDecision;
  reason: string;
}

export interface ProcessJobsResult {
  checkedCount: number;
  completedCount: number;
  draftCount: number;
  cancelledCount: number;
  failedCount: number;
  retriedCount: number;
  quotaExceededCount: number;
}

function classifyError(err: unknown): {
  category: string;
  isPermanent: boolean;
  message: string;
} {
  const message = err instanceof Error ? err.message : String(err);

  if (err instanceof AIConfigurationError) {
    return { category: "AI_CONFIG_ERROR", isPermanent: true, message };
  }
  if (err instanceof TokenExpiredOrRevokedError) {
    return { category: "INSTAGRAM_TOKEN_EXPIRED", isPermanent: true, message };
  }
  if (err instanceof MessagingWindowExpiredError) {
    return { category: "META_WINDOW_EXPIRED", isPermanent: true, message };
  }
  if (err instanceof AIRateLimitError || err instanceof RateLimitExceededError) {
    return { category: "RATE_LIMIT", isPermanent: false, message };
  }
  if (err instanceof AITimeoutError) {
    return { category: "AI_TIMEOUT", isPermanent: false, message };
  }
  return { category: "TRANSIENT_ERROR", isPermanent: false, message };
}

/**
 * Evaluates eligibility and enqueues (or batches into) a durable AIAutoReplyJob
 * with a configurable debounce window (default 2500ms).
 */
export async function enqueueAutoReplyJob(options: {
  tenantId: string;
  conversationId: string;
  inboundMessageId: string;
  debounceMsOverride?: number;
}): Promise<EnqueueAutoReplyResult> {
  const { tenantId, conversationId, inboundMessageId, debounceMsOverride } = options;

  const eligibility = await checkAutoReplyEligibilityForMessage({
    tenantId,
    conversationId,
    inboundMessageId,
    allowDraftWhenApprovalRequired: true,
  });

  logger.info("AI auto-reply eligibility evaluated", {
    tenantId,
    conversationId,
    inboundMessageId,
    decision: eligibility.decision,
  });

  if (!eligibility.eligible) {
    if (eligibility.decision === "QUOTA_EXCEEDED") {
      await prisma.aIAutoReplyJob.upsert({
        where: { idempotencyKey: `auto_reply_msg:${inboundMessageId}` },
        update: {},
        create: {
          tenantId,
          conversationId,
          triggerMessageId: inboundMessageId,
          messageIds: [inboundMessageId],
          status: "QUOTA_EXCEEDED",
          idempotencyKey: `auto_reply_msg:${inboundMessageId}`,
          errorCategory: "QUOTA_EXCEEDED",
          lastError: eligibility.reason,
          completedAt: new Date(),
        },
      });
      await prisma.conversation.updateMany({
        where: { id: conversationId, tenantId },
        data: { lastAutoReplyError: eligibility.reason },
      });
    }

    return {
      enqueued: false,
      decision: eligibility.decision,
      reason: eligibility.reason,
    };
  }

  const aiSettings = await prisma.workspaceAISettings.findUnique({
    where: { tenantId },
    select: { debounceMs: true },
  });

  const debounceMs =
    typeof debounceMsOverride === "number"
      ? debounceMsOverride
      : (aiSettings?.debounceMs ?? 2500);
  const scheduledFor = new Date(Date.now() + Math.max(0, debounceMs));

  // Batch consecutive inbound messages if a PENDING job already exists for this conversation
  const existingPending = await prisma.aIAutoReplyJob.findFirst({
    where: {
      tenantId,
      conversationId,
      status: "PENDING",
    },
    orderBy: { createdAt: "desc" },
  });

  if (existingPending) {
    const mergedIds = existingPending.messageIds.includes(inboundMessageId)
      ? existingPending.messageIds
      : [...existingPending.messageIds, inboundMessageId];

    const updated = await prisma.aIAutoReplyJob.update({
      where: { id: existingPending.id },
      data: {
        triggerMessageId: inboundMessageId,
        messageIds: mergedIds,
        scheduledFor,
      },
    });

    return {
      enqueued: true,
      jobId: updated.id,
      batched: true,
      decision: eligibility.decision,
      reason: "Batched into pending debounced AI auto-reply job.",
    };
  }

  const created = await prisma.aIAutoReplyJob.upsert({
    where: { idempotencyKey: `auto_reply_msg:${inboundMessageId}` },
    update: {},
    create: {
      tenantId,
      conversationId,
      triggerMessageId: inboundMessageId,
      messageIds: [inboundMessageId],
      status: "PENDING",
      scheduledFor,
      idempotencyKey: `auto_reply_msg:${inboundMessageId}`,
    },
  });

  return {
    enqueued: true,
    jobId: created.id,
    batched: false,
    decision: eligibility.decision,
    reason: eligibility.reason,
  };
}

/**
 * Processes a single durable AIAutoReplyJob safely with atomic claiming,
 * human takeover checks, tool execution, outbound Meta dispatch, and retries.
 */
export async function processSingleAIAutoReplyJob(
  jobId: string,
  options?: { providerName?: string }
): Promise<{
  outcome:
    | "COMPLETED"
    | "APPROVAL_DRAFT"
    | "CANCELLED"
    | "QUOTA_EXCEEDED"
    | "RETRIED"
    | "FAILED"
    | "SKIPPED";
  error?: string;
}> {
  const now = new Date();

  // Atomic claim so concurrent workers never execute the same job twice
  const claimed = await prisma.aIAutoReplyJob.updateMany({
    where: {
      id: jobId,
      status: "PENDING",
    },
    data: {
      status: "PROCESSING",
      lockedAt: now,
      attempts: { increment: 1 },
    },
  });

  if (claimed.count === 0) {
    return { outcome: "SKIPPED" };
  }

  const job = await prisma.aIAutoReplyJob.findUnique({
    where: { id: jobId },
  });

  if (!job) {
    return { outcome: "SKIPPED" };
  }

  try {
    // Re-check eligibility at execution time
    const eligibility = await checkAutoReplyEligibilityForMessage({
      tenantId: job.tenantId,
      conversationId: job.conversationId,
      inboundMessageId: job.triggerMessageId,
      allowDraftWhenApprovalRequired: true,
    });

    if (!eligibility.eligible) {
      if (eligibility.decision === "QUOTA_EXCEEDED") {
        await prisma.aIAutoReplyJob.update({
          where: { id: job.id },
          data: {
            status: "QUOTA_EXCEEDED",
            errorCategory: "QUOTA_EXCEEDED",
            lastError: eligibility.reason,
            completedAt: new Date(),
          },
        });
        await prisma.conversation.updateMany({
          where: { id: job.conversationId, tenantId: job.tenantId },
          data: { lastAutoReplyError: eligibility.reason },
        });
        return { outcome: "QUOTA_EXCEEDED", error: eligibility.reason };
      }

      await prisma.aIAutoReplyJob.update({
        where: { id: job.id },
        data: {
          status: "CANCELLED",
          errorCategory: eligibility.decision,
          lastError: eligibility.reason,
          completedAt: new Date(),
        },
      });
      return { outcome: "CANCELLED", error: eligibility.reason };
    }

    const isDraftOnly = eligibility.shouldGenerateDraftOnly;

    const aiResult = await generateConversationSuggestionForTenant({
      tenantId: job.tenantId,
      conversationId: job.conversationId,
      providerName: options?.providerName,
      inboundMessageId: job.triggerMessageId,
      aiJobId: job.id,
      markAsCompletedReply: !isDraftOnly,
    });

    if (aiResult.status === "BLOCKED") {
      await prisma.aIAutoReplyJob.update({
        where: { id: job.id },
        data: {
          status: "CANCELLED",
          errorCategory: "AI_BLOCKED",
          lastError: aiResult.blockedReason || "Blocked by conversation rules",
          completedAt: new Date(),
        },
      });
      return { outcome: "CANCELLED", error: aiResult.blockedReason };
    }

    if (aiResult.status === "FAILED" || !aiResult.response) {
      throw new Error(aiResult.error || "AI generation returned empty response");
    }

    const { response } = aiResult;

    // Handle HUMAN_HANDOFF or NO_REPLY safely without sending an automated DM
    if (response.responseType === "HUMAN_HANDOFF" || response.responseType === "NO_REPLY") {
      await prisma.conversation.updateMany({
        where: { id: job.conversationId, tenantId: job.tenantId },
        data: {
          pendingAiDraft: {
            type: response.responseType,
            text: response.text,
            intent: response.intent,
            confidence: response.confidence,
            handoffReason: response.handoffReason || null,
            jobId: job.id,
            inboundMessageId: job.triggerMessageId,
            generatedAt: new Date().toISOString(),
          },
        },
      });

      await prisma.aIAutoReplyJob.update({
        where: { id: job.id },
        data: {
          status: "COMPLETED",
          draftText: response.text,
          completedAt: new Date(),
        },
      });

      return { outcome: "COMPLETED" };
    }

    // When requireHumanApproval is enabled, save as draft for seller review instead of sending
    if (isDraftOnly) {
      await prisma.conversation.updateMany({
        where: { id: job.conversationId, tenantId: job.tenantId },
        data: {
          pendingAiDraft: {
            type: response.responseType,
            text: response.text,
            intent: response.intent,
            confidence: response.confidence,
            jobId: job.id,
            inboundMessageId: job.triggerMessageId,
            generatedAt: new Date().toISOString(),
          },
          lastAutoReplyError: null,
        },
      });

      await prisma.aIAutoReplyJob.update({
        where: { id: job.id },
        data: {
          status: "APPROVAL_DRAFT",
          draftText: response.text,
          completedAt: new Date(),
        },
      });

      return { outcome: "APPROVAL_DRAFT" };
    }

    // Send automatic reply via official Meta Graph API (re-verifies takeover right before send)
    const sent = await sendAIOutboundInstagramMessage({
      tenantId: job.tenantId,
      conversationId: job.conversationId,
      text: response.text,
      aiJobId: job.id,
      inboundMessageId: job.triggerMessageId,
      idempotencyKey: `auto_reply_job:${job.id}`,
    });

    await prisma.aIAutoReplyJob.update({
      where: { id: job.id },
      data: {
        status: "COMPLETED",
        outboundMessageId: sent.message.id,
        completedAt: new Date(),
      },
    });

    logger.info("AI auto-reply sent successfully", {
      aiJobId: job.id,
      tenantId: job.tenantId,
      conversationId: job.conversationId,
      inboundMessageId: job.triggerMessageId,
      outboundMessageId: sent.message.id,
    });

    return { outcome: "COMPLETED" };
  } catch (err: unknown) {
    if (err instanceof HumanTakeoverCancelledError) {
      await prisma.aIAutoReplyJob.update({
        where: { id: job.id },
        data: {
          status: "CANCELLED",
          errorCategory: "HUMAN_TAKEOVER",
          lastError: err.message,
          completedAt: new Date(),
        },
      });
      return { outcome: "CANCELLED", error: err.message };
    }

    const classified = classifyError(err);
    const canRetry = !classified.isPermanent && job.attempts < job.maxAttempts;

    if (canRetry) {
      const backoffMs = Math.pow(2, job.attempts) * 5000;
      const nextRetryAt = new Date(Date.now() + backoffMs);
      await prisma.aIAutoReplyJob.update({
        where: { id: job.id },
        data: {
          status: "PENDING",
          errorCategory: classified.category,
          lastError: classified.message.slice(0, 1000),
          nextRetryAt,
          scheduledFor: nextRetryAt,
          lockedAt: null,
        },
      });
      return { outcome: "RETRIED", error: classified.message };
    }

    await prisma.aIAutoReplyJob.update({
      where: { id: job.id },
      data: {
        status: "FAILED",
        errorCategory: classified.category,
        lastError: classified.message.slice(0, 1000),
        completedAt: new Date(),
      },
    });

    await prisma.conversation.updateMany({
      where: { id: job.conversationId, tenantId: job.tenantId },
      data: { lastAutoReplyError: classified.message.slice(0, 500) },
    });

    logger.error("AI auto-reply job failed terminally", {
      aiJobId: job.id,
      tenantId: job.tenantId,
      conversationId: job.conversationId,
      errorCategory: classified.category,
      attempts: job.attempts,
    });

    return { outcome: "FAILED", error: classified.message };
  }
}

/**
 * Sweeps due PENDING AIAutoReplyJobs whose debounce/retry window has elapsed.
 * Safe for Vercel Cron and concurrent serverless invocations.
 */
export async function processDueAIAutoReplyJobs(options?: {
  batchSize?: number;
  providerName?: string;
}): Promise<ProcessJobsResult> {
  const batchSize = Math.min(options?.batchSize || 15, 50);
  const now = new Date();

  const dueJobs = await prisma.aIAutoReplyJob.findMany({
    where: {
      status: "PENDING",
      scheduledFor: { lte: now },
      OR: [{ nextRetryAt: null }, { nextRetryAt: { lte: now } }],
    },
    orderBy: { scheduledFor: "asc" },
    take: batchSize,
    select: { id: true },
  });

  const stats: ProcessJobsResult = {
    checkedCount: dueJobs.length,
    completedCount: 0,
    draftCount: 0,
    cancelledCount: 0,
    failedCount: 0,
    retriedCount: 0,
    quotaExceededCount: 0,
  };

  for (const job of dueJobs) {
    const res = await processSingleAIAutoReplyJob(job.id, {
      providerName: options?.providerName,
    });
    switch (res.outcome) {
      case "COMPLETED":
        stats.completedCount++;
        break;
      case "APPROVAL_DRAFT":
        stats.draftCount++;
        break;
      case "CANCELLED":
        stats.cancelledCount++;
        break;
      case "QUOTA_EXCEEDED":
        stats.quotaExceededCount++;
        break;
      case "RETRIED":
        stats.retriedCount++;
        break;
      case "FAILED":
        stats.failedCount++;
        break;
    }
  }

  return stats;
}
