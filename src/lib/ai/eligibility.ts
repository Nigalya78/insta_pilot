import { prisma } from "@/lib/prisma";
import {
  ConversationControlMode,
  InstagramAccountStatus,
  MessageDirection,
  MessageSenderType,
  MessageType,
} from "@prisma/client";
import { isWithinMessagingWindow } from "@/lib/instagram/outbound-service";
import { getWorkspaceMonthlyQuotaStatus } from "./quota";

export type AutoReplyDecision =
  | "ELIGIBLE"
  | "HUMAN_TAKEOVER"
  | "AI_DISABLED"
  | "APPROVAL_REQUIRED"
  | "QUOTA_EXCEEDED"
  | "DUPLICATE_MESSAGE"
  | "MESSAGE_NOT_ELIGIBLE"
  | "UNSUPPORTED_MESSAGE";

export interface EligibilityEvaluationInput {
  senderType: MessageSenderType | string;
  direction: MessageDirection | string;
  messageType: MessageType | string;
  content: string | null;
  instagramAccountStatus: InstagramAccountStatus | string;
  hasPageId: boolean;
  lastInboundAt: Date | null;
  controlMode: ConversationControlMode | string;
  conversationIsAiEnabled: boolean;
  workspaceAiEnabled: boolean;
  autoReplyEnabled: boolean;
  requireHumanApproval: boolean;
  quotaExhausted: boolean;
  alreadyProcessed: boolean;
  /**
   * When true, `requireHumanApproval` does not block eligibility so the worker
   * can generate a draft for human review without auto-sending to Instagram.
   */
  allowDraftWhenApprovalRequired?: boolean;
}

export interface EligibilityResult {
  eligible: boolean;
  shouldGenerateDraftOnly: boolean;
  decision: AutoReplyDecision;
  reason: string;
}

/**
 * Pure, reusable automatic AI reply eligibility evaluator.
 */
export function evaluateAutoReplyEligibility(
  input: EligibilityEvaluationInput
): EligibilityResult {
  if (input.alreadyProcessed) {
    return {
      eligible: false,
      shouldGenerateDraftOnly: false,
      decision: "DUPLICATE_MESSAGE",
      reason: "Inbound message was already processed for an automatic AI reply.",
    };
  }

  if (input.direction !== MessageDirection.INBOUND || input.senderType !== MessageSenderType.CUSTOMER) {
    return {
      eligible: false,
      shouldGenerateDraftOnly: false,
      decision: "MESSAGE_NOT_ELIGIBLE",
      reason: "Only inbound customer messages qualify for automatic AI replies.",
    };
  }

  if (
    input.instagramAccountStatus !== InstagramAccountStatus.CONNECTED ||
    !input.hasPageId
  ) {
    return {
      eligible: false,
      shouldGenerateDraftOnly: false,
      decision: "MESSAGE_NOT_ELIGIBLE",
      reason: "Instagram account is not connected or missing Page ID.",
    };
  }

  if (!isWithinMessagingWindow(input.lastInboundAt)) {
    return {
      eligible: false,
      shouldGenerateDraftOnly: false,
      decision: "MESSAGE_NOT_ELIGIBLE",
      reason: "Conversation is outside Meta's 24-hour messaging window.",
    };
  }

  if (
    input.messageType !== MessageType.TEXT ||
    !input.content ||
    input.content.trim().length === 0
  ) {
    return {
      eligible: false,
      shouldGenerateDraftOnly: false,
      decision: "UNSUPPORTED_MESSAGE",
      reason: `Message type ${input.messageType} or empty text is not eligible for auto-reply.`,
    };
  }

  if (!input.workspaceAiEnabled || !input.autoReplyEnabled) {
    return {
      eligible: false,
      shouldGenerateDraftOnly: false,
      decision: "AI_DISABLED",
      reason: !input.workspaceAiEnabled
        ? "AI engine is disabled in workspace settings."
        : "Automatic DM replies are disabled in workspace settings.",
    };
  }

  if (
    input.controlMode === ConversationControlMode.HUMAN_ACTIVE ||
    input.controlMode === ConversationControlMode.PAUSED ||
    !input.conversationIsAiEnabled
  ) {
    return {
      eligible: false,
      shouldGenerateDraftOnly: false,
      decision: "HUMAN_TAKEOVER",
      reason: `Conversation control mode is ${input.controlMode} (isAiEnabled=${input.conversationIsAiEnabled}).`,
    };
  }

  if (input.quotaExhausted) {
    return {
      eligible: false,
      shouldGenerateDraftOnly: false,
      decision: "QUOTA_EXCEEDED",
      reason: "Workspace monthly AI reply quota is exhausted.",
    };
  }

  if (input.requireHumanApproval && !input.allowDraftWhenApprovalRequired) {
    return {
      eligible: false,
      shouldGenerateDraftOnly: true,
      decision: "APPROVAL_REQUIRED",
      reason: "Workspace requires human approval before sending AI replies.",
    };
  }

  return {
    eligible: true,
    shouldGenerateDraftOnly: Boolean(input.requireHumanApproval),
    decision: "ELIGIBLE",
    reason: input.requireHumanApproval
      ? "Eligible for AI draft generation awaiting human approval."
      : "Eligible for automatic AI reply.",
  };
}

/**
 * Loads authoritative database state for a tenant/conversation/message and
 * evaluates automatic AI reply eligibility.
 */
export async function checkAutoReplyEligibilityForMessage(options: {
  tenantId: string;
  conversationId: string;
  inboundMessageId: string;
  allowDraftWhenApprovalRequired?: boolean;
}): Promise<EligibilityResult> {
  const {
    tenantId,
    conversationId,
    inboundMessageId,
    allowDraftWhenApprovalRequired = true,
  } = options;

  const [conversation, message, aiSettings, quota, existingCompleted] = await Promise.all([
    prisma.conversation.findFirst({
      where: { id: conversationId, tenantId },
      include: { instagramAccount: true },
    }),
    prisma.message.findFirst({
      where: { id: inboundMessageId, conversationId, tenantId },
    }),
    prisma.workspaceAISettings.findUnique({
      where: { tenantId },
    }),
    getWorkspaceMonthlyQuotaStatus(tenantId),
    prisma.aIUsageLog.findFirst({
      where: {
        tenantId,
        inboundMessageId,
        isCompletedReply: true,
        status: "SUCCESS",
      },
      select: { id: true },
    }),
  ]);

  if (!conversation || !message) {
    return {
      eligible: false,
      shouldGenerateDraftOnly: false,
      decision: "MESSAGE_NOT_ELIGIBLE",
      reason: "Conversation or inbound message not found in workspace.",
    };
  }

  return evaluateAutoReplyEligibility({
    senderType: message.senderType,
    direction: message.direction,
    messageType: message.messageType,
    content: message.content,
    instagramAccountStatus: conversation.instagramAccount.status,
    hasPageId: Boolean(conversation.instagramAccount.pageId),
    lastInboundAt: message.externalTimestamp || message.createdAt,
    controlMode: conversation.controlMode,
    conversationIsAiEnabled: conversation.isAiEnabled,
    workspaceAiEnabled: aiSettings?.isEnabled ?? true,
    autoReplyEnabled: aiSettings?.autoReplyEnabled ?? false,
    requireHumanApproval: aiSettings?.requireHumanApproval ?? true,
    quotaExhausted: quota.exhausted,
    alreadyProcessed: Boolean(existingCompleted),
    allowDraftWhenApprovalRequired,
  });
}
