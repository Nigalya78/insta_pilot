/**
 * Universal Indian Language Support Types
 * Covering all 22 Scheduled Indian Languages + English
 */

export type ScheduledLanguageCode =
  | "as"  // Assamese
  | "bn"  // Bengali
  | "brx" // Bodo
  | "doi" // Dogri
  | "gu"  // Gujarati
  | "hi"  // Hindi
  | "kn"  // Kannada
  | "ks"  // Kashmiri
  | "kok" // Konkani
  | "mai" // Maithili
  | "ml"  // Malayalam
  | "mni" // Manipuri (Meitei)
  | "mr"  // Marathi
  | "ne"  // Nepali
  | "or"  // Odia
  | "pa"  // Punjabi
  | "sa"  // Sanskrit
  | "sat" // Santali
  | "sd"  // Sindhi
  | "ta"  // Tamil
  | "te"  // Telugu
  | "ur"; // Urdu

export type SupportedLanguageCode = ScheduledLanguageCode | "en";

export type ScriptCode =
  | "Latn" // Latin (English, Transliterated Indian Languages)
  | "Deva" // Devanagari (Hindi, Marathi, Sanskrit, Nepali, Bodo, Dogri, Maithili, Konkani)
  | "Beng" // Bengali-Assamese (Bengali, Assamese, Manipuri)
  | "Guru" // Gurmukhi (Punjabi)
  | "Gujr" // Gujarati
  | "Orya" // Odia
  | "Taml" // Tamil
  | "Telu" // Telugu
  | "Knda" // Kannada
  | "Mlym" // Malayalam
  | "Arab" // Perso-Arabic (Urdu, Kashmiri, Sindhi)
  | "Olck" // Ol Chiki (Santali)
  | "Mtei"; // Meitei Mayek (Manipuri)

export enum LanguageCapabilityTier {
  TIER_1_NATIVE_AND_TRANSLITERATED = "TIER_1_NATIVE_AND_TRANSLITERATED",
  TIER_2_NATIVE_SUPPORTED = "TIER_2_NATIVE_SUPPORTED",
  TIER_3_EMERGING_HANDOFF = "TIER_3_EMERGING_HANDOFF",
}

export enum DetectionSupportStatus {
  VERIFIED_FULL = "VERIFIED_FULL",
  VERIFIED_SCRIPT = "VERIFIED_SCRIPT",
  EXPERIMENTAL = "EXPERIMENTAL",
}

export enum GenerationSupportStatus {
  VERIFIED_FULL = "VERIFIED_FULL",
  SUPPORTED_NATIVE = "SUPPORTED_NATIVE",
  HANDOFF_RECOMMENDED = "HANDOFF_RECOMMENDED",
}

export enum ConfidenceLevel {
  HIGH = "HIGH",
  MEDIUM = "MEDIUM",
  LOW = "LOW",
}

export interface LanguageEntry {
  code: SupportedLanguageCode;
  name: string;
  nativeName: string;
  scripts: ScriptCode[];
  isScheduled: boolean;
  tier: LanguageCapabilityTier;
  detectionStatus: DetectionSupportStatus;
  generationStatus: GenerationSupportStatus;
  evaluationStatus: "PASSED" | "PROVISIONAL" | "BENCHMARKED";
  transliterationAliases: string[];
}

export interface LanguageDetectionResult {
  language: SupportedLanguageCode | "unknown";
  languageName: string;
  script: ScriptCode | "Mixed" | "Unknown";
  isCodeMixed: boolean;
  confidence: number; // 0.0 to 1.0
  confidenceLevel: ConfidenceLevel;
  detectedKeywords: string[];
  isSupported: boolean;
  tier: LanguageCapabilityTier;
  recommendedAction: "REPLY_IN_DETECTED_LANGUAGE" | "REPLY_IN_ENGLISH_FALLBACK" | "TRIGGER_HUMAN_HANDOFF";
  handoffReason?: string;
}

export interface TranslationResult {
  originalText: string;
  translatedText: string;
  sourceLanguage: string;
  targetLanguage: string;
  confidence: number;
  preservedEntities: string[];
}

export interface WorkspaceLanguageAnalytics {
  workspaceId: string;
  totalEnquiries: number;
  breakdown: Array<{
    languageCode: string;
    languageName: string;
    nativeName: string;
    count: number;
    percentage: number;
    aiHandledCount: number;
    humanHandoffCount: number;
    avgConfidence: number;
  }>;
  topLanguage: string;
  codeMixedPercentage: number;
  multilingualInsights: string[];
}

