import { prisma } from "@/lib/prisma";
import { assertTenantAccess } from "@/lib/tenant/context";
import {
  TenantRole,
  InstagramAccountStatus,
  MessageDirection,
  MessageDeliveryStatus,
  MessageType,
  MessageSenderType,
  ConversationStatus,
  type Message,
} from "@prisma/client";
import { decryptToken } from "./crypto";
import {
  MetaGraphApiClient,
  TokenExpiredOrRevokedError,
  MessagingWindowExpiredError,
} from "./graph-api-client";

export interface SendMessageOptions {
  userId: string;
  slug: string;
  conversationId: string;
  text: string;
  idempotencyKey?: string;
}

export interface OutboundMessageResult {
  message: Message;
  externalMessageId: string;
}

export interface AIOutboundSendOptions {
  tenantId: string;
  conversationId: string;
  text: string;
  aiJobId: string;
  inboundMessageId: string;
  idempotencyKey: string;
}

/**
 * Validates whether the conversation is within the 24-hour messaging window.
 * Returns true if within window, or false if expired.
 */
export function isWithinMessagingWindow(lastInboundAt: Date | null): boolean {
  if (!lastInboundAt) return true; // optimistic if not recorded
  const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;
  return Date.now() - new Date(lastInboundAt).getTime() <= TWENTY_FOUR_HOURS_MS;
}

/**
 * Shared low-level Meta Graph API dispatch + Message persistence.
 */
async function dispatchInstagramTextMessage(params: {
  tenantId: string;
  conversationId: string;
  participantId: string;
  instagramAccount: {
    id: string;
    username: string;
    status: InstagramAccountStatus;
    pageId: string | null;
    encryptedAccessToken: string;
    tokenIV: string;
    tokenAuthTag: string;
  };
  text: string;
  senderType: MessageSenderType;
  idempotencyKey?: string;
  metadata: Record<string, unknown>;
  onSuccessUpdateConversation: (txData: {
    lastMessageAt: Date;
    status: ConversationStatus;
    unreadCount: number;
  }) => Record<string, unknown>;
  rethrowTypedError?: boolean;
}): Promise<OutboundMessageResult> {
  const {
    tenantId,
    conversationId,
    participantId,
    instagramAccount,
    text,
    senderType,
    idempotencyKey,
    metadata,
    onSuccessUpdateConversation,
    rethrowTypedError = false,
  } = params;

  if (instagramAccount.status !== InstagramAccountStatus.CONNECTED) {
    throw new Error(
      `Cannot send message: Instagram account @${instagramAccount.username} is ${instagramAccount.status}. Please reconnect in settings.`
    );
  }

  if (!instagramAccount.pageId) {
    throw new Error(
      "Cannot send message: Instagram account is missing connected Facebook Page ID."
    );
  }

  // Verify 24-hour messaging window
  const latestInbound = await prisma.message.findFirst({
    where: {
      conversationId,
      tenantId,
      direction: MessageDirection.INBOUND,
    },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true, externalTimestamp: true },
  });

  const lastInboundTime = latestInbound?.externalTimestamp || latestInbound?.createdAt || null;
  if (!isWithinMessagingWindow(lastInboundTime)) {
    throw new MessagingWindowExpiredError(
      "Cannot send message: More than 24 hours have passed since the customer's last message. Meta Platform Policy prevents sending standard messages outside this window."
    );
  }

  // Check for idempotent submission
  if (idempotencyKey) {
    const existing = await prisma.message.findFirst({
      where: {
        tenantId,
        metadata: {
          path: ["idempotencyKey"],
          equals: idempotencyKey,
        },
      },
    });
    if (existing && existing.deliveryStatus === MessageDeliveryStatus.SENT) {
      return {
        message: existing,
        externalMessageId: existing.externalMessageId || "",
      };
    }
  }

  const pageAccessToken = decryptToken(
    instagramAccount.encryptedAccessToken,
    instagramAccount.tokenIV,
    instagramAccount.tokenAuthTag
  );

  const pendingMessage = await prisma.message.create({
    data: {
      tenantId,
      conversationId,
      senderExternalId: instagramAccount.pageId,
      senderType,
      direction: MessageDirection.OUTBOUND,
      messageType: MessageType.TEXT,
      content: text.trim(),
      deliveryStatus: MessageDeliveryStatus.PENDING,
      metadata: {
        ...metadata,
        ...(idempotencyKey ? { idempotencyKey } : {}),
      } as object,
    },
  });

  const client = new MetaGraphApiClient();

  try {
    const metaResponse = await client.sendTextMessage({
      pageId: instagramAccount.pageId,
      accessToken: pageAccessToken,
      recipientIgsid: participantId,
      text: text.trim(),
    });

    const updatedMessage = await prisma.message.update({
      where: { id: pendingMessage.id },
      data: {
        deliveryStatus: MessageDeliveryStatus.SENT,
        externalMessageId: metaResponse.message_id,
        updatedAt: new Date(),
      },
    });

    const conversationUpdate = onSuccessUpdateConversation({
      lastMessageAt: new Date(),
      status: ConversationStatus.PENDING,
      unreadCount: 0,
    });

    await prisma.conversation.update({
      where: { id: conversationId },
      data: conversationUpdate,
    });

    return {
      message: updatedMessage,
      externalMessageId: metaResponse.message_id,
    };
  } catch (err: unknown) {
    const errorMsg = (err as Error).message || "Failed to deliver message via Meta Graph API";

    await prisma.message.update({
      where: { id: pendingMessage.id },
      data: {
        deliveryStatus: MessageDeliveryStatus.FAILED,
        errorMessage: errorMsg,
        updatedAt: new Date(),
      },
    });

    if (err instanceof TokenExpiredOrRevokedError) {
      await prisma.instagramAccount.update({
        where: { id: instagramAccount.id },
        data: {
          status: InstagramAccountStatus.EXPIRED,
          updatedAt: new Date(),
        },
      });
    }

    if (rethrowTypedError) {
      throw err;
    }
    throw new Error(errorMsg);
  }
}

/**
 * Outbound Instagram Message Service
 *
 * 1. Resolves tenant, workspace membership, and RBAC permissions (OWNER, ADMIN, AGENT)
 * 2. Verifies conversation and linked InstagramAccount belong to the tenant
 * 3. Confirms account is CONNECTED
 * 4. Checks 24-hour messaging window
 * 5. Persists outbound message with deliveryStatus = PENDING
 * 6. Dispatches to Meta Graph API via MetaGraphApiClient
 * 7. On success: Updates deliveryStatus = SENT and saves externalMessageId
 * 8. On failure: Updates deliveryStatus = FAILED and records errorMessage
 */
export async function sendOutboundInstagramMessage(
  options: SendMessageOptions
): Promise<OutboundMessageResult> {
  const { userId, slug, conversationId, text, idempotencyKey } = options;

  if (!text || text.trim() === "") {
    throw new Error("Message text cannot be empty");
  }

  // 1. RBAC Guard: OWNER, ADMIN, AGENT may send messages
  const context = await assertTenantAccess(userId, slug, [
    TenantRole.OWNER,
    TenantRole.ADMIN,
    TenantRole.AGENT,
  ]);

  // 2. Resolve Conversation
  const conversation = await prisma.conversation.findFirst({
    where: {
      id: conversationId,
      tenantId: context.tenant.id,
    },
    include: {
      instagramAccount: true,
    },
  });

  if (!conversation) {
    throw new Error("Conversation not found in workspace");
  }

  // 3. Cancel any pending AI auto-reply jobs since a human agent is replying
  await prisma.aIAutoReplyJob.updateMany({
    where: {
      tenantId: context.tenant.id,
      conversationId: conversation.id,
      status: "PENDING",
    },
    data: {
      status: "CANCELLED",
      lastError: "Cancelled because a human agent sent a manual reply",
      completedAt: new Date(),
    },
  });

  // 4. Dispatch via shared helper & auto-transition to HUMAN_ACTIVE
  return dispatchInstagramTextMessage({
    tenantId: context.tenant.id,
    conversationId: conversation.id,
    participantId: conversation.participantId,
    instagramAccount: conversation.instagramAccount,
    text,
    senderType: MessageSenderType.PAGE,
    idempotencyKey,
    metadata: {
      sentByUserId: userId,
    },
    onSuccessUpdateConversation: (base) => {
      const updateData: Record<string, unknown> = {
        ...base,
        pendingAiDraft: null,
        lastAutoReplyError: null,
      };
      if (conversation.controlMode !== "HUMAN_ACTIVE") {
        updateData.controlMode = "HUMAN_ACTIVE";
        updateData.isAiEnabled = false;
        if (!conversation.assignedUserId) {
          updateData.assignedUserId = userId;
        }
      }
      return updateData;
    },
  });
}

export class HumanTakeoverCancelledError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "HumanTakeoverCancelledError";
  }
}

/**
 * System-initiated AI auto-reply dispatch.
 * Re-verifies controlMode === AI_ACTIVE, autoReplyEnabled, and !requireHumanApproval
 * immediately before calling Meta Graph API, and preserves AI_ACTIVE mode.
 */
export async function sendAIOutboundInstagramMessage(
  options: AIOutboundSendOptions
): Promise<OutboundMessageResult> {
  const { tenantId, conversationId, text, aiJobId, inboundMessageId, idempotencyKey } = options;

  if (!text || text.trim() === "") {
    throw new Error("AI reply text cannot be empty");
  }

  const [conversation, aiSettings] = await Promise.all([
    prisma.conversation.findFirst({
      where: { id: conversationId, tenantId },
      include: { instagramAccount: true },
    }),
    prisma.workspaceAISettings.findUnique({
      where: { tenantId },
    }),
  ]);

  if (!conversation) {
    throw new Error("Conversation not found in workspace");
  }

  // Human takeover & settings safety re-check right before Meta dispatch
  if (conversation.controlMode !== "AI_ACTIVE" || !conversation.isAiEnabled) {
    throw new HumanTakeoverCancelledError(
      `Cancelled AI send: conversation controlMode is ${conversation.controlMode}`
    );
  }
  if (!aiSettings?.isEnabled || !aiSettings?.autoReplyEnabled) {
    throw new HumanTakeoverCancelledError(
      "Cancelled AI send: AI or automatic replies were disabled during generation"
    );
  }
  if (aiSettings.requireHumanApproval) {
    throw new HumanTakeoverCancelledError(
      "Cancelled AI send: human approval was enabled during generation"
    );
  }

  return dispatchInstagramTextMessage({
    tenantId,
    conversationId: conversation.id,
    participantId: conversation.participantId,
    instagramAccount: conversation.instagramAccount,
    text,
    senderType: MessageSenderType.SYSTEM,
    idempotencyKey,
    rethrowTypedError: true,
    metadata: {
      isAiGenerated: true,
      aiJobId,
      inboundMessageId,
    },
    onSuccessUpdateConversation: (base) => ({
      ...base,
      lastAutoReplyError: null,
    }),
  });
}
