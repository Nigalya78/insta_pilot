/**
 * Production Rate Limiting Utility
 *
 * Provides in-memory sliding window rate limiting suitable for serverless / edge environments.
 * Prevents brute-force, credential stuffing, and DoS attacks on public APIs.
 */

export interface RateLimitOptions {
  limit: number;      // Maximum allowed requests within window
  windowMs: number;   // Window size in milliseconds
}

export interface RateLimitResult {
  success: boolean;
  limit: number;
  remaining: number;
  resetAt: number;
}

interface WindowRecord {
  timestamps: number[];
}

const cache = new Map<string, WindowRecord>();

// Periodic cleanup of expired entries (every 60s)
if (typeof setInterval !== "undefined") {
  const timer = setInterval(() => {
    const now = Date.now();
    for (const [key, record] of cache.entries()) {
      record.timestamps = record.timestamps.filter((ts) => now - ts < 3600000);
      if (record.timestamps.length === 0) {
        cache.delete(key);
      }
    }
  }, 60000);
  if (typeof timer.unref === "function") {
    timer.unref();
  }
}

/**
 * Checks and records an action for a given identifier (e.g. IP, userId, or tenantId).
 */
export function rateLimit(
  identifier: string,
  options: RateLimitOptions = { limit: 60, windowMs: 60000 }
): RateLimitResult {
  const now = Date.now();
  const windowStart = now - options.windowMs;

  let record = cache.get(identifier);
  if (!record) {
    record = { timestamps: [] };
    cache.set(identifier, record);
  }

  // Filter out timestamps outside the active window
  record.timestamps = record.timestamps.filter((ts) => ts > windowStart);

  if (record.timestamps.length >= options.limit) {
    const oldest = record.timestamps[0];
    const resetAt = oldest + options.windowMs;
    return {
      success: false,
      limit: options.limit,
      remaining: 0,
      resetAt,
    };
  }

  record.timestamps.push(now);
  return {
    success: true,
    limit: options.limit,
    remaining: options.limit - record.timestamps.length,
    resetAt: now + options.windowMs,
  };
}

/**
 * Extracts a client identifier from incoming request headers.
 */
export function getClientIp(req: Request): string {
  const xForwardedFor = req.headers.get("x-forwarded-for");
  if (xForwardedFor) {
    return xForwardedFor.split(",")[0].trim();
  }
  const xRealIp = req.headers.get("x-real-ip");
  if (xRealIp) {
    return xRealIp.trim();
  }
  return "127.0.0.1";
}
