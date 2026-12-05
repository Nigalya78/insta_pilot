import { NextResponse } from "next/server";
import {
  verifyWebhookHubChallenge,
  verifyWebhookSignature,
} from "@/lib/instagram/webhook-security";
import { ingestWebhookPayload } from "@/lib/instagram/webhook-ingest";
import { processPendingWebhookEvents } from "@/lib/instagram/message-sync";
import { logger } from "@/lib/logger";
import { rateLimit, getClientIp } from "@/lib/security/rate-limit";

/**
 * Meta Webhook Verification (GET)
 * Validates hub.mode, hub.verify_token and returns hub.challenge as plain text.
 */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const mode = searchParams.get("hub.mode");
  const token = searchParams.get("hub.verify_token");
  const challenge = searchParams.get("hub.challenge");

  const verifiedChallenge = verifyWebhookHubChallenge(mode, token, challenge);
  if (!verifiedChallenge) {
    logger.warn("Webhook challenge verification failed: Token mismatch");
    return new NextResponse("Forbidden: Verification token mismatch", { status: 403 });
  }

  logger.info("Webhook challenge verified successfully");
  return new NextResponse(verifiedChallenge, {
    status: 200,
    headers: { "Content-Type": "text/plain" },
  });
}

/**
 * Meta Inbound Webhook Receiver (POST)
 * 1. Reads raw payload
 * 2. Validates HMAC-SHA256 signature (rate-limits only invalid ones)
 * 3. Persists event with payload deduplication
 * 4. Triggers background synchronous/asynchronous processor
 * 5. Promptly returns 200 OK to Meta
 */
export const maxDuration = 30;

export async function POST(req: Request) {
  const startTime = Date.now();
  const clientIp = getClientIp(req);

  const rawBody = await req.text();
  const signature = req.headers.get("x-hub-signature-256");

  // Validate HMAC signature first. Genuine Meta traffic is signed and arrives from
  // shared IP ranges, so it must never be throttled; only unsigned/forged requests are.
  const isValid = verifyWebhookSignature(rawBody, signature);
  if (!isValid) {
    const rateLimitCheck = rateLimit(`webhook_invalid_${clientIp}`, { limit: 30, windowMs: 60000 });
    if (!rateLimitCheck.success) {
      logger.warn("Webhook rate limit exceeded for invalid signatures", { clientIp });
      return NextResponse.json({ error: "Too many webhook requests" }, { status: 429 });
    }
    logger.warn("Invalid webhook signature received", { clientIp });
    return NextResponse.json({ error: "Invalid webhook signature" }, { status: 401 });
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  try {
    await ingestWebhookPayload(rawBody, parsed as Parameters<typeof ingestWebhookPayload>[1]);

    // Bounded batch processing within serverless lifetime
    await processPendingWebhookEvents({ batchSize: 10 }).catch((err) => {
      logger.error("Async webhook processor error", {}, err);
    });

    const durationMs = Date.now() - startTime;
    logger.logWebhookMetric({
      eventType: "messages",
      status: "SUCCESS",
      durationMs,
    });

    return NextResponse.json({ success: true }, { status: 200 });
  } catch (error) {
    logger.error("Webhook ingestion error", {}, error);
    return NextResponse.json(
      { error: "Internal error processing webhook" },
      { status: 500 }
    );
  }
}
