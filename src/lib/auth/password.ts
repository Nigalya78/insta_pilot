import { hash, verify } from "@node-rs/argon2";

const ARGON2_OPTIONS = {
  memoryCost: 19456, // 19 MiB
  timeCost: 2,
  outputLen: 32,
  parallelism: 1,
};

/**
 * Hashes a plaintext password securely using the Argon2id algorithm.
 * Passwords are never stored in plaintext.
 */
export async function hashPassword(password: string): Promise<string> {
  return hash(password, ARGON2_OPTIONS);
}

/**
 * Verifies a plaintext password candidate against an Argon2id hash string.
 * Returns true if valid, false otherwise (including on verification failure).
 */
export async function verifyPassword(
  hashString: string,
  plainPassword: string
): Promise<boolean> {
  try {
    return await verify(hashString, plainPassword);
  } catch {
    return false;
  }
}

