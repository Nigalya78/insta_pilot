import { prisma } from "@/lib/prisma";
import { assertTenantAccess } from "@/lib/tenant/context";
import { TenantRole, AITone } from "@prisma/client";
import { buildConversationContext } from "./context-builder";
import { buildSystemPrompt } from "./prompts";
import { getAIProvider } from "./provider";
import { StructuredAIResponseSchema, WorkspaceAISettingsUpdateSchema } from "./schemas";
import {
  AICompletionRequest,
  AIExecutionResult,
  AIMessage,
  StructuredAIResponse,
} from "./types";
import {
  AIValidationError,
  AIBaseError,
} from "./errors";
import { toolRegistry } from "./tools/registry";
import { getLanguageEntry } from "./language/language-registry";
import { estimateGeminiCostUsd, getWorkspaceMonthlyQuotaStatus } from "./quota";
import { z } from "zod";

export interface GenerateSuggestionOptions {
  userId: string;
  slug: string;
  conversationId: string;
  providerName?: string;
  model?: string;
}

export interface GenerateTenantSuggestionOptions {
  tenantId: string;
  conversationId: string;
  actorUserId?: string;
  actorRole?: TenantRole;
  providerName?: string;
  model?: string;
  inboundMessageId?: string;
  aiJobId?: string;
  markAsCompletedReply?: boolean;
}

/**
 * Generates an AI suggestion for an Instagram conversation.
 * Enforces multi-tenant isolation, RBAC, conversation control modes,
 * untrusted model output validation, and database usage logging.
 *
 * NOTE: NEVER sends messages directly and NEVER mutates orders/inventory.
 */
export async function generateConversationSuggestion(
  options: GenerateSuggestionOptions
): Promise<AIExecutionResult> {
  const { userId, slug, conversationId, providerName = "gemini", model } = options;

  // 1. Authorize workspace access
  const context = await assertTenantAccess(userId, slug);

  return generateConversationSuggestionForTenant({
    tenantId: context.tenant.id,
    conversationId,
    actorUserId: userId,
    actorRole: context.role,
    providerName,
    model,
    markAsCompletedReply: false,
  });
}

/**
 * Tenant-scoped AI orchestration core reused by both manual Inbox suggestions
 * and the automatic Instagram DM reply worker.
 */
export async function generateConversationSuggestionForTenant(
  options: GenerateTenantSuggestionOptions
): Promise<AIExecutionResult> {
  const {
    tenantId,
    conversationId,
    actorUserId = "system-ai-worker",
    actorRole = TenantRole.AGENT,
    providerName = "gemini",
    model,
    inboundMessageId,
    aiJobId,
    markAsCompletedReply = false,
  } = options;

  const startTime = Date.now();

  // 2. Build isolated context
  const aiContext = await buildConversationContext({
    tenantId,
    conversationId,
    maxMessages: 15,
  });

  const selectedModel = model || process.env.GEMINI_MODEL || "gemini-2.5-flash";

  // 3. Rule Check: Conversation control mode & AI enabled flag
  if (aiContext.controlMode !== "AI_ACTIVE" || !aiContext.isAiEnabled) {
    const reason = `Conversation control mode is ${aiContext.controlMode} (isAiEnabled: ${aiContext.isAiEnabled})`;
    
    // Log blocked attempt
    await prisma.aIUsageLog.create({
      data: {
        tenantId,
        conversationId,
        provider: providerName,
        model: selectedModel,
        status: "BLOCKED",
        durationMs: Date.now() - startTime,
        metadata: { reason },
      },
    });

    return {
      status: "BLOCKED",
      blockedReason: reason,
      durationMs: Date.now() - startTime,
      provider: providerName,
      model: selectedModel,
    };
  }

  // 4. Rule Check: Workspace-level AI enablement
  if (!aiContext.aiSettings.isEnabled) {
    const reason = "AI is disabled in workspace settings";

    await prisma.aIUsageLog.create({
      data: {
        tenantId,
        conversationId,
        provider: providerName,
        model: selectedModel,
        status: "BLOCKED",
        durationMs: Date.now() - startTime,
        metadata: { reason },
      },
    });

    return {
      status: "BLOCKED",
      blockedReason: reason,
      durationMs: Date.now() - startTime,
      provider: providerName,
      model: selectedModel,
    };
  }

  // 4.1 Language Safety & Confidence Check (Prompt 55)
  if (aiContext.detectedLanguage) {
    const langEntry = getLanguageEntry(aiContext.detectedLanguage.code);
    if (
      langEntry?.tier === "TIER_3_EMERGING_HANDOFF" ||
      aiContext.detectedLanguage.confidence < 0.6
    ) {
      const handoffReason =
        aiContext.detectedLanguage.confidence < 0.6
          ? "Low language confidence on customer message. Handing off to human agent to prevent misunderstanding."
          : `Customer enquiry in ${langEntry?.name || "unsupported language"}. Handoff to human agent recommended.`;

      const structuredResponse: StructuredAIResponse = {
        responseType: "HUMAN_HANDOFF",
        text: "This customer inquiry requires human agent attention.",
        intent: "HUMAN_HANDOFF",
        confidence: 0.95,
        clarificationFields: [],
        toolRequest: null,
        handoffReason,
      };

      await prisma.aIUsageLog.create({
        data: {
          tenantId,
          conversationId,
          provider: providerName,
          model: selectedModel,
          status: "SUCCESS",
          responseType: "HUMAN_HANDOFF",
          intent: "HUMAN_HANDOFF",
          durationMs: Date.now() - startTime,
          metadata: {
            language: aiContext.detectedLanguage.code,
            isCodeMixed: aiContext.detectedLanguage.isCodeMixed,
            uncertaintyType: "LANGUAGE_UNCERTAINTY",
            handoffReason,
          },
        },
      });

      return {
        status: "SUCCESS",
        response: structuredResponse,
        durationMs: Date.now() - startTime,
        provider: providerName,
        model: selectedModel,
      };
    }
  }

  // 5. Build prompt and format messages
  const systemPrompt = buildSystemPrompt(aiContext);

  const formattedMessages: AIMessage[] = aiContext.messages.map((m) => ({
    role: m.senderType === "CUSTOMER" ? "user" : "assistant",
    content: m.content,
  }));

  const completionRequest: AICompletionRequest = {
    systemPrompt,
    messages: formattedMessages,
    options: {
      model: selectedModel,
    },
  };

  const provider = getAIProvider(providerName);

  try {
    // 6. Invoke provider
    const completionResponse = await provider.generateStructuredResponse(completionRequest);

    // 7. Validate output with Zod (treating model output as untrusted)
    const validationResult = StructuredAIResponseSchema.safeParse(completionResponse.parsed);

    if (!validationResult.success) {
      throw new AIValidationError(
        `AI output failed schema validation: ${validationResult.error.message}`,
        validationResult.error.format()
      );
    }

    let structuredResponse: StructuredAIResponse = validationResult.data;

    // 8. Tool Execution Flow (Prompt 50):
    // If the model proposed a tool call to look up business facts, execute tool securely
    // and provide results back to the model for final customer answer formulation.
    if (structuredResponse.responseType === "TOOL_REQUEST" && structuredResponse.toolRequest) {
      const toolReq = structuredResponse.toolRequest;
      const toolExecution = await toolRegistry.executeTool(
        toolReq.toolName,
        toolReq.parameters,
        {
          tenantId,
          userId: actorUserId,
          conversationId,
          customerId: aiContext.customerId,
          role: actorRole,
        }
      );

      // Follow-up completion turn feeding the verified tool result back into the LLM
      const followUpMessages: AIMessage[] = [
        ...formattedMessages,
        {
          role: "assistant",
          content: JSON.stringify(structuredResponse),
        },
        {
          role: "user",
          content: `VERIFIED BACKEND DATA for tool "${toolReq.toolName}":\n${JSON.stringify(
            toolExecution.success ? toolExecution.data : { error: toolExecution.error }
          )}\n\nBased on these verified business facts, provide the final friendly response to the customer.`,
        },
      ];

      try {
        const followUpResponse = await provider.generateStructuredResponse({
          systemPrompt,
          messages: followUpMessages,
          options: { model: selectedModel },
        });

        const followUpValidation = StructuredAIResponseSchema.safeParse(followUpResponse.parsed);
        if (followUpValidation.success) {
          structuredResponse = followUpValidation.data;
        }
      } catch (followUpErr) {
        console.warn("Follow-up response after tool execution failed, retaining tool output:", followUpErr);
      }
    }

    // 9. Enforce workspace allowed response types
    if (!aiContext.aiSettings.allowedResponseTypes.includes(structuredResponse.responseType)) {
      structuredResponse = {
        responseType: "HUMAN_HANDOFF",
        text: "This customer inquiry requires manual team assistance.",
        intent: structuredResponse.intent || "DISALLOWED_RESPONSE_FALLBACK",
        confidence: structuredResponse.confidence || 0.5,
        clarificationFields: [],
        toolRequest: null,
        handoffReason: `Generated response type "${structuredResponse.responseType}" is not permitted in workspace settings.`,
      };
    }

    // 9. Persist usage log
    const estimatedCostUsd = estimateGeminiCostUsd(
      completionResponse.model,
      completionResponse.usage.promptTokens,
      completionResponse.usage.completionTokens
    );

    await prisma.aIUsageLog.create({
      data: {
        tenantId,
        conversationId,
        inboundMessageId: inboundMessageId ?? null,
        aiJobId: aiJobId ?? null,
        provider: completionResponse.provider,
        model: completionResponse.model,
        status: "SUCCESS",
        responseType: structuredResponse.responseType,
        intent: structuredResponse.intent,
        promptTokens: completionResponse.usage.promptTokens,
        completionTokens: completionResponse.usage.completionTokens,
        totalTokens: completionResponse.usage.totalTokens,
        estimatedCostUsd,
        isCompletedReply:
          markAsCompletedReply &&
          structuredResponse.responseType !== "HUMAN_HANDOFF" &&
          structuredResponse.responseType !== "NO_REPLY",
        durationMs: completionResponse.durationMs,
        metadata: {
          confidence: structuredResponse.confidence,
        },
      },
    });

    return {
      status: "SUCCESS",
      response: structuredResponse,
      usage: completionResponse.usage,
      durationMs: completionResponse.durationMs,
      provider: completionResponse.provider,
      model: completionResponse.model,
    };
  } catch (err: unknown) {
    const durationMs = Date.now() - startTime;
    const errorMessage = err instanceof Error ? err.message : String(err);

    // Log failure
    await prisma.aIUsageLog.create({
      data: {
        tenantId,
        conversationId,
        inboundMessageId: inboundMessageId ?? null,
        aiJobId: aiJobId ?? null,
        provider: providerName,
        model: selectedModel,
        status: "FAILED",
        isCompletedReply: false,
        durationMs,
        errorMessage: errorMessage.slice(0, 1000),
      },
    });

    if (err instanceof AIBaseError) {
      throw err;
    }

    return {
      status: "FAILED",
      error: errorMessage,
      durationMs,
      provider: providerName,
      model: selectedModel,
    };
  }
}

/**
 * Retrieves or initializes workspace AI settings.
 */
export async function getWorkspaceAISettings(userId: string, slug: string) {
  const context = await assertTenantAccess(userId, slug);
  const tenantId = context.tenant.id;

  let settings = await prisma.workspaceAISettings.findUnique({
    where: { tenantId },
  });

  if (!settings) {
    settings = await prisma.workspaceAISettings.create({
      data: {
        tenantId,
        isEnabled: true,
        tone: "FRIENDLY",
        language: "en",
        appLanguage: "en",
        requireHumanApproval: true,
      },
    });
  }

  return settings;
}

/**
 * Updates workspace AI settings (OWNER or ADMIN only).
 */
export async function updateWorkspaceAISettings(
  userId: string,
  slug: string,
  updates: z.infer<typeof WorkspaceAISettingsUpdateSchema>
) {
  const context = await assertTenantAccess(userId, slug, [TenantRole.OWNER, TenantRole.ADMIN]);
  const tenantId = context.tenant.id;

  const validData = WorkspaceAISettingsUpdateSchema.parse(updates);

  const settings = await prisma.workspaceAISettings.upsert({
    where: { tenantId },
    update: {
      ...(validData.isEnabled !== undefined && { isEnabled: validData.isEnabled }),
      ...(validData.tone !== undefined && { tone: validData.tone as AITone }),
      ...(validData.language !== undefined && { language: validData.language }),
      ...(validData.appLanguage !== undefined && { appLanguage: validData.appLanguage }),
      ...(validData.welcomeMessage !== undefined && { welcomeMessage: validData.welcomeMessage }),
      ...(validData.customInstructions !== undefined && { customInstructions: validData.customInstructions }),
      ...(validData.autoReplyEnabled !== undefined && { autoReplyEnabled: validData.autoReplyEnabled }),
      ...(validData.requireHumanApproval !== undefined && { requireHumanApproval: validData.requireHumanApproval }),
      ...(validData.planTier !== undefined && { planTier: validData.planTier }),
      ...(validData.monthlyReplyLimit !== undefined && { monthlyReplyLimit: validData.monthlyReplyLimit }),
      ...(validData.debounceMs !== undefined && { debounceMs: validData.debounceMs }),
      ...(validData.allowedResponseTypes !== undefined && { allowedResponseTypes: validData.allowedResponseTypes }),
    },
    create: {
      tenantId,
      isEnabled: validData.isEnabled ?? true,
      tone: (validData.tone as AITone) ?? "FRIENDLY",
      language: validData.language ?? "en",
      appLanguage: validData.appLanguage ?? "en",
      welcomeMessage: validData.welcomeMessage ?? null,
      customInstructions: validData.customInstructions ?? null,
      autoReplyEnabled: validData.autoReplyEnabled ?? false,
      requireHumanApproval: validData.requireHumanApproval ?? true,
      planTier: validData.planTier ?? "STARTER",
      monthlyReplyLimit: validData.monthlyReplyLimit ?? null,
      debounceMs: validData.debounceMs ?? 2500,
      allowedResponseTypes: validData.allowedResponseTypes ?? [
        "TEXT_REPLY",
        "CLARIFICATION",
        "TOOL_REQUEST",
        "HUMAN_HANDOFF",
        "NO_REPLY",
      ],
    },
  });

  return settings;
}

/**
 * Retrieves AI usage logs for a workspace with pagination.
 */
export async function getWorkspaceAIUsage(
  userId: string,
  slug: string,
  limit: number = 20
) {
  const context = await assertTenantAccess(userId, slug);
  const tenantId = context.tenant.id;

  const [logs, totals, quota, failedJobs] = await Promise.all([
    prisma.aIUsageLog.findMany({
      where: { tenantId },
      orderBy: { createdAt: "desc" },
      take: Math.min(limit, 50),
      include: {
        conversation: {
          select: {
            id: true,
            participantUsername: true,
            participantName: true,
          },
        },
      },
    }),
    prisma.aIUsageLog.aggregate({
      where: { tenantId },
      _sum: {
        promptTokens: true,
        completionTokens: true,
        totalTokens: true,
        estimatedCostUsd: true,
      },
      _count: {
        id: true,
      },
    }),
    getWorkspaceMonthlyQuotaStatus(tenantId),
    prisma.aIAutoReplyJob.findMany({
      where: { tenantId, status: { in: ["FAILED", "QUOTA_EXCEEDED"] } },
      orderBy: { updatedAt: "desc" },
      take: 10,
      select: {
        id: true,
        conversationId: true,
        status: true,
        errorCategory: true,
        lastError: true,
        attempts: true,
        updatedAt: true,
      },
    }),
  ]);

  return {
    logs,
    quota,
    failedJobs,
    summary: {
      totalRequests: totals._count.id,
      totalPromptTokens: totals._sum.promptTokens || 0,
      totalCompletionTokens: totals._sum.completionTokens || 0,
      totalTokens: totals._sum.totalTokens || 0,
      estimatedCostUsd: totals._sum.estimatedCostUsd || 0,
    },
  };
}

