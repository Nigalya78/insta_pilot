import { AICompletionRequest, AICompletionResponse } from "./types";
import { GeminiProvider } from "./providers/gemini";
import { MockAIProvider } from "./eval/mock-provider";
import { AIConfigurationError } from "./errors";

/**
 * Provider-independent AI interface.
 * Allows seamless swapping of AI backends (e.g., Gemini, OpenAI, Claude).
 */
export interface AIProvider {
  readonly name: string;
  generateStructuredResponse(request: AICompletionRequest): Promise<AICompletionResponse>;
}

/**
 * Factory to resolve an AI provider instance by name.
 * Defaults to Gemini.
 */
export function getAIProvider(providerName: string = "gemini"): AIProvider {
  switch (providerName.toLowerCase()) {
    case "gemini":
    case "google":
      return new GeminiProvider();
    case "mock":
      return new MockAIProvider();
    default:
      throw new AIConfigurationError(`Unsupported AI provider: ${providerName}`);
  }
}

