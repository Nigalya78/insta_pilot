import { prisma } from "@/lib/prisma";
import { ConversationAIContext, ConversationMessageContext } from "./types";
import { TenantNotFoundError } from "@/lib/tenant/context";
import { AITone, BusinessCategory } from "@prisma/client";
import { retrieveRelevantKnowledge } from "./knowledge-retrieval";
import { getCartSummary } from "@/lib/order/conversational-cart";
import { detectLanguage } from "./language/language-detector";
import { INDIAN_LANGUAGE_REGISTRY } from "./language/language-registry";
import { SupportedLanguageCode } from "./language/language-types";

export interface BuildContextOptions {
  tenantId: string;
  conversationId: string;
  maxMessages?: number;
}

/**
 * Builds isolated, sanitized conversation context for AI processing.
 * Guarantees cross-tenant isolation and strict bounds on message history.
 */
export async function buildConversationContext(
  options: BuildContextOptions
): Promise<ConversationAIContext> {
  const { tenantId, conversationId, maxMessages = 15 } = options;

  // 1. Fetch conversation with strict tenant filter
  const conversation = await prisma.conversation.findFirst({
    where: {
      id: conversationId,
      tenantId,
    },
    include: {
      tenant: {
        include: {
          profile: true,
          policies: {
            where: { isActive: true },
          },
          aiSettings: true,
        },
      },
    },
  });

  if (!conversation) {
    throw new TenantNotFoundError(
      `Conversation not found or does not belong to the specified workspace`
    );
  }

  const { tenant } = conversation;

  // 2. Resolve or fallback business profile
  const business = {
    name: tenant.profile?.businessName || tenant.name,
    category: (tenant.profile?.businessCategory || tenant.category || "OTHER") as BusinessCategory,
    description: tenant.profile?.businessDescription || null,
    currency: tenant.profile?.currency || "INR",
    timezone: tenant.profile?.timezone || "Asia/Kolkata",
  };

  // 3. Resolve active business policies
  const policies = tenant.policies.map((p) => ({
    type: p.policyType,
    title: p.title,
    content: p.content,
  }));

  // 4. Resolve or default workspace AI settings
  const aiSettings = tenant.aiSettings || {
    isEnabled: true,
    tone: "FRIENDLY" as AITone,
    language: tenant.profile?.defaultLanguage || "en",
    welcomeMessage: null,
    customInstructions: null,
    requireHumanApproval: true,
    allowedResponseTypes: [
      "TEXT_REPLY",
      "CLARIFICATION",
      "TOOL_REQUEST",
      "HUMAN_HANDOFF",
      "NO_REPLY",
    ],
  };

  // 5. Query recent conversation messages bounded by maxMessages
  // Query desc to get the most recent, then reverse to preserve chronological order (oldest to newest)
  const rawMessages = await prisma.message.findMany({
    where: {
      conversationId: conversation.id,
      tenantId, // double-enforce tenant boundary
    },
    take: maxMessages,
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      senderType: true,
      direction: true,
      content: true,
      createdAt: true,
    },
  });

  const chronologicalMessages: ConversationMessageContext[] = rawMessages
    .reverse()
    .map((m) => ({
      id: m.id,
      senderType: m.senderType as "CUSTOMER" | "PAGE" | "SYSTEM",
      direction: m.direction as "INBOUND" | "OUTBOUND",
      content: sanitizeMessageContent(m.content || ""),
      createdAt: m.createdAt,
    }));

  // 6. RAG Retrieval: Look up verified knowledge base chunks matching the latest customer message
  const lastCustomerMessage = [...chronologicalMessages]
    .reverse()
    .find((m) => m.senderType === "CUSTOMER" && m.content.trim().length > 0);

  let retrievedKnowledge: Array<{
    chunkId: string;
    documentId: string;
    documentTitle: string;
    documentType: string;
    content: string;
    similarity: number;
  }> = [];

  if (lastCustomerMessage) {
    try {
      retrievedKnowledge = await retrieveRelevantKnowledge({
        tenantId,
        query: lastCustomerMessage.content,
        limit: 3,
        minSimilarity: 0.55,
      });
    } catch (ragErr) {
      console.warn("Failed to retrieve knowledge chunks for context:", ragErr);
    }
  }

  // 7. Automatic Language Detection on Latest Customer Message
  let detectedLangInfo = undefined;
  if (lastCustomerMessage) {
    const detection = detectLanguage(lastCustomerMessage.content, {
      previousLanguage: (conversation.detectedLanguage as SupportedLanguageCode) || "en",
    });

    detectedLangInfo = {
      code: detection.language,
      name: detection.languageName,
      nativeName:
        INDIAN_LANGUAGE_REGISTRY[detection.language as SupportedLanguageCode]?.nativeName ||
        detection.languageName,
      script: detection.script,
      isCodeMixed: detection.isCodeMixed,
      confidence: detection.confidence,
    };

    // Update conversation record asynchronously if language changed with good confidence
    if (
      detection.confidenceLevel !== "LOW" &&
      conversation.detectedLanguage !== detection.language
    ) {
      prisma.conversation
        .update({
          where: { id: conversationId },
          data: {
            detectedLanguage: detection.language,
            languageConfidence: detection.confidence,
          },
        })
        .catch(() => {});
    }
  }

  // 8. Active Conversation Cart Context
  let cartSummary = undefined;
  try {
    const summary = await getCartSummary(tenantId, conversationId);
    cartSummary = {
      itemCount: summary.itemCount,
      subtotal: summary.subtotal,
      totalAmount: summary.totalAmount,
      items: summary.items.map((it) => ({
        productName: it.productName,
        variantName: it.variantName,
        quantity: it.quantity,
        unitPrice: it.unitPrice,
        lineTotal: it.lineTotal,
      })),
      missingFields: summary.missingFields,
      canPlaceOrder: summary.canPlaceOrder,
      createdOrderId: summary.createdOrderId,
    };
  } catch {
    // Graceful fallback for mock tests or offline DB
  }

  return {
    tenantId,
    conversationId,
    customerId: conversation.customerId,
    controlMode: conversation.controlMode,
    isAiEnabled: conversation.isAiEnabled,
    participantUsername: conversation.participantUsername,
    participantName: conversation.participantName,
    business,
    policies,
    retrievedKnowledge,
    detectedLanguage: detectedLangInfo,
    cart: cartSummary,
    aiSettings: {
      isEnabled: aiSettings.isEnabled,
      tone: aiSettings.tone,
      language: aiSettings.language,
      welcomeMessage: aiSettings.welcomeMessage,
      customInstructions: aiSettings.customInstructions,
      requireHumanApproval: aiSettings.requireHumanApproval,
      allowedResponseTypes: aiSettings.allowedResponseTypes,
    },
    messages: chronologicalMessages,
  };
}

/**
 * Sanitizes message content to remove accidental sensitive credentials or truncate excessive length.
 */
function sanitizeMessageContent(text: string): string {
  if (!text) return "";
  // Truncate individual messages to max 1000 characters to prevent prompt injection or context blowup
  let cleaned = text.length > 1000 ? text.slice(0, 1000) + " [truncated]" : text;
  // Mask potential credit card patterns (16 digits with hyphens/spaces)
  cleaned = cleaned.replace(/\b(?:\d[ -]*?){13,16}\b/g, "[MASKED_CARD]");
  return cleaned;
}

