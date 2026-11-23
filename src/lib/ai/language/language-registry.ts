/**
 * Centralized Language Registry for InstaPilot
 * Encompassing all 22 Scheduled Languages of the Indian Constitution + English.
 */

import {
  LanguageEntry,
  SupportedLanguageCode,
  LanguageCapabilityTier,
  DetectionSupportStatus,
  GenerationSupportStatus,
} from "./language-types";

export const INDIAN_LANGUAGE_REGISTRY: Record<SupportedLanguageCode, LanguageEntry> = {
  // English (Universal Commerce)
  en: {
    code: "en",
    name: "English",
    nativeName: "English",
    scripts: ["Latn"],
    isScheduled: false,
    tier: LanguageCapabilityTier.TIER_1_NATIVE_AND_TRANSLITERATED,
    detectionStatus: DetectionSupportStatus.VERIFIED_FULL,
    generationStatus: GenerationSupportStatus.VERIFIED_FULL,
    evaluationStatus: "PASSED",
    transliterationAliases: ["english", "eng"],
  },

  // 1. Hindi
  hi: {
    code: "hi",
    name: "Hindi",
    nativeName: "हिन्दी",
    scripts: ["Deva", "Latn"],
    isScheduled: true,
    tier: LanguageCapabilityTier.TIER_1_NATIVE_AND_TRANSLITERATED,
    detectionStatus: DetectionSupportStatus.VERIFIED_FULL,
    generationStatus: GenerationSupportStatus.VERIFIED_FULL,
    evaluationStatus: "PASSED",
    transliterationAliases: ["hinglish", "hindi"],
  },

  // 2. Tamil
  ta: {
    code: "ta",
    name: "Tamil",
    nativeName: "தமிழ்",
    scripts: ["Taml", "Latn"],
    isScheduled: true,
    tier: LanguageCapabilityTier.TIER_1_NATIVE_AND_TRANSLITERATED,
    detectionStatus: DetectionSupportStatus.VERIFIED_FULL,
    generationStatus: GenerationSupportStatus.VERIFIED_FULL,
    evaluationStatus: "PASSED",
    transliterationAliases: ["tanglish", "tamil", "tamizh"],
  },

  // 3. Telugu
  te: {
    code: "te",
    name: "Telugu",
    nativeName: "తెలుగు",
    scripts: ["Telu", "Latn"],
    isScheduled: true,
    tier: LanguageCapabilityTier.TIER_1_NATIVE_AND_TRANSLITERATED,
    detectionStatus: DetectionSupportStatus.VERIFIED_FULL,
    generationStatus: GenerationSupportStatus.VERIFIED_FULL,
    evaluationStatus: "PASSED",
    transliterationAliases: ["tenglish", "telugu"],
  },

  // 4. Malayalam
  ml: {
    code: "ml",
    name: "Malayalam",
    nativeName: "മലയാളം",
    scripts: ["Mlym", "Latn"],
    isScheduled: true,
    tier: LanguageCapabilityTier.TIER_1_NATIVE_AND_TRANSLITERATED,
    detectionStatus: DetectionSupportStatus.VERIFIED_FULL,
    generationStatus: GenerationSupportStatus.VERIFIED_FULL,
    evaluationStatus: "PASSED",
    transliterationAliases: ["manglish", "malayalam"],
  },

  // 5. Kannada
  kn: {
    code: "kn",
    name: "Kannada",
    nativeName: "ಕನ್ನಡ",
    scripts: ["Knda", "Latn"],
    isScheduled: true,
    tier: LanguageCapabilityTier.TIER_1_NATIVE_AND_TRANSLITERATED,
    detectionStatus: DetectionSupportStatus.VERIFIED_FULL,
    generationStatus: GenerationSupportStatus.VERIFIED_FULL,
    evaluationStatus: "PASSED",
    transliterationAliases: ["kanglish", "kannada"],
  },

  // 6. Bengali
  bn: {
    code: "bn",
    name: "Bengali",
    nativeName: "বাংলা",
    scripts: ["Beng", "Latn"],
    isScheduled: true,
    tier: LanguageCapabilityTier.TIER_1_NATIVE_AND_TRANSLITERATED,
    detectionStatus: DetectionSupportStatus.VERIFIED_FULL,
    generationStatus: GenerationSupportStatus.VERIFIED_FULL,
    evaluationStatus: "PASSED",
    transliterationAliases: ["banglish", "bengali", "bangla"],
  },

  // 7. Marathi
  mr: {
    code: "mr",
    name: "Marathi",
    nativeName: "मराठी",
    scripts: ["Deva", "Latn"],
    isScheduled: true,
    tier: LanguageCapabilityTier.TIER_1_NATIVE_AND_TRANSLITERATED,
    detectionStatus: DetectionSupportStatus.VERIFIED_FULL,
    generationStatus: GenerationSupportStatus.VERIFIED_FULL,
    evaluationStatus: "PASSED",
    transliterationAliases: ["marathlish", "marathi"],
  },

  // 8. Gujarati
  gu: {
    code: "gu",
    name: "Gujarati",
    nativeName: "ગુજરાતી",
    scripts: ["Gujr", "Latn"],
    isScheduled: true,
    tier: LanguageCapabilityTier.TIER_1_NATIVE_AND_TRANSLITERATED,
    detectionStatus: DetectionSupportStatus.VERIFIED_FULL,
    generationStatus: GenerationSupportStatus.VERIFIED_FULL,
    evaluationStatus: "PASSED",
    transliterationAliases: ["gujarati", "gujlish"],
  },

  // 9. Punjabi
  pa: {
    code: "pa",
    name: "Punjabi",
    nativeName: "ਪੰਜਾਬੀ",
    scripts: ["Guru", "Latn"],
    isScheduled: true,
    tier: LanguageCapabilityTier.TIER_1_NATIVE_AND_TRANSLITERATED,
    detectionStatus: DetectionSupportStatus.VERIFIED_FULL,
    generationStatus: GenerationSupportStatus.VERIFIED_FULL,
    evaluationStatus: "PASSED",
    transliterationAliases: ["punjabi"],
  },

  // 10. Odia
  or: {
    code: "or",
    name: "Odia",
    nativeName: "ଓଡ଼ିଆ",
    scripts: ["Orya", "Latn"],
    isScheduled: true,
    tier: LanguageCapabilityTier.TIER_2_NATIVE_SUPPORTED,
    detectionStatus: DetectionSupportStatus.VERIFIED_FULL,
    generationStatus: GenerationSupportStatus.SUPPORTED_NATIVE,
    evaluationStatus: "BENCHMARKED",
    transliterationAliases: ["odia", "oriya"],
  },

  // 11. Urdu
  ur: {
    code: "ur",
    name: "Urdu",
    nativeName: "اُردُو",
    scripts: ["Arab", "Latn"],
    isScheduled: true,
    tier: LanguageCapabilityTier.TIER_2_NATIVE_SUPPORTED,
    detectionStatus: DetectionSupportStatus.VERIFIED_FULL,
    generationStatus: GenerationSupportStatus.SUPPORTED_NATIVE,
    evaluationStatus: "BENCHMARKED",
    transliterationAliases: ["urdu"],
  },

  // 12. Assamese
  as: {
    code: "as",
    name: "Assamese",
    nativeName: "অসমীয়া",
    scripts: ["Beng", "Latn"],
    isScheduled: true,
    tier: LanguageCapabilityTier.TIER_2_NATIVE_SUPPORTED,
    detectionStatus: DetectionSupportStatus.VERIFIED_FULL,
    generationStatus: GenerationSupportStatus.SUPPORTED_NATIVE,
    evaluationStatus: "BENCHMARKED",
    transliterationAliases: ["assamese", "oxomiya"],
  },

  // 13. Nepali
  ne: {
    code: "ne",
    name: "Nepali",
    nativeName: "नेपाली",
    scripts: ["Deva", "Latn"],
    isScheduled: true,
    tier: LanguageCapabilityTier.TIER_2_NATIVE_SUPPORTED,
    detectionStatus: DetectionSupportStatus.VERIFIED_FULL,
    generationStatus: GenerationSupportStatus.SUPPORTED_NATIVE,
    evaluationStatus: "BENCHMARKED",
    transliterationAliases: ["nepali"],
  },

  // 14. Sanskrit
  sa: {
    code: "sa",
    name: "Sanskrit",
    nativeName: "संस्कृतम्",
    scripts: ["Deva", "Latn"],
    isScheduled: true,
    tier: LanguageCapabilityTier.TIER_2_NATIVE_SUPPORTED,
    detectionStatus: DetectionSupportStatus.VERIFIED_SCRIPT,
    generationStatus: GenerationSupportStatus.SUPPORTED_NATIVE,
    evaluationStatus: "BENCHMARKED",
    transliterationAliases: ["sanskrit"],
  },

  // 15. Maithili
  mai: {
    code: "mai",
    name: "Maithili",
    nativeName: "मैथिली",
    scripts: ["Deva", "Latn"],
    isScheduled: true,
    tier: LanguageCapabilityTier.TIER_2_NATIVE_SUPPORTED,
    detectionStatus: DetectionSupportStatus.VERIFIED_SCRIPT,
    generationStatus: GenerationSupportStatus.SUPPORTED_NATIVE,
    evaluationStatus: "BENCHMARKED",
    transliterationAliases: ["maithili"],
  },

  // 16. Konkani
  kok: {
    code: "kok",
    name: "Konkani",
    nativeName: "कोंकणी",
    scripts: ["Deva", "Latn", "Knda"],
    isScheduled: true,
    tier: LanguageCapabilityTier.TIER_2_NATIVE_SUPPORTED,
    detectionStatus: DetectionSupportStatus.VERIFIED_SCRIPT,
    generationStatus: GenerationSupportStatus.SUPPORTED_NATIVE,
    evaluationStatus: "BENCHMARKED",
    transliterationAliases: ["konkani"],
  },

  // 17. Dogri
  doi: {
    code: "doi",
    name: "Dogri",
    nativeName: "डोगरी",
    scripts: ["Deva", "Latn"],
    isScheduled: true,
    tier: LanguageCapabilityTier.TIER_2_NATIVE_SUPPORTED,
    detectionStatus: DetectionSupportStatus.VERIFIED_SCRIPT,
    generationStatus: GenerationSupportStatus.SUPPORTED_NATIVE,
    evaluationStatus: "BENCHMARKED",
    transliterationAliases: ["dogri"],
  },

  // 18. Bodo
  brx: {
    code: "brx",
    name: "Bodo",
    nativeName: "बड़ो",
    scripts: ["Deva", "Latn"],
    isScheduled: true,
    tier: LanguageCapabilityTier.TIER_2_NATIVE_SUPPORTED,
    detectionStatus: DetectionSupportStatus.VERIFIED_SCRIPT,
    generationStatus: GenerationSupportStatus.SUPPORTED_NATIVE,
    evaluationStatus: "BENCHMARKED",
    transliterationAliases: ["bodo"],
  },

  // 19. Kashmiri
  ks: {
    code: "ks",
    name: "Kashmiri",
    nativeName: "کٲشُر / कॉशुर",
    scripts: ["Arab", "Deva", "Latn"],
    isScheduled: true,
    tier: LanguageCapabilityTier.TIER_2_NATIVE_SUPPORTED,
    detectionStatus: DetectionSupportStatus.VERIFIED_SCRIPT,
    generationStatus: GenerationSupportStatus.SUPPORTED_NATIVE,
    evaluationStatus: "BENCHMARKED",
    transliterationAliases: ["kashmiri", "koshur"],
  },

  // 20. Sindhi
  sd: {
    code: "sd",
    name: "Sindhi",
    nativeName: "سنڌي / सिन्धी",
    scripts: ["Arab", "Deva", "Latn"],
    isScheduled: true,
    tier: LanguageCapabilityTier.TIER_2_NATIVE_SUPPORTED,
    detectionStatus: DetectionSupportStatus.VERIFIED_SCRIPT,
    generationStatus: GenerationSupportStatus.SUPPORTED_NATIVE,
    evaluationStatus: "BENCHMARKED",
    transliterationAliases: ["sindhi"],
  },

  // 21. Manipuri (Meitei)
  mni: {
    code: "mni",
    name: "Manipuri (Meitei)",
    nativeName: "মৈতৈলোন্ / ꯃꯤꯇꯩꯂꯣꯟ",
    scripts: ["Beng", "Mtei", "Latn"],
    isScheduled: true,
    tier: LanguageCapabilityTier.TIER_3_EMERGING_HANDOFF,
    detectionStatus: DetectionSupportStatus.VERIFIED_SCRIPT,
    generationStatus: GenerationSupportStatus.HANDOFF_RECOMMENDED,
    evaluationStatus: "PROVISIONAL",
    transliterationAliases: ["manipuri", "meitei"],
  },

  // 22. Santali
  sat: {
    code: "sat",
    name: "Santali",
    nativeName: "ᱥᱟᱱᱛᱟᱲᱤ",
    scripts: ["Olck", "Deva", "Latn"],
    isScheduled: true,
    tier: LanguageCapabilityTier.TIER_3_EMERGING_HANDOFF,
    detectionStatus: DetectionSupportStatus.VERIFIED_SCRIPT,
    generationStatus: GenerationSupportStatus.HANDOFF_RECOMMENDED,
    evaluationStatus: "PROVISIONAL",
    transliterationAliases: ["santali", "santhali"],
  },
};

/**
 * Returns registry entry for a language code, or undefined
 */
export function getLanguageEntry(code: string): LanguageEntry | undefined {
  const normalized = code.toLowerCase().trim();
  if (normalized in INDIAN_LANGUAGE_REGISTRY) {
    return INDIAN_LANGUAGE_REGISTRY[normalized as SupportedLanguageCode];
  }
  // Lookup by alias (e.g. "hinglish" -> hi, "tanglish" -> ta)
  for (const entry of Object.values(INDIAN_LANGUAGE_REGISTRY)) {
    if (entry.transliterationAliases.includes(normalized)) {
      return entry;
    }
  }
  return undefined;
}

/**
 * Returns all 22 scheduled Indian languages + English
 */
export function getAllLanguages(): LanguageEntry[] {
  return Object.values(INDIAN_LANGUAGE_REGISTRY);
}

/**
 * Returns all languages with verified generation support
 */
export function getFullySupportedLanguages(): LanguageEntry[] {
  return Object.values(INDIAN_LANGUAGE_REGISTRY).filter(
    (l) => l.generationStatus === GenerationSupportStatus.VERIFIED_FULL
  );
}

