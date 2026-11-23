/**
 * Language Confidence & Safety Evaluation Engine
 * Tracks Language Uncertainty and Business Answer Uncertainty separately.
 */

import { ConfidenceLevel, LanguageDetectionResult } from "./language-types";
import { getLanguageEntry } from "./language-registry";

export interface LanguageEvaluationResult {
  isSafeForAutonomousReply: boolean;
  uncertaintyType?: "LANGUAGE_UNCERTAINTY" | "BUSINESS_ANSWER_UNCERTAINTY" | "UNSUPPORTED_LANGUAGE" | "NONE";
  explanation: string;
  suggestedScript: string;
  requiresHumanHandoff: boolean;
  handoffReason?: string;
}

/**
 * Evaluates whether a detected language result is safe for automated AI response generation.
 */
export function evaluateLanguageSafety(
  detection: LanguageDetectionResult
): LanguageEvaluationResult {
  const entry = getLanguageEntry(detection.language);

  // 1. Check for complete lack of language entry
  if (!entry) {
    return {
      isSafeForAutonomousReply: false,
      uncertaintyType: "UNSUPPORTED_LANGUAGE",
      explanation: `Language '${detection.language}' is not recognized in the registry.`,
      suggestedScript: "Latn",
      requiresHumanHandoff: true,
      handoffReason: `Unsupported customer language detected (${detection.language}). Transferred to human agent.`,
    };
  }

  // 2. Check for low language confidence (Language Uncertainty)
  if (detection.confidenceLevel === ConfidenceLevel.LOW || detection.confidence < 0.6) {
    return {
      isSafeForAutonomousReply: false,
      uncertaintyType: "LANGUAGE_UNCERTAINTY",
      explanation: `Low language detection confidence (${(detection.confidence * 100).toFixed(0)}%). Ambiguous dialect or grammar.`,
      suggestedScript: detection.script === "Latn" ? "Latn" : entry.scripts[0] || "Latn",
      requiresHumanHandoff: true,
      handoffReason: `Low language detection confidence on customer message. Handing off to human agent to prevent misunderstanding.`,
    };
  }

  // 3. Tier 3 Emerging languages (safe handoff recommended)
  if (detection.tier === "TIER_3_EMERGING_HANDOFF") {
    return {
      isSafeForAutonomousReply: false,
      uncertaintyType: "UNSUPPORTED_LANGUAGE",
      explanation: `Language '${entry.name}' is an emerging Scheduled language with provisional generation benchmark.`,
      suggestedScript: entry.scripts[0] || "Latn",
      requiresHumanHandoff: true,
      handoffReason: `Customer enquiry in ${entry.name}. Handoff to human agent recommended.`,
    };
  }

  // 4. Safe for Autonomous Multilingual Reply
  const suggestedScript =
    detection.isCodeMixed && detection.script === "Latn"
      ? "Latn" // Natural transliterated style (e.g. Tanglish / Hinglish)
      : entry.scripts[0] || "Latn"; // Native script (e.g. தமிழ் or हिन्दी)

  return {
    isSafeForAutonomousReply: true,
    uncertaintyType: "NONE",
    explanation: `Verified high confidence in ${entry.name} (${detection.script}). Safe for multilingual AI reply.`,
    suggestedScript,
    requiresHumanHandoff: false,
  };
}
