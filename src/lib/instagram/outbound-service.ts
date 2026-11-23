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

  const { instagramAccount } = conversation;

  // 3. Confirm Instagram Account Status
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

  // 4. Verify 24-hour messaging window
  // Find the latest inbound message timestamp in this conversation
  const latestInbound = await prisma.message.findFirst({
    where: {
      conversationId: conversation.id,
      tenantId: context.tenant.id,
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

  // 5. Decrypt Page Access Token
  const pageAccessToken = decryptToken(
    instagramAccount.encryptedAccessToken,
    instagramAccount.tokenIV,
    instagramAccount.tokenAuthTag
  );

  // 6. Check for idempotent submission
  if (idempotencyKey) {
    const existing = await prisma.message.findFirst({
      where: {
        tenantId: context.tenant.id,
        metadata: {
          path: ["idempotencyKey"],
          equals: idempotencyKey,
        },
      },
    });
    if (existing) {
      return {
        message: existing,
        externalMessageId: existing.externalMessageId || "",
      };
    }
  }

  // 7. Persist message initially with status PENDING
  const pendingMessage = await prisma.message.create({
    data: {
      tenantId: context.tenant.id,
      conversationId: conversation.id,
      senderExternalId: instagramAccount.pageId,
      senderType: MessageSenderType.PAGE,
      direction: MessageDirection.OUTBOUND,
      messageType: MessageType.TEXT,
      content: text.trim(),
      deliveryStatus: MessageDeliveryStatus.PENDING,
      metadata: {
        sentByUserId: userId,
        ...(idempotencyKey ? { idempotencyKey } : {}),
      },
    },
  });

  // 8. Dispatch to Meta Graph API
  const client = new MetaGraphApiClient();

  try {
    const metaResponse = await client.sendTextMessage({
      pageId: instagramAccount.pageId,
      accessToken: pageAccessToken,
      recipientIgsid: conversation.participantId,
      text: text.trim(),
    });

    // 9. Update message record on success
    const updatedMessage = await prisma.message.update({
      where: { id: pendingMessage.id },
      data: {
        deliveryStatus: MessageDeliveryStatus.SENT,
        externalMessageId: metaResponse.message_id,
        updatedAt: new Date(),
      },
    });

    // 10. Update Conversation snippet & timestamp, and auto-transition to HUMAN_ACTIVE if not already
    const updateData: Record<string, unknown> = {
      lastMessageAt: new Date(),
      status: ConversationStatus.PENDING,
      unreadCount: 0, // Sending a reply resets internal unread count
    };

    if (conversation.controlMode !== "HUMAN_ACTIVE") {
      updateData.controlMode = "HUMAN_ACTIVE";
      updateData.isAiEnabled = false;
      if (!conversation.assignedUserId) {
        updateData.assignedUserId = userId;
      }
    }

    await prisma.conversation.update({
      where: { id: conversation.id },
      data: updateData,
    });

    return {
      message: updatedMessage,
      externalMessageId: metaResponse.message_id,
    };
  } catch (err: unknown) {
    const errorMsg = (err as Error).message || "Failed to deliver message via Meta Graph API";

    // Mark message FAILED
    await prisma.message.update({
      where: { id: pendingMessage.id },
      data: {
        deliveryStatus: MessageDeliveryStatus.FAILED,
        errorMessage: errorMsg,
        updatedAt: new Date(),
      },
    });

    // If token was expired or revoked, transition account status
    if (err instanceof TokenExpiredOrRevokedError) {
      await prisma.instagramAccount.update({
        where: { id: instagramAccount.id },
        data: {
          status: InstagramAccountStatus.EXPIRED,
          updatedAt: new Date(),
        },
      });
    }

    throw new Error(errorMsg);
  }
}
