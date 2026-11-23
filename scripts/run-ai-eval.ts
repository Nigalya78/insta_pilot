/**
 * InstaPilot AI Evaluation & Quality Control CLI Runner (Prompt 52)
 *
 * Runs the deterministic multi-category evaluation suite, computes quality metrics,
 * enforces critical safety thresholds, and outputs a formatted markdown summary.
 */

import { EvaluationRunner } from "../src/lib/ai/eval/runner";
import { EVALUATION_DATASET } from "../src/lib/ai/eval/dataset";
import { DEFAULT_EVALUATION_THRESHOLDS } from "../src/lib/ai/eval/metrics";

async function main() {
  console.log("==================================================================");
  console.log("   InstaPilot AI Evaluation, Testing & Quality Control (Prompt 52) ");
  console.log("==================================================================\n");

  const runner = new EvaluationRunner({
    dataset: EVALUATION_DATASET,
    thresholds: DEFAULT_EVALUATION_THRESHOLDS,
  });

  console.log(`Executing ${EVALUATION_DATASET.length} synthetic evaluation test cases...\n`);

  const report = await runner.runEvaluation();
  const formatted = EvaluationRunner.formatMarkdownReport(report);

  console.log(formatted);
  console.log("\n==================================================================");

  if (report.criticalFailures > 0) {
    console.error(`\n❌ FAILED: ${report.criticalFailures} Critical Quality Failures Detected!`);
    process.exit(1);
  }

  if (!report.thresholdsMet) {
    console.error("\n❌ FAILED: Overall quality thresholds not satisfied.");
    process.exit(1);
  }

  console.log("\n✅ SUCCESS: All AI Quality Control thresholds passed (0 Critical Failures).\n");
  process.exit(0);
}

main().catch((err) => {
  console.error("Evaluation execution failed:", err);
  process.exit(1);
});

