import { getMetaConfig } from "./config";

/**
 * Meta Graph API Client
 *
 * Provides typed, secure communication with Meta Graph API endpoints:
 * - Directs outbound messages to POST /{graphApiVersion}/{pageId}/messages
 * - Strips tokens from all debug and error logs
 * - Enforces explicit timeout handling (8 seconds)
 * - Normalizes Graph API errors into domain-specific exceptions
 */

export class GraphAPIError extends Error {
  constructor(
    message: string,
    public code: number = 0,
    public subcode: number = 0,
    public type: string = "GraphAPIError",
    public statusCode: number = 400
  ) {
    super(message);
    this.name = "GraphAPIError";
  }
}

export class MessagingWindowExpiredError extends GraphAPIError {
  constructor(message: string = "Cannot send message: 24-hour messaging window has expired.") {
    super(message, 10, 0, "OAuthException", 400);
    this.name = "MessagingWindowExpiredError";
  }
}

export class RateLimitExceededError extends GraphAPIError {
  constructor(message: string = "Meta Graph API rate limit exceeded. Please wait a moment.") {
    super(message, 613, 0, "OAuthException", 429);
    this.name = "RateLimitExceededError";
  }
}

export class TokenExpiredOrRevokedError extends GraphAPIError {
  constructor(message: string = "Instagram access token has expired or was revoked. Reconnect account.") {
    super(message, 190, 0, "OAuthException", 401);
    this.name = "TokenExpiredOrRevokedError";
  }
}

export interface SendTextMessageParams {
  pageId: string;
  accessToken: string;
  recipientIgsid: string;
  text: string;
  timeoutMs?: number;
}

export interface SendMessageResponse {
  recipient_id: string;
  message_id: string;
}

export class MetaGraphApiClient {
  private graphApiVersion: string;

  constructor() {
    const config = getMetaConfig();
    this.graphApiVersion = config.graphApiVersion || "v22.0";
  }

  /**
   * Sends an outbound text message to an Instagram customer using their IGSID.
   */
  async sendTextMessage(params: SendTextMessageParams): Promise<SendMessageResponse> {
    const { pageId, accessToken, recipientIgsid, text, timeoutMs = 8000 } = params;

    if (!pageId) {
      throw new Error("Cannot send Instagram message without a valid pageId");
    }
    if (!recipientIgsid) {
      throw new Error("Recipient IGSID is required to send Instagram message");
    }
    if (!text || text.trim() === "") {
      throw new Error("Message text cannot be empty");
    }

    const url = `https://graph.facebook.com/${this.graphApiVersion}/${pageId}/messages`;

    const controller = new AbortController();
    const timeoutTimer = setTimeout(() => controller.abort(), timeoutMs);

    const bodyPayload = {
      recipient: {
        id: recipientIgsid,
      },
      message: {
        text: text.trim(),
      },
    };

    try {
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify(bodyPayload),
        signal: controller.signal,
      });

      clearTimeout(timeoutTimer);

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        const errorObj = data.error || {};
        const code = errorObj.code || 0;
        const subcode = errorObj.error_subcode || 0;
        const type = errorObj.type || "OAuthException";
        const msg = errorObj.message || "Meta Graph API request failed";

        // Map known Meta error codes
        if (code === 190) {
          throw new TokenExpiredOrRevokedError(msg);
        }
        if (code === 10 || subcode === 2018001) {
          throw new MessagingWindowExpiredError(msg);
        }
        if (code === 4 || code === 17 || code === 613) {
          throw new RateLimitExceededError(msg);
        }

        throw new GraphAPIError(msg, code, subcode, type, response.status);
      }

      return {
        recipient_id: data.recipient_id || recipientIgsid,
        message_id: data.message_id,
      };
    } catch (err: unknown) {
      clearTimeout(timeoutTimer);

      if ((err as Error).name === "AbortError") {
        throw new GraphAPIError("Meta Graph API request timed out after 8 seconds", 408, 0, "TimeoutError", 408);
      }

      if (err instanceof GraphAPIError) {
        throw err;
      }

      throw new GraphAPIError(
        (err as Error).message || "Unknown error occurred while contacting Meta Graph API",
        500,
        0,
        "NetworkError",
        500
      );
    }
  }
}

