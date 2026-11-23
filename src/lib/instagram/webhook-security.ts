import crypto from "crypto";
import { getMetaConfig } from "./config";

/**
 * Meta Webhook Security Service
 *
 * Implements:
 * 1. Hub Challenge verification (GET)
 * 2. HMAC-SHA256 signature verification (POST) using timingSafeEqual
 * 3. Payload SHA-256 deduplication hashing
 */

export function verifyWebhookHubChallenge(
  mode: string | null,
  token: string | null,
  challenge: string | null
): string | null {
  const config = getMetaConfig();

  if (mode === "subscribe" && token === config.webhookVerifyToken && challenge) {
    return challenge;
  }

  return null;
}

export function verifyWebhookSignature(
  rawBody: string,
  signatureHeader: string | null
): boolean {
  if (!signatureHeader || !rawBody) {
    return false;
  }

  const config = getMetaConfig();

  // Signature format: sha256=<hex_digest>
  const prefix = "sha256=";
  if (!signatureHeader.startsWith(prefix)) {
    return false;
  }

  const receivedHash = signatureHeader.slice(prefix.length);
  const expectedHash = crypto
    .createHmac("sha256", config.appSecret)
    .update(rawBody, "utf8")
    .digest("hex");

  const receivedBuf = Buffer.from(receivedHash, "hex");
  const expectedBuf = Buffer.from(expectedHash, "hex");

  if (receivedBuf.length !== expectedBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(receivedBuf, expectedBuf);
}

export function computePayloadHash(rawPayload: string): string {
  return crypto.createHash("sha256").update(rawPayload).digest("hex");
}

