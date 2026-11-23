import crypto from "crypto";

/**
 * Token Vault Crypto Service
 *
 * Implements authenticated encryption (AES-256-GCM) for storing Meta Page Access Tokens
 * securely at rest. Ensures tokens are never stored in plaintext and protects against
 * ciphertext tampering using a 16-byte GCM authentication tag.
 */

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12; // 96 bits recommended for AES-GCM
const AUTH_TAG_LENGTH = 16; // 128 bits

export interface EncryptedTokenResult {
  encryptedAccessToken: string;
  tokenIV: string;
  tokenAuthTag: string;
}

function resolveKey(optionalKey?: string): Buffer {
  const hexKey = optionalKey || process.env.TOKEN_ENCRYPTION_KEY;
  if (!hexKey) {
    throw new Error(
      "Token encryption failed: TOKEN_ENCRYPTION_KEY environment variable is missing"
    );
  }
  if (hexKey.length !== 64) {
    throw new Error(
      `Token encryption failed: TOKEN_ENCRYPTION_KEY must be a 64-character hex string (32 bytes), received length ${hexKey.length}`
    );
  }
  return Buffer.from(hexKey, "hex");
}

/**
 * Encrypts a plaintext access token using AES-256-GCM.
 *
 * @param plaintextToken The raw Meta access token string
 * @param masterKey Optional 32-byte hex key override (defaults to process.env.TOKEN_ENCRYPTION_KEY)
 * @returns EncryptedTokenResult with hex-encoded ciphertext, IV, and auth tag
 */
export function encryptToken(
  plaintextToken: string,
  masterKey?: string
): EncryptedTokenResult {
  if (!plaintextToken || typeof plaintextToken !== "string") {
    throw new Error("Cannot encrypt empty or invalid token");
  }

  const key = resolveKey(masterKey);
  const iv = crypto.randomBytes(IV_LENGTH);

  const cipher = crypto.createCipheriv(ALGORITHM, key, iv, {
    authTagLength: AUTH_TAG_LENGTH,
  });

  let encrypted = cipher.update(plaintextToken, "utf8", "hex");
  encrypted += cipher.final("hex");

  const authTag = cipher.getAuthTag();

  return {
    encryptedAccessToken: encrypted,
    tokenIV: iv.toString("hex"),
    tokenAuthTag: authTag.toString("hex"),
  };
}

/**
 * Decrypts an AES-256-GCM encrypted access token.
 *
 * @param encryptedAccessToken Hex-encoded ciphertext
 * @param tokenIV Hex-encoded initialization vector (12 bytes)
 * @param tokenAuthTag Hex-encoded GCM authentication tag (16 bytes)
 * @param masterKey Optional 32-byte hex key override
 * @returns Decrypted plaintext token string
 */
export function decryptToken(
  encryptedAccessToken: string,
  tokenIV: string,
  tokenAuthTag: string,
  masterKey?: string
): string {
  if (!encryptedAccessToken || !tokenIV || !tokenAuthTag) {
    throw new Error("Missing required parameters for token decryption");
  }

  const key = resolveKey(masterKey);
  const iv = Buffer.from(tokenIV, "hex");
  const authTag = Buffer.from(tokenAuthTag, "hex");

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv, {
    authTagLength: AUTH_TAG_LENGTH,
  });

  decipher.setAuthTag(authTag);

  let decrypted = decipher.update(encryptedAccessToken, "hex", "utf8");
  decrypted += decipher.final("utf8");

  return decrypted;
}

