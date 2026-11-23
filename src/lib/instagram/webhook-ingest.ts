import { prisma } from "@/lib/prisma";
import { WebhookProcessStatus, type InstagramWebhookEvent } from "@prisma/client";
import { computePayloadHash } from "./webhook-security";

export interface NormalizedWebhookEntry {
  object: string;
  entry: Array<{
    id: string;
    time: number;
    messaging?: Array<{
      sender: { id: string };
      recipient: { id: string };
      timestamp: number;
      message?: {
        mid: string;
        text?: string;
        attachments?: Array<{
          type: string;
          payload: { url: string };
        }>;
        reply_to?: { mid: string };
      };
      delivery?: {
        mids?: string[];
        watermark: number;
      };
      read?: {
        watermark: number;
      };
      reaction?: {
        mid: string;
        action: string;
        reaction: string;
      };
      postback?: {
        mid?: string;
        title: string;
        payload: string;
      };
    }>;
  }>;
}

export interface IngestionResult {
  storedCount: number;
  duplicateCount: number;
  events: InstagramWebhookEvent[];
}

/**
 * Persists incoming webhook events into instagram_webhook_events table
 * with SHA-256 payloadHash deduplication.
 */
export async function ingestWebhookPayload(
  rawPayload: string,
  parsedJson: NormalizedWebhookEntry
): Promise<IngestionResult> {
  const payloadHash = computePayloadHash(rawPayload);

  // Check for duplicate event payload
  const existing = await prisma.instagramWebhookEvent.findUnique({
    where: { payloadHash },
  });

  if (existing) {
    return {
      storedCount: 0,
      duplicateCount: 1,
      events: [existing],
    };
  }

  // Extract recipient / page ID and external message ID if present
  let externalEventId: string | null = null;
  let recipientId: string | null = null;

  if (parsedJson.entry && parsedJson.entry.length > 0) {
    const firstEntry = parsedJson.entry[0];
    if (firstEntry.messaging && firstEntry.messaging.length > 0) {
      const msgItem = firstEntry.messaging[0];
      recipientId = msgItem.recipient?.id || null;
      externalEventId =
        msgItem.message?.mid ||
        msgItem.delivery?.mids?.[0] ||
        msgItem.reaction?.mid ||
        msgItem.postback?.mid ||
        null;
    }
  }

  // Attempt to resolve InstagramAccount & Tenant
  let resolvedTenantId: string | null = null;
  let resolvedAccountId: string | null = null;

  if (recipientId) {
    const matchedAccount = await prisma.instagramAccount.findFirst({
      where: {
        OR: [{ instagramAccountId: recipientId }, { pageId: recipientId }],
      },
    });

    if (matchedAccount) {
      resolvedTenantId = matchedAccount.tenantId;
      resolvedAccountId = matchedAccount.id;
    }
  }

  const created = await prisma.instagramWebhookEvent.create({
    data: {
      tenantId: resolvedTenantId,
      instagramAccountId: resolvedAccountId,
      externalEventId,
      eventType: parsedJson.object || "instagram",
      payloadHash,
      processingStatus: WebhookProcessStatus.RECEIVED,
      metadata: parsedJson as unknown as object,
    },
  });

  return {
    storedCount: 1,
    duplicateCount: 0,
    events: [created],
  };
}

