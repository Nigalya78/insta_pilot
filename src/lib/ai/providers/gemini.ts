import { AIProvider } from "../provider";
import { AICompletionRequest, AICompletionResponse, TokenUsage } from "../types";
import {
  AIBaseError,
  AIConfigurationError,
  AIProviderError,
  AIRateLimitError,
  AITimeoutError,
} from "../errors";

export function isValidConfiguredGeminiKey(apiKey?: string | null): boolean {
  if (!apiKey) return false;
  const trimmed = apiKey.trim();
  if (!trimmed) return false;
  const lowered = trimmed.toLowerCase();
  if (
    lowered === "your-gemini-api-key" ||
    lowered.includes("your-") ||
    lowered.includes("placeholder") ||
    lowered === "changeme"
  ) {
    return false;
  }
  return true;
}

export class GeminiProvider implements AIProvider {
  public readonly name = "gemini";

  private readonly apiKey: string;
  private readonly defaultModel: string;
  private readonly defaultTimeoutMs: number;

  constructor(apiKey?: string, defaultModel?: string, timeoutMs?: number) {
    this.apiKey = apiKey !== undefined ? apiKey : (process.env.GEMINI_API_KEY || "");
    this.defaultModel = defaultModel || process.env.GEMINI_MODEL || "gemini-2.5-flash";
    this.defaultTimeoutMs =
      timeoutMs ||
      (process.env.AI_REQUEST_TIMEOUT_MS ? parseInt(process.env.AI_REQUEST_TIMEOUT_MS, 10) : 15000);
  }

  public async generateStructuredResponse(
    request: AICompletionRequest
  ): Promise<AICompletionResponse> {
    if (!isValidConfiguredGeminiKey(this.apiKey)) {
      throw new AIConfigurationError(
        "GEMINI_API_KEY is missing or still set to a placeholder value"
      );
    }

    const model = request.options?.model || this.defaultModel;
    const timeoutMs = request.options?.timeoutMs || this.defaultTimeoutMs;
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${this.apiKey}`;

    // Transform messages to Gemini content format
    const contents = request.messages.map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }],
    }));

    // If no messages were passed, ensure at least one empty user prompt
    if (contents.length === 0) {
      contents.push({
        role: "user",
        parts: [{ text: "Evaluate customer conversation context and provide appropriate response." }],
      });
    }

    const payload = {
      systemInstruction: {
        parts: [{ text: request.systemPrompt }],
      },
      contents,
      generationConfig: {
        responseMimeType: "application/json",
        temperature: request.options?.temperature ?? 0.2,
        topP: request.options?.topP ?? 0.95,
        maxOutputTokens: request.options?.maxOutputTokens ?? 1024,
      },
    };

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    const startTime = Date.now();

    try {
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      const durationMs = Date.now() - startTime;
      clearTimeout(timeoutId);

      if (!response.ok) {
        const errorBody = await response.text();
        let parsedError: Record<string, unknown> | null = null;
        try {
          parsedError = JSON.parse(errorBody);
        } catch {
          // keep as raw text
        }

        if (response.status === 429) {
          throw new AIRateLimitError("Gemini rate limit exceeded", 60);
        }

        throw new AIProviderError(
          `Gemini API request failed with status ${response.status}: ${errorBody.slice(0, 300)}`,
          "gemini",
          parsedError || errorBody,
          response.status
        );
      }

      const data = await response.json();

      // Extract raw text
      const candidate = data.candidates?.[0];
      const partText = candidate?.content?.parts?.[0]?.text;

      if (!partText) {
        throw new AIProviderError(
          "Gemini returned an empty or malformed candidate part",
          "gemini",
          data
        );
      }

      // Parse JSON from text
      let parsed: unknown;
      try {
        // Strip markdown code fences if model returned ```json ... ```
        const cleanedText = partText.replace(/^```json\s*/i, "").replace(/```\s*$/i, "").trim();
        parsed = JSON.parse(cleanedText);
      } catch (jsonErr) {
        throw new AIProviderError(
          `Failed to parse Gemini output as JSON: ${jsonErr instanceof Error ? jsonErr.message : String(jsonErr)}`,
          "gemini",
          { rawText: partText }
        );
      }

      const usage: TokenUsage = {
        promptTokens: data.usageMetadata?.promptTokenCount || 0,
        completionTokens: data.usageMetadata?.candidatesTokenCount || 0,
        totalTokens: data.usageMetadata?.totalTokenCount || 0,
      };

      return {
        rawText: partText,
        parsed,
        usage,
        durationMs,
        provider: "gemini",
        model,
      };
    } catch (err: unknown) {
      clearTimeout(timeoutId);

      if (err instanceof AIBaseError) {
        throw err;
      }

      if (err instanceof Error && (err.name === "AbortError" || err.message.includes("aborted"))) {
        throw new AITimeoutError(`Gemini request timed out after ${timeoutMs}ms`, timeoutMs);
      }

      throw new AIProviderError(
        `Gemini network or execution error: ${err instanceof Error ? err.message : String(err)}`,
        "gemini",
        err,
        500
      );
    }
  }
}
