import { prisma } from "@/lib/prisma";
import {
  WebhookProcessStatus,
  MessageDirection,
  MessageSenderType,
  MessageType,
  MessageDeliveryStatus,
  ConversationStatus,
  InstagramAccountStatus,
} from "@prisma/client";
import type { NormalizedWebhookEntry } from "./webhook-ingest";
import { enqueueAutoReplyJob } from "@/lib/ai/auto-reply-worker";

const STALE_PROCESSING_MS = 5 * 60 * 1000;

function isUniqueViolation(err: unknown): boolean {
  return typeof err === "object" && err !== null && (err as { code?: string }).code === "P2002";
}

export interface SyncProcessorResult {
  processedCount: number;
  failedCount: number;
  skippedCount: number;
  durationMs: number;
}

/**
 * Message Normalization & Conversation Synchronization Service
 *
 * Pulls pending webhook events from `instagram_webhook_events`:
 * 1. Resolves recipient Instagram account & tenant
 * 2. Deduplicates inbound messages via `externalMessageId`
 * 3. Upserts `Conversation` for `[tenantId, instagramAccountId, participantId]`
 * 4. Inserts `Message` with direction = INBOUND
 * 5. Updates conversation `lastMessageAt`, `unreadCount`
 * 6. Updates `InstagramWebhookEvent.processingStatus = PROCESSED`
 */
export async function processPendingWebhookEvents(options?: {
  batchSize?: number;
}): Promise<SyncProcessorResult> {
  const startTime = Date.now();
  const batchSize = options?.batchSize || 20;

  // Events stuck in PROCESSING (e.g. serverless timeout mid-run) become claimable again
  const staleBefore = new Date(Date.now() - STALE_PROCESSING_MS);

  const pendingEvents = await prisma.instagramWebhookEvent.findMany({
    where: {
      retryCount: { lt: 5 },
      OR: [
        {
          processingStatus: {
            in: [WebhookProcessStatus.RECEIVED, WebhookProcessStatus.FAILED],
          },
        },
        {
          processingStatus: WebhookProcessStatus.PROCESSING,
          updatedAt: { lt: staleBefore },
        },
      ],
    },
    take: batchSize,
    orderBy: { receivedAt: "asc" },
  });

  let processedCount = 0;
  let failedCount = 0;
  let skippedCount = 0;

  for (const event of pendingEvents) {
    try {
      // Atomically claim the event so the webhook request and the cron sweep
      // can never process the same event twice.
      const claim = await prisma.instagramWebhookEvent.updateMany({
        where: {
          id: event.id,
          OR: [
            {
              processingStatus: {
                in: [WebhookProcessStatus.RECEIVED, WebhookProcessStatus.FAILED],
              },
            },
            {
              processingStatus: WebhookProcessStatus.PROCESSING,
              updatedAt: { lt: staleBefore },
            },
          ],
        },
        data: { processingStatus: WebhookProcessStatus.PROCESSING },
      });
      if (claim.count === 0) {
        continue; // another worker owns it
      }

      let handledAny = false;
      let ignoredReason: string | null = null;

      const payload = event.metadata as unknown as NormalizedWebhookEntry;
      if (!payload?.entry || !Array.isArray(payload.entry)) {
        await prisma.instagramWebhookEvent.update({
          where: { id: event.id },
          data: {
            processingStatus: WebhookProcessStatus.IGNORED,
            errorMessage: "Payload missing valid entry array",
          },
        });
        skippedCount++;
        continue;
      }

      for (const entryItem of payload.entry) {
        if (!entryItem.messaging || !Array.isArray(entryItem.messaging)) {
          continue;
        }

        for (const msgItem of entryItem.messaging) {
          const recipientId = msgItem.recipient?.id;
          const senderId = msgItem.sender?.id;

          if (!recipientId || !senderId) {
            continue;
          }

          // Resolve InstagramAccount & Tenant
          const account = await prisma.instagramAccount.findFirst({
            where: {
              OR: [{ instagramAccountId: recipientId }, { pageId: recipientId }],
              status: InstagramAccountStatus.CONNECTED,
            },
          });

          if (!account) {
            // Cannot associate without active connected account
            ignoredReason = `No active connected Instagram account found for recipient: ${recipientId}`;
            continue;
          }
          handledAny = true;

          // Handle message delivery/read receipts
          if (msgItem.delivery || msgItem.read) {
            const mids = msgItem.delivery?.mids || [];
            if (mids.length > 0) {
              await prisma.message.updateMany({
                where: {
                  tenantId: account.tenantId,
                  externalMessageId: { in: mids },
                },
                data: {
                  deliveryStatus: MessageDeliveryStatus.DELIVERED,
                },
              });
            }
            continue;
          }

          // Handle incoming message
          if (msgItem.message) {
            const externalMid = msgItem.message.mid;
            const textContent = msgItem.message.text || null;
            const attachments = msgItem.message.attachments || [];
            const timestamp = msgItem.timestamp
              ? new Date(msgItem.timestamp)
              : new Date();

            let messageType: MessageType = MessageType.TEXT;
            if (attachments.length > 0) {
              const firstType = attachments[0].type;
              if (firstType === "image") messageType = MessageType.IMAGE;
              else if (firstType === "video") messageType = MessageType.VIDEO;
              else if (firstType === "audio") messageType = MessageType.AUDIO;
              else if (firstType === "file") messageType = MessageType.FILE;
              else messageType = MessageType.OTHER;
            }

            // Skip duplicates BEFORE touching the conversation, so a retried event
            // never double-counts unread messages or re-opens a resolved thread.
            const alreadyStored = await prisma.message.findFirst({
              where: { tenantId: account.tenantId, externalMessageId: externalMid },
              select: { id: true },
            });
            if (alreadyStored) {
              continue;
            }

            let createdInbound: { conversationId: string; messageId: string } | null = null;
            try {
              createdInbound = await prisma.$transaction(async (tx) => {
                const conversation = await tx.conversation.upsert({
                  where: {
                    tenantId_instagramAccountId_participantId: {
                      tenantId: account.tenantId,
                      instagramAccountId: account.id,
                      participantId: senderId,
                    },
                  },
                  update: {
                    lastMessageAt: timestamp,
                    status: ConversationStatus.OPEN,
                    unreadCount: { increment: 1 },
                  },
                  create: {
                    tenantId: account.tenantId,
                    instagramAccountId: account.id,
                    participantId: senderId,
                    status: ConversationStatus.OPEN,
                    lastMessageAt: timestamp,
                    unreadCount: 1,
                  },
                });

                const inserted = await tx.message.create({
                  data: {
                    tenantId: account.tenantId,
                    conversationId: conversation.id,
                    externalMessageId: externalMid,
                    senderExternalId: senderId,
                    senderType: MessageSenderType.CUSTOMER,
                    direction: MessageDirection.INBOUND,
                    messageType,
                    content: textContent,
                    attachments: attachments as unknown as object,
                    externalTimestamp: timestamp,
                    deliveryStatus: MessageDeliveryStatus.SENT,
                  },
                });
                return { conversationId: conversation.id, messageId: inserted.id };
              });
            } catch (txErr) {
              // Concurrent worker inserted the same mid first: the unique constraint
              // rolled our transaction back (including the unread increment). Safe to skip.
              if (!isUniqueViolation(txErr)) throw txErr;
            }

            if (createdInbound) {
              await enqueueAutoReplyJob({
                tenantId: account.tenantId,
                conversationId: createdInbound.conversationId,
                inboundMessageId: createdInbound.messageId,
              }).catch((enqueueErr) => {
                console.error("Failed to enqueue AI auto-reply job:", enqueueErr);
              });
            }
          }
        }
      }

      if (!handledAny && ignoredReason) {
        await prisma.instagramWebhookEvent.update({
          where: { id: event.id },
          data: {
            processingStatus: WebhookProcessStatus.IGNORED,
            errorMessage: ignoredReason,
            processedAt: new Date(),
          },
        });
        skippedCount++;
        continue;
      }

      await prisma.instagramWebhookEvent.update({
        where: { id: event.id },
        data: {
          processingStatus: WebhookProcessStatus.PROCESSED,
          processedAt: new Date(),
        },
      });
      processedCount++;
    } catch (err) {
      failedCount++;
      await prisma.instagramWebhookEvent
        .update({
          where: { id: event.id },
          data: {
            processingStatus: WebhookProcessStatus.FAILED,
            retryCount: { increment: 1 },
            errorMessage: ((err as Error).message || "Unknown error").slice(0, 1000),
          },
        })
        .catch((updateErr) => {
          console.error("Failed to record webhook failure:", updateErr);
        });
    }
  }

  return {
    processedCount,
    failedCount,
    skippedCount,
    durationMs: Date.now() - startTime,
  };
}

