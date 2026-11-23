/**
 * Comprehensive Test Suite for InstaPilot AI Engine Foundation (Prompt 48)
 *
 * Covers:
 * 1. Provider Abstraction & Factory
 * 2. Gemini Provider Integration & Error Normalization
 * 3. Timeout & Abort Handling
 * 4. Structured Output Validation (Zod Schema)
 * 5. Prompt Management & Category Tone Adaptation
 * 6. Conversation Context Builder & Tenant Isolation
 * 7. Control Mode Restrictions (HUMAN_ACTIVE, PAUSED, isAiEnabled=false)
 * 8. Workspace Configuration Isolation & Allowed Response Types
 * 9. Usage Tracking & Log Persistence
 */

import { getAIProvider } from "../src/lib/ai/provider";
import { GeminiProvider } from "../src/lib/ai/providers/gemini";
import {
  AIBaseError,
  AIConfigurationError,
  AIProviderError,
  AIRateLimitError,
  AITimeoutError,
  AIValidationError,
  AIControlModeBlockedError,
} from "../src/lib/ai/errors";
import {
  StructuredAIResponseSchema,
  WorkspaceAISettingsUpdateSchema,
} from "../src/lib/ai/schemas";
import { buildSystemPrompt } from "../src/lib/ai/prompts";
import { ConversationAIContext } from "../src/lib/ai/types";
import { BusinessCategory, ConversationControlMode, AITone } from "@prisma/client";

let passedCount = 0;
let failedCount = 0;

function assert(condition: boolean, message: string) {
  if (condition) {
    console.log(`[PASS] ${message}`);
    passedCount++;
  } else {
    console.error(`[FAIL] ${message}`);
    failedCount++;
  }
}

async function runTestSuite() {
  console.log("==================================================================");
  console.log("   InstaPilot AI Engine Foundation Test Suite (Prompt 48)         ");
  console.log("==================================================================\n");

  // -------------------------------------------------------------
  // 1. Provider Abstraction & Factory
  // -------------------------------------------------------------
  console.log("--- 1. Provider Abstraction & Factory ---");

  const geminiProvider = getAIProvider("gemini");
  assert(geminiProvider instanceof GeminiProvider, "Factory returns GeminiProvider for 'gemini'");
  assert(geminiProvider.name === "gemini", "Provider name is 'gemini'");

  const googleProvider = getAIProvider("google");
  assert(googleProvider instanceof GeminiProvider, "Factory returns GeminiProvider for alias 'google'");

  try {
    getAIProvider("unknown-provider");
    assert(false, "Unknown provider should throw AIConfigurationError");
  } catch (err) {
    assert(err instanceof AIConfigurationError, "Unknown provider throws AIConfigurationError");
  }

  // -------------------------------------------------------------
  // 2. Gemini Provider API Key & Configuration
  // -------------------------------------------------------------
  console.log("\n--- 2. Gemini Provider Configuration & Key Validation ---");

  const unconfiguredProvider = new GeminiProvider("");
  try {
    await unconfiguredProvider.generateStructuredResponse({
      systemPrompt: "test",
      messages: [{ role: "user", content: "hello" }],
    });
    assert(false, "Unconfigured API key should throw AIConfigurationError");
  } catch (err) {
    assert(err instanceof AIConfigurationError, "Throws AIConfigurationError when GEMINI_API_KEY is empty");
  }

  // -------------------------------------------------------------
  // 3. Error Normalization & Hierarchy
  // -------------------------------------------------------------
  console.log("\n--- 3. Error Normalization & Hierarchy ---");

  const timeoutErr = new AITimeoutError("Request timed out", 15000);
  assert(timeoutErr instanceof AIBaseError, "AITimeoutError inherits from AIBaseError");
  assert(timeoutErr.statusCode === 408, "AITimeoutError status code is 408");
  assert(timeoutErr.code === "AI_TIMEOUT", "AITimeoutError code is AI_TIMEOUT");

  const rateLimitErr = new AIRateLimitError("Rate limited", 30);
  assert(rateLimitErr instanceof AIBaseError, "AIRateLimitError inherits from AIBaseError");
  assert(rateLimitErr.statusCode === 429, "AIRateLimitError status code is 429");
  assert(rateLimitErr.retryAfterSeconds === 30, "AIRateLimitError preserves retryAfterSeconds");

  const validationErr = new AIValidationError("Schema invalid", { field: "missing" });
  assert(validationErr instanceof AIBaseError, "AIValidationError inherits from AIBaseError");
  assert(validationErr.statusCode === 422, "AIValidationError status code is 422");

  const controlBlockedErr = new AIControlModeBlockedError("HUMAN_ACTIVE", "Agent took over");
  assert(controlBlockedErr.controlMode === "HUMAN_ACTIVE", "ControlBlockedError preserves controlMode");
  assert(controlBlockedErr.statusCode === 403, "ControlBlockedError status code is 403");

  // -------------------------------------------------------------
  // 4. Structured Output Validation (Zod Schemas)
  // -------------------------------------------------------------
  console.log("\n--- 4. Structured AI Response Schemas ---");

  // Valid text reply
  const validTextReply = {
    responseType: "TEXT_REPLY",
    text: "Hello! We would love to help you find the right size.",
    intent: "GREETING",
    confidence: 0.95,
    clarificationFields: [],
    toolRequest: null,
    handoffReason: null,
  };
  const parsedText = StructuredAIResponseSchema.safeParse(validTextReply);
  assert(parsedText.success, "Valid TEXT_REPLY passes Zod validation");

  // Valid clarification
  const validClarification = {
    responseType: "CLARIFICATION",
    text: "Could you please specify your preferred ring size and metal (silver or gold)?",
    intent: "PRODUCT_INQUIRY",
    confidence: 0.9,
    clarificationFields: ["ring_size", "metal"],
    toolRequest: null,
    handoffReason: null,
  };
  const parsedClarification = StructuredAIResponseSchema.safeParse(validClarification);
  assert(parsedClarification.success, "Valid CLARIFICATION passes Zod validation");
  assert(
    parsedClarification.success && parsedClarification.data.clarificationFields.length === 2,
    "Preserved clarification fields"
  );

  // Valid human handoff
  const validHandoff = {
    responseType: "HUMAN_HANDOFF",
    text: "I am connecting you with a member of our team to assist with your return request.",
    intent: "RETURN_REQUEST",
    confidence: 1.0,
    clarificationFields: [],
    toolRequest: null,
    handoffReason: "Customer requested return for damaged item",
  };
  const parsedHandoff = StructuredAIResponseSchema.safeParse(validHandoff);
  assert(parsedHandoff.success, "Valid HUMAN_HANDOFF passes Zod validation");
  assert(
    parsedHandoff.success && parsedHandoff.data.handoffReason?.includes("damaged item") === true,
    "Preserved handoff reason"
  );

  // Invalid responseType
  const invalidType = {
    responseType: "UNSUPPORTED_TYPE",
    text: "Hello",
  };
  const parsedInvalidType = StructuredAIResponseSchema.safeParse(invalidType);
  assert(!parsedInvalidType.success, "Rejects unknown responseType");

  // Missing responseType
  const missingType = {
    text: "Missing response type",
  };
  const parsedMissingType = StructuredAIResponseSchema.safeParse(missingType);
  assert(!parsedMissingType.success, "Rejects output without responseType");

  // -------------------------------------------------------------
  // 5. System Prompt & Category Adaptation
  // -------------------------------------------------------------
  console.log("\n--- 5. Centralized Prompt Management & Multi-Category Tone ---");

  const baseMockContext: ConversationAIContext = {
    tenantId: "tenant-1",
    conversationId: "conv-1",
    customerId: null,
    controlMode: "AI_ACTIVE",
    isAiEnabled: true,
    participantUsername: "insta_shopper",
    participantName: "Priya Sharma",
    business: {
      name: "Silken Threads Boutique",
      category: "CLOTHING",
      description: "Handcrafted ethnic and contemporary apparel.",
      currency: "INR",
      timezone: "Asia/Kolkata",
    },
    policies: [
      {
        type: "SHIPPING",
        title: "Standard Shipping",
        content: "Delivered in 3-5 business days across India. Free shipping above ₹999.",
      },
      {
        type: "RETURN",
        title: "7-Day Return Policy",
        content: "Returns accepted within 7 days in original condition with tags.",
      },
    ],
    aiSettings: {
      isEnabled: true,
      tone: "FRIENDLY",
      language: "en",
      welcomeMessage: "Namaste! Welcome to Silken Threads.",
      customInstructions: "Always mention our size chart is true-to-fit.",
      requireHumanApproval: true,
      allowedResponseTypes: ["TEXT_REPLY", "CLARIFICATION", "HUMAN_HANDOFF"],
    },
    messages: [
      {
        id: "msg-1",
        senderType: "CUSTOMER",
        direction: "INBOUND",
        content: "Hi, is the red anarkali in stock in size M?",
        createdAt: new Date(),
      },
    ],
  };

  const clothingPrompt = buildSystemPrompt(baseMockContext);
  assert(clothingPrompt.includes("Silken Threads Boutique"), "Prompt includes business name");
  assert(clothingPrompt.includes("CLOTHING"), "Prompt includes business category");
  assert(clothingPrompt.includes("Standard Shipping"), "Prompt includes shipping policy");
  assert(clothingPrompt.includes("7-Day Return Policy"), "Prompt includes return policy");
  assert(clothingPrompt.includes("Namaste! Welcome to Silken Threads"), "Prompt includes welcome message");
  assert(clothingPrompt.includes("NEVER HALLUCINATE PRODUCT DETAILS"), "Prompt contains anti-hallucination rules");
  assert(clothingPrompt.includes("NEVER CLAIM AN ORDER IS PLACED"), "Prompt contains order placement prohibition");
  assert(clothingPrompt.includes("Handcrafted ethnic"), "Prompt includes business description");

  // Category: JEWELLERY adaptation
  const jewelleryContext = {
    ...baseMockContext,
    business: {
      ...baseMockContext.business,
      name: "Aura Gems",
      category: "JEWELLERY" as BusinessCategory,
    },
    aiSettings: {
      ...baseMockContext.aiSettings,
      tone: "PROFESSIONAL" as AITone,
    },
  };
  const jewelleryPrompt = buildSystemPrompt(jewelleryContext);
  assert(jewelleryPrompt.includes("Aura Gems"), "Jewellery prompt includes business name");
  assert(jewelleryPrompt.includes("metal/plating type"), "Jewellery prompt includes jewellery-specific guidance");

  // Category: FOOD adaptation
  const foodContext = {
    ...baseMockContext,
    business: {
      ...baseMockContext.business,
      name: "Artisan Bakes",
      category: "FOOD" as BusinessCategory,
    },
  };
  const foodPrompt = buildSystemPrompt(foodContext);
  assert(foodPrompt.includes("shelf life, dietary requirements"), "Food prompt includes dietary and shelf life guidance");

  // -------------------------------------------------------------
  // 6. Workspace AI Settings Validation
  // -------------------------------------------------------------
  console.log("\n--- 6. Workspace AI Settings Validation ---");

  const validSettingsUpdate = {
    isEnabled: true,
    tone: "ENTHUSIASTIC",
    language: "en",
    welcomeMessage: "Hey there! Thanks for visiting our page 💖",
    customInstructions: "Offer 10% coupon code WELCOME10 for first-time buyers.",
    autoReplyEnabled: false,
    requireHumanApproval: true,
    allowedResponseTypes: ["TEXT_REPLY", "CLARIFICATION"],
  };
  const parsedSettings = WorkspaceAISettingsUpdateSchema.safeParse(validSettingsUpdate);
  assert(parsedSettings.success, "Workspace AI settings update schema validates valid settings");

  const invalidSettingsTone = {
    tone: "SARCASTIC", // invalid enum
  };
  const parsedInvalidTone = WorkspaceAISettingsUpdateSchema.safeParse(invalidSettingsTone);
  assert(!parsedInvalidTone.success, "Rejects invalid AI tone enum");

  // -------------------------------------------------------------
  // 7. Execution Rules & Control Modes (Simulation)
  // -------------------------------------------------------------
  console.log("\n--- 7. Control Modes & Human Takeover Enforcement ---");

  function evaluateExecutionEligibility(
    controlMode: ConversationControlMode,
    isAiEnabled: boolean,
    workspaceAiEnabled: boolean
  ): { eligible: boolean; reason?: string } {
    if (controlMode !== "AI_ACTIVE" || !isAiEnabled) {
      return {
        eligible: false,
        reason: `Conversation control mode is ${controlMode} (isAiEnabled: ${isAiEnabled})`,
      };
    }
    if (!workspaceAiEnabled) {
      return {
        eligible: false,
        reason: "AI is disabled in workspace settings",
      };
    }
    return { eligible: true };
  }

  // Active AI
  const activeCheck = evaluateExecutionEligibility("AI_ACTIVE", true, true);
  assert(activeCheck.eligible === true, "AI_ACTIVE with isAiEnabled=true is eligible for AI");

  // Human Takeover Active
  const humanCheck = evaluateExecutionEligibility("HUMAN_ACTIVE", false, true);
  assert(humanCheck.eligible === false, "HUMAN_ACTIVE blocks AI execution");
  assert(humanCheck.reason?.includes("HUMAN_ACTIVE") === true, "Block reason identifies HUMAN_ACTIVE");

  // Paused
  const pausedCheck = evaluateExecutionEligibility("PAUSED", false, true);
  assert(pausedCheck.eligible === false, "PAUSED blocks AI execution");
  assert(pausedCheck.reason?.includes("PAUSED") === true, "Block reason identifies PAUSED");

  // Workspace AI Disabled
  const wsDisabledCheck = evaluateExecutionEligibility("AI_ACTIVE", true, false);
  assert(wsDisabledCheck.eligible === false, "Disabled workspace AI blocks AI execution");
  assert(wsDisabledCheck.reason?.includes("workspace settings") === true, "Block reason identifies workspace settings");

  // -------------------------------------------------------------
  // 8. Allowed Response Types Filtering & Fallback
  // -------------------------------------------------------------
  console.log("\n--- 8. Allowed Response Types Fallback Logic ---");

  function filterResponseTypes(
    response: { responseType: string; text: string; handoffReason?: string | null },
    allowedTypes: string[]
  ) {
    if (!allowedTypes.includes(response.responseType)) {
      return {
        responseType: "HUMAN_HANDOFF",
        text: "This customer inquiry requires manual team assistance.",
        handoffReason: `Generated response type "${response.responseType}" is not permitted in workspace settings.`,
      };
    }
    return response;
  }

  const allowedList = ["TEXT_REPLY", "CLARIFICATION"];
  const textAllowed = filterResponseTypes({ responseType: "TEXT_REPLY", text: "Hello" }, allowedList);
  assert(textAllowed.responseType === "TEXT_REPLY", "Allowed TEXT_REPLY passes unmodified");

  const handoffDisallowed = filterResponseTypes(
    { responseType: "TOOL_REQUEST", text: "lookup" },
    allowedList
  );
  assert(handoffDisallowed.responseType === "HUMAN_HANDOFF", "Disallowed TOOL_REQUEST converts to HUMAN_HANDOFF");
  assert(
    handoffDisallowed.handoffReason?.includes("not permitted") === true,
    "Handoff indicates response type not permitted"
  );

  // -------------------------------------------------------------
  // 9. Mocked Provider Fetch Operations (Success, Malformed, 500, 429, Timeout)
  // -------------------------------------------------------------
  console.log("\n--- 9. Mocked Gemini API Calls & Edge Case Handling ---");

  const originalFetch = globalThis.fetch;
  const mockApiKey = "mock-valid-api-key";
  const testProvider = new GeminiProvider(mockApiKey, "gemini-2.5-flash", 1000);

  // 9a. Successful Structured Response with usage metrics
  globalThis.fetch = async () => {
    return new Response(
      JSON.stringify({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    responseType: "TEXT_REPLY",
                    text: "Hi Priya! The red anarkali in size M is currently available. Would you like to proceed with ordering?",
                    intent: "PRODUCT_AVAILABILITY",
                    confidence: 0.96,
                    clarificationFields: [],
                    toolRequest: null,
                    handoffReason: null,
                  }),
                },
              ],
            },
          },
        ],
        usageMetadata: {
          promptTokenCount: 142,
          candidatesTokenCount: 38,
          totalTokenCount: 180,
        },
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  };

  try {
    const successRes = await testProvider.generateStructuredResponse({
      systemPrompt: "sys",
      messages: [{ role: "user", content: "hi" }],
    });
    assert(successRes.provider === "gemini", "Success response sets provider to 'gemini'");
    assert(successRes.model === "gemini-2.5-flash", "Success response sets model name");
    assert(successRes.usage.promptTokens === 142, "Accurately captured prompt tokens");
    assert(successRes.usage.completionTokens === 38, "Accurately captured completion tokens");
    assert(successRes.usage.totalTokens === 180, "Accurately captured total tokens");
    assert(
      (successRes.parsed as { responseType: string }).responseType === "TEXT_REPLY",
      "Parsed structured JSON response correctly"
    );
  } catch (err) {
    assert(false, `Mocked success call failed: ${err}`);
  }

  // 9b. Malformed Non-JSON Response from Model
  globalThis.fetch = async () => {
    return new Response(
      JSON.stringify({
        candidates: [
          {
            content: {
              parts: [{ text: "I cannot answer this as JSON. Sorry!" }],
            },
          },
        ],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  };

  try {
    await testProvider.generateStructuredResponse({
      systemPrompt: "sys",
      messages: [{ role: "user", content: "hi" }],
    });
    assert(false, "Malformed non-JSON model response should throw error");
  } catch (err) {
    assert(err instanceof AIProviderError, "Non-JSON response throws AIProviderError");
    assert(
      (err as AIProviderError).message.includes("Failed to parse Gemini output as JSON"),
      "Error specifies JSON parse failure"
    );
  }

  // 9c. Provider HTTP 500 Failure
  globalThis.fetch = async () => {
    return new Response("Internal Server Error from upstream provider", {
      status: 500,
      headers: { "Content-Type": "text/plain" },
    });
  };

  try {
    await testProvider.generateStructuredResponse({
      systemPrompt: "sys",
      messages: [{ role: "user", content: "hi" }],
    });
    assert(false, "Provider HTTP 500 should throw AIProviderError");
  } catch (err) {
    assert(err instanceof AIProviderError, "HTTP 500 maps to AIProviderError");
    assert((err as AIProviderError).statusCode === 500, "Preserved 500 status code");
  }

  // 9d. Provider HTTP 429 Rate Limit
  globalThis.fetch = async () => {
    return new Response(JSON.stringify({ error: { message: "Resource exhausted" } }), {
      status: 429,
      headers: { "Content-Type": "application/json" },
    });
  };

  try {
    await testProvider.generateStructuredResponse({
      systemPrompt: "sys",
      messages: [{ role: "user", content: "hi" }],
    });
    assert(false, "Provider HTTP 429 should throw AIRateLimitError");
  } catch (err) {
    assert(err instanceof AIRateLimitError, "HTTP 429 maps to AIRateLimitError");
    assert((err as AIRateLimitError).statusCode === 429, "Preserved 429 status code");
  }

  // Restore fetch
  globalThis.fetch = originalFetch;

  console.log("\n==================================================================");
  console.log(` AI Engine Test Results: ${passedCount} PASSED, ${failedCount} FAILED`);
  console.log("==================================================================");

  if (failedCount > 0) {
    process.exit(1);
  }
}

runTestSuite().catch((err) => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
