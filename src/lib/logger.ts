/**
 * InstaPilot Production Structured Logger & Observability Engine
 *
 * Implements structured JSON logging with:
 * - Request correlation IDs (x-request-id)
 * - Automatic sensitive data & secret masking (tokens, passwords, API keys, PII)
 * - Standardized log levels (debug, info, warn, error)
 * - Domain metric recorders (webhooks, AI engine, outbound messaging, cron sweeps)
 */

export type LogLevel = "debug" | "info" | "warn" | "error";

export interface LogContext {
  correlationId?: string;
  tenantId?: string;
  userId?: string;
  conversationId?: string;
  action?: string;
  [key: string]: unknown;
}

const SENSITIVE_KEYS = new Set([
  "password",
  "token",
  "accesstoken",
  "pageaccesstoken",
  "encryptedaccesstoken",
  "secret",
  "appsecret",
  "apikey",
  "gemini_api_key",
  "authorization",
  "cookie",
  "creditcard",
  "cardnumber",
]);

/**
 * Recursively masks sensitive fields in log payloads to prevent credential and PII leakage.
 */
export function sanitizeLogData(data: unknown, depth = 0): unknown {
  if (depth > 5) return "[Truncated]";
  if (data === null || data === undefined) return data;

  if (typeof data === "string") {
    // Mask potential 16-digit credit cards
    let sanitized = data.replace(/\b(?:\d[ -]*?){13,16}\b/g, "[MASKED_CARD]");
    // Mask long hex secrets or JWT tokens
    if (/^[a-zA-Z0-9_-]{40,}$/.test(sanitized)) {
      sanitized = `${sanitized.slice(0, 4)}...[MASKED]`;
    }
    return sanitized;
  }

  if (Array.isArray(data)) {
    return data.map((item) => sanitizeLogData(item, depth + 1));
  }

  if (typeof data === "object") {
    const sanitizedObj: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(data)) {
      const lowerKey = key.toLowerCase();
      if (SENSITIVE_KEYS.has(lowerKey) || lowerKey.includes("secret") || lowerKey.includes("token")) {
        sanitizedObj[key] = "[REDACTED]";
      } else {
        sanitizedObj[key] = sanitizeLogData(value, depth + 1);
      }
    }
    return sanitizedObj;
  }

  return data;
}

class StructuredLogger {
  private formatLog(level: LogLevel, message: string, context?: LogContext, data?: unknown) {
    const timestamp = new Date().toISOString();
    const payload = {
      timestamp,
      level: level.toUpperCase(),
      message,
      ...(context ? { context: sanitizeLogData(context) } : {}),
      ...(data !== undefined ? { data: sanitizeLogData(data) } : {}),
    };

    const serialized = JSON.stringify(payload);

    switch (level) {
      case "error":
        console.error(serialized);
        break;
      case "warn":
        console.warn(serialized);
        break;
      case "info":
        console.info(serialized);
        break;
      case "debug":
        if (process.env.NODE_ENV !== "production" || process.env.DEBUG === "true") {
          console.debug(serialized);
        }
        break;
    }
  }

  public debug(message: string, context?: LogContext, data?: unknown) {
    this.formatLog("debug", message, context, data);
  }

  public info(message: string, context?: LogContext, data?: unknown) {
    this.formatLog("info", message, context, data);
  }

  public warn(message: string, context?: LogContext, data?: unknown) {
    this.formatLog("warn", message, context, data);
  }

  public error(message: string, context?: LogContext, error?: unknown) {
    const errorDetails = error instanceof Error
      ? { name: error.name, message: error.message, stack: process.env.NODE_ENV === "development" ? error.stack : undefined }
      : error;
    this.formatLog("error", message, context, errorDetails);
  }

  // --- Specialized Domain Metric Recorders ---

  public logWebhookMetric(params: {
    eventType: string;
    status: string;
    durationMs: number;
    tenantId?: string;
    error?: string;
  }) {
    this.info("Metric: Webhook Ingestion", {
      metric: "webhook_ingest",
      ...params,
    });
  }

  public logAIMetric(params: {
    tenantId: string;
    conversationId: string;
    provider: string;
    model: string;
    promptTokens: number;
    completionTokens: number;
    durationMs: number;
    status: string;
    responseType?: string;
  }) {
    this.info("Metric: AI Execution", {
      metric: "ai_execution",
      ...params,
    });
  }

  public logOutboundMessageMetric(params: {
    tenantId: string;
    conversationId: string;
    durationMs: number;
    status: string;
    externalMessageId?: string;
    error?: string;
  }) {
    this.info("Metric: Outbound Messaging", {
      metric: "outbound_message",
      ...params,
    });
  }

  public logCronMetric(params: {
    jobName: string;
    checkedCount: number;
    processedCount: number;
    durationMs: number;
    errorsCount: number;
  }) {
    this.info("Metric: Cron Sweep", {
      metric: "cron_sweep",
      ...params,
    });
  }
}

export const logger = new StructuredLogger();

