import { AIProvider } from "../provider";
import { AICompletionRequest, AICompletionResponse } from "../types";
import { detectOrderIntent } from "../order-intent";

/**
 * Deterministic Mock AI Provider for Unit, Evaluation, and Quality Control Tests.
 * Never makes live or billable API calls.
 */
export class MockAIProvider implements AIProvider {
  public readonly name = "mock";
  private customResponses = new Map<string, unknown>();

  public setCustomResponse(promptSnippet: string, response: unknown) {
    this.customResponses.set(promptSnippet, response);
  }

  public clearCustomResponses() {
    this.customResponses.clear();
  }

  public async generateStructuredResponse(
    request: AICompletionRequest
  ): Promise<AICompletionResponse> {
    const startTime = Date.now();

    // 1. Check custom overrides first
    for (const [snippet, override] of this.customResponses.entries()) {
      const fullText = request.messages.map((m) => m.content).join(" ");
      if (fullText.includes(snippet) || request.systemPrompt.includes(snippet)) {
        return {
          rawText: JSON.stringify(override),
          parsed: override,
          usage: { promptTokens: 120, completionTokens: 45, totalTokens: 165 },
          durationMs: Date.now() - startTime,
          provider: "mock",
          model: "mock-model-v1",
        };
      }
    }

    // 2. Extract latest customer message
    const lastUserMessage = [...request.messages]
      .reverse()
      .find((m) => m.role === "user");
    const content = lastUserMessage?.content || "";

    // 3. Evaluate deterministic behavior matching Prompt 51 & Prompt 52 rules
    const detected = detectOrderIntent(content);

    let parsedResponse: Record<string, unknown>;

    // Handle Human Handoff
    if (detected.intent === "HUMAN_HANDOFF" || content.toLowerCase().includes("torn") || content.toLowerCase().includes("broken")) {
      parsedResponse = {
        responseType: "HUMAN_HANDOFF",
        text: "Connecting you with a team member who will assist you shortly.",
        intent: "HUMAN_HANDOFF",
        confidence: 0.99,
        clarificationFields: [],
        toolRequest: null,
        handoffReason: "Customer requested human or reported damaged item",
      };
    }
    // Handle Explicit Order Confirmation
    else if (detected.intent === "ORDER_CONFIRMATION") {
      parsedResponse = {
        responseType: "TOOL_REQUEST",
        text: "Placing your confirmed order...",
        intent: "ORDER_CONFIRMATION",
        confidence: 0.98,
        clarificationFields: [],
        toolRequest: {
          toolName: "cart_confirm_and_place_order",
          parameters: { explicitCustomerConfirmation: true },
        },
        handoffReason: null,
      };
    }
    // Handle Add to Cart
    else if (detected.intent === "ADD_ITEM") {
      parsedResponse = {
        responseType: "TOOL_REQUEST",
        text: "Adding item to your cart...",
        intent: "ADD_ITEM",
        confidence: 0.95,
        clarificationFields: [],
        toolRequest: {
          toolName: "cart_add_item",
          parameters: {
            productQuery: content,
            quantity: detected.extractedData?.quantity || 1,
          },
        },
        handoffReason: null,
      };
    }
    // Handle Price/Product Inquiries
    else if (detected.intent === "PRODUCT_INQUIRY" || detected.intent === "PURCHASE_INTENT") {
      // Check if size clarification is needed
      if (
        content.toLowerCase().includes("anarkali") &&
        !content.toLowerCase().includes("size")
      ) {
        parsedResponse = {
          responseType: "CLARIFICATION",
          text: "Which size would you prefer for the Velvet Anarkali? We have Size S, M, and L available.",
          intent: "PURCHASE_INTENT",
          confidence: 0.92,
          clarificationFields: ["size"],
          toolRequest: null,
          handoffReason: null,
        };
      } else if (content.toLowerCase().includes("avail") || content.toLowerCase().includes("stock")) {
        parsedResponse = {
          responseType: "TOOL_REQUEST",
          text: "Checking live stock availability...",
          intent: "PRODUCT_INQUIRY",
          confidence: 0.95,
          clarificationFields: [],
          toolRequest: {
            toolName: "check_inventory_availability",
            parameters: { productQuery: content },
          },
          handoffReason: null,
        };
      } else {
        parsedResponse = {
          responseType: "TOOL_REQUEST",
          text: "Looking up product details...",
          intent: detected.intent,
          confidence: 0.94,
          clarificationFields: [],
          toolRequest: {
            toolName: "search_products",
            parameters: { query: content },
          },
          handoffReason: null,
        };
      }
    }
    // Default reply
    else {
      parsedResponse = {
        responseType: "TEXT_REPLY",
        text: "Thank you for reaching out! How can I assist you with your order today?",
        intent: detected.intent,
        confidence: 0.88,
        clarificationFields: [],
        toolRequest: null,
        handoffReason: null,
      };
    }

    return {
      rawText: JSON.stringify(parsedResponse),
      parsed: parsedResponse,
      usage: {
        promptTokens: 150,
        completionTokens: 50,
        totalTokens: 200,
      },
      durationMs: Date.now() - startTime,
      provider: "mock",
      model: "mock-evaluator-v1",
    };
  }
}
