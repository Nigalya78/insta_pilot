/**
 * InstaPilot – Automatic Instagram DM AI Reply Integration Verification Suite
 *
 * Covers Phase 13:
 * A. AI Eligibility Engine (all 8 decision outcomes)
 * B. Subscription Quota & Cost Accounting (Starter/Growth/Pro/Business)
 * C. Gemini Key Validation & Placeholder Rejection
 * D. Language Safety & Multilingual Detection
 * E. MockAIProvider Deterministic Pipeline
 */

import {
  evaluateAutoReplyEligibility,
} from "../src/lib/ai/eligibility";
import {
  resolvePlanLimit,
  estimateGeminiCostUsd,
  getCurrentBillingPeriod,
} from "../src/lib/ai/quota";
import { isValidConfiguredGeminiKey } from "../src/lib/ai/providers/gemini";
import { detectLanguage } from "../src/lib/ai/language/language-detector";
import { MockAIProvider } from "../src/lib/ai/eval/mock-provider";

let passed = 0;
let failed = 0;

function assert(condition: boolean, label: string) {
  if (condition) {
    console.log(`[PASS] ${label}`);
    passed++;
  } else {
    console.error(`[FAIL] ${label}`);
    failed++;
  }
}

const baseEligibleInput = {
  senderType: "CUSTOMER",
  direction: "INBOUND",
  messageType: "TEXT",
  content: "Hi, is this silk saree available in Size M?",
  instagramAccountStatus: "CONNECTED",
  hasPageId: true,
  lastInboundAt: new Date(),
  controlMode: "AI_ACTIVE",
  conversationIsAiEnabled: true,
  workspaceAiEnabled: true,
  autoReplyEnabled: true,
  requireHumanApproval: false,
  quotaExhausted: false,
  alreadyProcessed: false,
  allowDraftWhenApprovalRequired: true,
};

async function runSuite() {
  console.log("=================================================================");
  console.log("  AUTOMATIC INSTAGRAM DM AI REPLY VERIFICATION SUITE");
  console.log("=================================================================\n");

  // A. Eligibility Engine
  console.log("--- A. Automatic Reply Eligibility Engine ---");
  const eligible = evaluateAutoReplyEligibility(baseEligibleInput);
  assert(
    eligible.eligible === true && eligible.decision === "ELIGIBLE" && !eligible.shouldGenerateDraftOnly,
    "Eligible when AI_ACTIVE, autoReplyEnabled, connected, within 24h, and quota available"
  );

  const aiDisabled = evaluateAutoReplyEligibility({
    ...baseEligibleInput,
    workspaceAiEnabled: false,
  });
  assert(
    aiDisabled.eligible === false && aiDisabled.decision === "AI_DISABLED",
    "Blocked with AI_DISABLED when workspace AI is disabled"
  );

  const autoReplyOff = evaluateAutoReplyEligibility({
    ...baseEligibleInput,
    autoReplyEnabled: false,
  });
  assert(
    autoReplyOff.eligible === false && autoReplyOff.decision === "AI_DISABLED",
    "Blocked with AI_DISABLED when autoReplyEnabled is false"
  );

  const humanActive = evaluateAutoReplyEligibility({
    ...baseEligibleInput,
    controlMode: "HUMAN_ACTIVE",
  });
  assert(
    humanActive.eligible === false && humanActive.decision === "HUMAN_TAKEOVER",
    "Blocked with HUMAN_TAKEOVER when controlMode is HUMAN_ACTIVE"
  );

  const paused = evaluateAutoReplyEligibility({
    ...baseEligibleInput,
    controlMode: "PAUSED",
  });
  assert(
    paused.eligible === false && paused.decision === "HUMAN_TAKEOVER",
    "Blocked with HUMAN_TAKEOVER when controlMode is PAUSED"
  );

  const approvalDraft = evaluateAutoReplyEligibility({
    ...baseEligibleInput,
    requireHumanApproval: true,
    allowDraftWhenApprovalRequired: true,
  });
  assert(
    approvalDraft.eligible === true && approvalDraft.shouldGenerateDraftOnly === true,
    "Allows draft-only generation when requireHumanApproval=true and allowDraftWhenApprovalRequired=true"
  );

  const approvalBlocked = evaluateAutoReplyEligibility({
    ...baseEligibleInput,
    requireHumanApproval: true,
    allowDraftWhenApprovalRequired: false,
  });
  assert(
    approvalBlocked.eligible === false && approvalBlocked.decision === "APPROVAL_REQUIRED",
    "Blocks direct auto-send with APPROVAL_REQUIRED when allowDraftWhenApprovalRequired=false"
  );

  const quotaExhausted = evaluateAutoReplyEligibility({
    ...baseEligibleInput,
    quotaExhausted: true,
  });
  assert(
    quotaExhausted.eligible === false && quotaExhausted.decision === "QUOTA_EXCEEDED",
    "Blocked with QUOTA_EXCEEDED when monthly reply quota is exhausted"
  );

  const duplicateMsg = evaluateAutoReplyEligibility({
    ...baseEligibleInput,
    alreadyProcessed: true,
  });
  assert(
    duplicateMsg.eligible === false && duplicateMsg.decision === "DUPLICATE_MESSAGE",
    "Blocked with DUPLICATE_MESSAGE when inbound message already has a completed reply"
  );

  const unsupportedType = evaluateAutoReplyEligibility({
    ...baseEligibleInput,
    messageType: "IMAGE",
    content: null,
  });
  assert(
    unsupportedType.eligible === false && unsupportedType.decision === "UNSUPPORTED_MESSAGE",
    "Blocked with UNSUPPORTED_MESSAGE for non-text/empty inbound message"
  );

  const expiredWindow = evaluateAutoReplyEligibility({
    ...baseEligibleInput,
    lastInboundAt: new Date(Date.now() - 25 * 60 * 60 * 1000),
  });
  assert(
    expiredWindow.eligible === false && expiredWindow.decision === "MESSAGE_NOT_ELIGIBLE",
    "Blocked with MESSAGE_NOT_ELIGIBLE when outside Meta 24h messaging window"
  );

  const sellerEcho = evaluateAutoReplyEligibility({
    ...baseEligibleInput,
    senderType: "PAGE",
    direction: "OUTBOUND",
  });
  assert(
    sellerEcho.eligible === false && sellerEcho.decision === "MESSAGE_NOT_ELIGIBLE",
    "Blocked with MESSAGE_NOT_ELIGIBLE for outbound/seller messages"
  );

  // B. Quota & Cost Accounting
  console.log("\n--- B. Subscription Quota & Cost Accounting ---");
  assert(resolvePlanLimit("STARTER") === 1000, "STARTER plan limit is 1,000 replies/month");
  assert(resolvePlanLimit("GROWTH") === 3000, "GROWTH plan limit is 3,000 replies/month");
  assert(resolvePlanLimit("PRO") === 8000, "PRO plan limit is 8,000 replies/month");
  assert(resolvePlanLimit("BUSINESS") === 20000, "BUSINESS plan limit is 20,000 replies/month");
  assert(resolvePlanLimit("STARTER", 5000) === 5000, "Custom monthlyReplyLimit override is respected");
  assert(
    estimateGeminiCostUsd("gemini-2.5-flash", 1000, 500) > 0,
    "estimateGeminiCostUsd calculates positive cost for token usage"
  );
  const period = getCurrentBillingPeriod(new Date("2026-11-15T10:00:00Z"));
  assert(
    period.periodStart.toISOString() === "2026-11-01T00:00:00.000Z" &&
      period.periodEnd.toISOString() === "2026-11-30T23:59:59.999Z",
    "Billing period resolves exact UTC month boundaries"
  );

  // C. Gemini Key Validation
  console.log("\n--- C. Gemini API Key Validation ---");
  assert(isValidConfiguredGeminiKey("") === false, "Rejects empty GEMINI_API_KEY");
  assert(isValidConfiguredGeminiKey("your-gemini-api-key") === false, "Rejects placeholder GEMINI_API_KEY");
  assert(isValidConfiguredGeminiKey("AIzaSyDummyExampleKey12345") === true, "Accepts non-placeholder key format");

  // D. Multilingual & MockAIProvider
  console.log("\n--- D. Multilingual Detection & Mock AI Generation ---");
  const taDetect = detectLanguage("Indha silk saree price enna?");
  assert(taDetect.language === "ta" && taDetect.isCodeMixed === true, "Detects Tanglish code-mixed Tamil");
  const hiDetect = detectLanguage("Bhaiya iska price kitna hai?");
  assert(hiDetect.language === "hi" && hiDetect.isCodeMixed === true, "Detects Hinglish code-mixed Hindi");

  const mockProvider = new MockAIProvider();
  const mockReply = await mockProvider.generateStructuredResponse({
    systemPrompt: "Test prompt",
    messages: [{ role: "user", content: "I want to talk to a human agent please" }],
  });
  assert(
    (mockReply.parsed as { responseType?: string }).responseType === "HUMAN_HANDOFF",
    "MockAIProvider triggers HUMAN_HANDOFF for human escalation request"
  );

  console.log(`\n=================================================================`);
  console.log(`  RESULT: ${passed} passed, ${failed} failed`);
  console.log(`=================================================================`);

  if (failed > 0) {
    process.exit(1);
  }
}

runSuite().catch((err) => {
  console.error("Test suite error:", err);
  process.exit(1);
});
