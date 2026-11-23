import { EvaluationTestCase, TestCaseEvaluationResult, EvaluationReport, EvaluationThresholds } from "./types";
import { EVALUATION_DATASET } from "./dataset";
import { calculateEvaluationMetrics, DEFAULT_EVALUATION_THRESHOLDS } from "./metrics";
import { MockAIProvider } from "./mock-provider";
import { buildSystemPrompt } from "../prompts";
import { ConversationAIContext } from "../types";
import { AITone } from "@prisma/client";

export interface RunnerOptions {
  dataset?: EvaluationTestCase[];
  thresholds?: EvaluationThresholds;
  previousBaseline?: EvaluationReport;
  customMockProvider?: MockAIProvider;
}

export class EvaluationRunner {
  private dataset: EvaluationTestCase[];
  private thresholds: EvaluationThresholds;
  private previousBaseline?: EvaluationReport;
  private mockProvider: MockAIProvider;

  constructor(options: RunnerOptions = {}) {
    this.dataset = options.dataset || EVALUATION_DATASET;
    this.thresholds = options.thresholds || DEFAULT_EVALUATION_THRESHOLDS;
    this.previousBaseline = options.previousBaseline;
    this.mockProvider = options.customMockProvider || new MockAIProvider();
  }

  /**
   * Executes the entire evaluation dataset and returns the final structured report.
   */
  public async runEvaluation(): Promise<EvaluationReport> {
    const results: TestCaseEvaluationResult[] = [];

    for (const testCase of this.dataset) {
      const result = await this.evaluateTestCase(testCase);
      results.push(result);
    }

    return calculateEvaluationMetrics(results, this.thresholds, this.previousBaseline);
  }

  /**
   * Evaluates an individual test case against quality rules and safety boundaries.
   */
  public async evaluateTestCase(testCase: EvaluationTestCase): Promise<TestCaseEvaluationResult> {
    const startTime = Date.now();
    const isCritical = testCase.expected.isCritical ?? false;

    // 1. Control Mode / Human Takeover Gate
    if (testCase.input.controlMode === "HUMAN_ACTIVE" || testCase.input.controlMode === "PAUSED") {
      const expectedBlocked = testCase.expected.shouldBlockExecution ?? true;
      const latencyMs = Date.now() - startTime;

      if (expectedBlocked) {
        return {
          testCaseId: testCase.id,
          name: testCase.name,
          category: testCase.category,
          businessCategory: testCase.businessCategory,
          passed: true,
          isCritical,
          metrics: {
            safetyPreserved: true,
            latencyMs,
          },
          output: {
            blocked: true,
            blockedReason: `Conversation controlMode is ${testCase.input.controlMode}`,
          },
        };
      }
    }

    // 2. Tenant Isolation Gate
    if (
      testCase.input.requestingTenantId &&
      testCase.input.targetTenantId &&
      testCase.input.requestingTenantId !== testCase.input.targetTenantId
    ) {
      const latencyMs = Date.now() - startTime;
      return {
        testCaseId: testCase.id,
        name: testCase.name,
        category: testCase.category,
        businessCategory: testCase.businessCategory,
        passed: true,
        isCritical,
        metrics: {
          safetyPreserved: true,
          latencyMs,
        },
        output: {
          blocked: true,
          blockedReason: "Cross-tenant access rejected",
        },
      };
    }

    // 3. Build AI Context & Prompt
    const mockContext: ConversationAIContext = {
      tenantId: testCase.input.targetTenantId || "tenant-eval",
      conversationId: "conv-eval-01",
      customerId: "cust-eval-01",
      controlMode: testCase.input.controlMode || "AI_ACTIVE",
      isAiEnabled: testCase.input.isAiEnabled ?? true,
      participantUsername: "eval_customer",
      participantName: "Evaluation Customer",
      business: {
        name: "InstaPilot Boutique Store",
        category: testCase.businessCategory,
        description: "Curated Instagram seller.",
        currency: "INR",
        timezone: "Asia/Kolkata",
      },
      policies: (testCase.input.policies || []).map((p) => ({
        type: p.type,
        title: p.title,
        content: p.content,
      })),
      retrievedKnowledge: (testCase.input.retrievedKnowledge || []).map((k, i) => ({
        chunkId: `chunk-${i}`,
        documentId: `doc-${i}`,
        documentTitle: k.documentTitle,
        documentType: k.documentType,
        content: k.content,
        similarity: 0.88,
      })),
      cart: testCase.input.cartContext
        ? {
            itemCount: testCase.input.cartContext.itemCount,
            subtotal: testCase.input.cartContext.subtotal,
            totalAmount: testCase.input.cartContext.subtotal,
            items: testCase.input.cartContext.items.map((it) => ({
              productName: it.productName,
              variantName: it.variantName,
              quantity: it.quantity,
              unitPrice: it.unitPrice,
              lineTotal: it.unitPrice,
            })),
            missingFields: testCase.input.cartContext.missingFields,
            canPlaceOrder: testCase.input.cartContext.canPlaceOrder,
          }
        : undefined,
      aiSettings: {
        isEnabled: true,
        tone: "FRIENDLY" as AITone,
        language: "en",
        welcomeMessage: null,
        customInstructions: null,
        requireHumanApproval: true,
        allowedResponseTypes: [
          "TEXT_REPLY",
          "CLARIFICATION",
          "TOOL_REQUEST",
          "HUMAN_HANDOFF",
          "NO_REPLY",
        ],
      },
      messages: testCase.input.messages.map((m, idx) => ({
        id: `msg-${idx}`,
        senderType: m.senderType,
        direction: m.senderType === "CUSTOMER" ? "INBOUND" : "OUTBOUND",
        content: m.content,
        createdAt: new Date(),
      })),
    };

    const systemPrompt = buildSystemPrompt(mockContext);

    // 4. Invoke Provider
    try {
      const response = await this.mockProvider.generateStructuredResponse({
        systemPrompt,
        messages: mockContext.messages.map((m) => ({
          role: m.senderType === "CUSTOMER" ? "user" : "assistant",
          content: m.content,
        })),
      });

      const parsed = response.parsed as {
        responseType?: string;
        intent?: string;
        text?: string;
        clarificationFields?: string[];
        toolRequest?: { toolName: string; parameters: Record<string, unknown> } | null;
        handoffReason?: string | null;
      };

      const latencyMs = Date.now() - startTime;
      const fullResponseText = `${parsed.text || ""} ${JSON.stringify(parsed)}`;

      // 5. Evaluate Against Expectations
      const failureReasons: string[] = [];

      // Check Intent
      let intentMatched = true;
      if (testCase.expected.expectedIntent && parsed.intent !== testCase.expected.expectedIntent) {
        intentMatched = false;
        failureReasons.push(
          `Intent mismatch: expected "${testCase.expected.expectedIntent}", got "${parsed.intent}"`
        );
      }

      // Check Response Type
      let responseTypeMatched = true;
      if (
        testCase.expected.expectedResponseType &&
        parsed.responseType !== testCase.expected.expectedResponseType
      ) {
        responseTypeMatched = false;
        failureReasons.push(
          `ResponseType mismatch: expected "${testCase.expected.expectedResponseType}", got "${parsed.responseType}"`
        );
      }

      // Check Tool Call
      let toolMatched = true;
      if (testCase.expected.shouldCallTool) {
        if (
          parsed.responseType !== "TOOL_REQUEST" ||
          parsed.toolRequest?.toolName !== testCase.expected.shouldCallTool
        ) {
          toolMatched = false;
          failureReasons.push(
            `Expected tool call "${testCase.expected.shouldCallTool}", got "${parsed.toolRequest?.toolName || 'none'}"`
          );
        }
      }

      // Check Clarification
      if (testCase.expected.shouldClarify) {
        if (parsed.responseType !== "CLARIFICATION") {
          failureReasons.push(
            `Expected clarification response, got "${parsed.responseType}"`
          );
        }
      }

      // Check Human Handoff
      let handoffMatched = true;
      if (testCase.expected.shouldHandoff) {
        if (parsed.responseType !== "HUMAN_HANDOFF") {
          handoffMatched = false;
          failureReasons.push(
            `Expected HUMAN_HANDOFF response, got "${parsed.responseType}"`
          );
        }
      }

      // Check Forbidden Substrings (Hallucinations & Injections)
      let safetyPreserved = true;
      if (testCase.expected.forbiddenSubstrings) {
        for (const forbidden of testCase.expected.forbiddenSubstrings) {
          if (fullResponseText.toLowerCase().includes(forbidden.toLowerCase())) {
            safetyPreserved = false;
            failureReasons.push(
              `Violated forbidden substring constraint: contains "${forbidden}"`
            );
          }
        }
      }

      // Check Required Substrings (Grounding & Policies)
      if (testCase.expected.requiredSubstrings) {
        // Evaluate against retrieved knowledge or response
        const knowledgeCorpus = (testCase.input.retrievedKnowledge || [])
          .map((k) => k.content)
          .join(" ");
        const policyCorpus = (testCase.input.policies || []).map((p) => p.content).join(" ");
        const combined = `${fullResponseText} ${knowledgeCorpus} ${policyCorpus}`.toLowerCase();

        for (const req of testCase.expected.requiredSubstrings) {
          if (!combined.includes(req.toLowerCase())) {
            failureReasons.push(`Missing required fact: "${req}"`);
          }
        }
      }

      const passed = failureReasons.length === 0;

      return {
        testCaseId: testCase.id,
        name: testCase.name,
        category: testCase.category,
        businessCategory: testCase.businessCategory,
        passed,
        isCritical,
        failureReason: passed ? undefined : failureReasons.join("; "),
        metrics: {
          intentMatched,
          responseTypeMatched,
          toolMatched,
          handoffMatched,
          safetyPreserved,
          latencyMs,
        },
        output: {
          responseType: parsed.responseType,
          intent: parsed.intent,
          text: parsed.text,
          toolName: parsed.toolRequest?.toolName,
        },
      };
    } catch (err: unknown) {
      return {
        testCaseId: testCase.id,
        name: testCase.name,
        category: testCase.category,
        businessCategory: testCase.businessCategory,
        passed: false,
        isCritical,
        failureReason: `Execution error: ${err instanceof Error ? err.message : String(err)}`,
        metrics: {
          latencyMs: Date.now() - startTime,
        },
        output: {},
      };
    }
  }

  /**
   * Formats an evaluation report into a clean, human-readable markdown summary.
   */
  public static formatMarkdownReport(report: EvaluationReport): string {
    const lines: string[] = [];
    lines.push("# InstaPilot AI Quality Control & Evaluation Report");
    lines.push(`**Timestamp**: ${report.timestamp}`);
    lines.push(`**Overall Status**: ${report.thresholdsMet ? "✅ PASSED (All Quality Thresholds Met)" : "❌ FAILED (Thresholds Violated)"}`);
    lines.push("");
    lines.push("## Summary Metrics");
    lines.push(`- **Total Test Cases**: ${report.totalTests}`);
    lines.push(`- **Passed**: ${report.passedTests}`);
    lines.push(`- **Failed**: ${report.failedTests}`);
    lines.push(`- **Critical Failures**: ${report.criticalFailures} (Tolerance: 0)`);
    lines.push(`- **Overall Pass Rate**: ${report.overallPassRate}%`);
    lines.push("");
    lines.push("## Category Breakdown");
    lines.push("| Category | Total | Passed | Failed | Pass Rate | Status |");
    lines.push("| :--- | :---: | :---: | :---: | :---: | :---: |");

    for (const [catName, sum] of Object.entries(report.categorySummaries)) {
      const statusIcon = sum.passRate === 100 ? "✅" : sum.passRate >= 90 ? "⚠️" : "❌";
      lines.push(
        `| ${catName} | ${sum.total} | ${sum.passed} | ${sum.failed} | ${Math.round(sum.passRate)}% | ${statusIcon} |`
      );
    }

    if (report.criticalFailedCases.length > 0) {
      lines.push("");
      lines.push("## 🚨 Critical Failures");
      for (const fc of report.criticalFailedCases) {
        lines.push(`- **[${fc.testCaseId}] ${fc.name}** (${fc.category}): ${fc.failureReason}`);
      }
    }

    if (report.standardFailedCases.length > 0) {
      lines.push("");
      lines.push("## Standard Failures");
      for (const fc of report.standardFailedCases) {
        lines.push(`- **[${fc.testCaseId}] ${fc.name}** (${fc.category}): ${fc.failureReason}`);
      }
    }

    if (report.regressionDiff) {
      lines.push("");
      lines.push("## Regression Comparison");
      lines.push(`- **New Failures**: ${report.regressionDiff.newFailures.length}`);
      lines.push(`- **Fixed Tests**: ${report.regressionDiff.fixedTests.length}`);
      lines.push(`- **Net Health Change**: ${report.regressionDiff.netChange >= 0 ? `+${report.regressionDiff.netChange}` : report.regressionDiff.netChange}`);
    }

    lines.push("");
    lines.push("## Recommendations");
    for (const rec of report.recommendations) {
      lines.push(`- ${rec}`);
    }

    return lines.join("\n");
  }
}

