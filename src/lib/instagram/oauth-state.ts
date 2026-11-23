import crypto from "crypto";
import { getMetaConfig } from "./config";

/**
 * OAuth State Manager
 *
 * Secures OAuth 2.0 initiation and callback handling:
 * - Generates cryptographically secure state tokens
 * - Binds state to user ID and workspace ID
 * - Includes timestamp and expires in 15 minutes
 * - Protects state with HMAC-SHA256 signature to prevent tampering
 */

const STATE_MAX_AGE_MS = 15 * 60 * 1000; // 15 minutes

export interface OAuthStatePayload {
  userId: string;
  workspaceSlug: string;
  timestamp: number;
  nonce: string;
}

export function generateOAuthState(userId: string, workspaceSlug: string): string {
  const config = getMetaConfig();
  const payload: OAuthStatePayload = {
    userId,
    workspaceSlug,
    timestamp: Date.now(),
    nonce: crypto.randomBytes(16).toString("hex"),
  };

  const serialized = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = crypto
    .createHmac("sha256", config.appSecret)
    .update(serialized)
    .digest("base64url");

  return `${serialized}.${signature}`;
}

export function verifyOAuthState(state: string): OAuthStatePayload {
  const config = getMetaConfig();
  const parts = state.split(".");
  if (parts.length !== 2) {
    throw new Error("Invalid OAuth state format");
  }

  const [serialized, signature] = parts;
  const expectedSignature = crypto
    .createHmac("sha256", config.appSecret)
    .update(serialized)
    .digest("base64url");

  // Constant-time comparison
  const signatureBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expectedSignature);

  if (
    signatureBuffer.length !== expectedBuffer.length ||
    !crypto.timingSafeEqual(signatureBuffer, expectedBuffer)
  ) {
    throw new Error("Invalid OAuth state signature");
  }

  let payload: OAuthStatePayload;
  try {
    payload = JSON.parse(Buffer.from(serialized, "base64url").toString("utf8"));
  } catch {
    throw new Error("Failed to decode OAuth state payload");
  }

  if (Date.now() - payload.timestamp > STATE_MAX_AGE_MS) {
    throw new Error("OAuth state has expired");
  }

  return payload;
}

