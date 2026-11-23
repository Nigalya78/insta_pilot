/**
 * Unified AI Engine Error Hierarchy for InstaPilot.
 * Normalizes all underlying AI provider errors, timeouts, validations, and control checks.
 */

export class AIBaseError extends Error {
  public readonly code: string;
  public readonly statusCode: number;

  constructor(message: string, code: string = "AI_ERROR", statusCode: number = 500) {
    super(message);
    this.name = this.constructor.name;
    this.code = code;
    this.statusCode = statusCode;
  }
}

export class AIProviderError extends AIBaseError {
  public readonly provider: string;
  public readonly rawError?: unknown;

  constructor(message: string, provider: string, rawError?: unknown, statusCode: number = 502) {
    super(message, "AI_PROVIDER_ERROR", statusCode);
    this.provider = provider;
    this.rawError = rawError;
  }
}

export class AITimeoutError extends AIBaseError {
  public readonly timeoutMs: number;

  constructor(message: string = "AI request timed out", timeoutMs: number = 15000) {
    super(message, "AI_TIMEOUT", 408);
    this.timeoutMs = timeoutMs;
  }
}

export class AIRateLimitError extends AIBaseError {
  public readonly retryAfterSeconds?: number;

  constructor(message: string = "AI provider rate limit exceeded", retryAfterSeconds?: number) {
    super(message, "AI_RATE_LIMIT", 429);
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export class AIConfigurationError extends AIBaseError {
  constructor(message: string = "AI configuration is invalid or missing required credentials") {
    super(message, "AI_CONFIGURATION_ERROR", 500);
  }
}

export class AIValidationError extends AIBaseError {
  public readonly validationErrors: unknown;

  constructor(message: string, validationErrors?: unknown) {
    super(message, "AI_VALIDATION_ERROR", 422);
    this.validationErrors = validationErrors;
  }
}

export class AIControlModeBlockedError extends AIBaseError {
  public readonly controlMode: string;
  public readonly reason: string;

  constructor(controlMode: string, reason: string) {
    super(`AI execution blocked by conversation control mode: ${controlMode} (${reason})`, "AI_CONTROL_MODE_BLOCKED", 403);
    this.controlMode = controlMode;
    this.reason = reason;
  }
}

