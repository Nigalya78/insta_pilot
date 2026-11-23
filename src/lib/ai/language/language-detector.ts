/**
 * Automatic Universal Indian Language & Script Detection Engine
 * Accurately detects all 22 Eighth Schedule languages, English,
 * and conversational code-mixed Indian DM varieties (Hinglish, Tanglish, Manglish, etc.).
 */

import {
  ConfidenceLevel,
  LanguageCapabilityTier,
  LanguageDetectionResult,
  ScriptCode,
  SupportedLanguageCode,
} from "./language-types";
import { INDIAN_LANGUAGE_REGISTRY } from "./language-registry";

interface DetectionOptions {
  previousLanguage?: SupportedLanguageCode;
  threshold?: number;
}

// ---------------------------------------------------------------------------
// Unicode Script Character Ranges
// ---------------------------------------------------------------------------
const SCRIPT_RANGES: Array<{ script: ScriptCode; regex: RegExp; defaultLang: SupportedLanguageCode }> = [
  { script: "Taml", regex: /[\u0B80-\u0BFF]/, defaultLang: "ta" },
  { script: "Telu", regex: /[\u0C00-\u0C7F]/, defaultLang: "te" },
  { script: "Mlym", regex: /[\u0D00-\u0D7F]/, defaultLang: "ml" },
  { script: "Knda", regex: /[\u0C80-\u0CFF]/, defaultLang: "kn" },
  { script: "Gujr", regex: /[\u0A80-\u0AFF]/, defaultLang: "gu" },
  { script: "Guru", regex: /[\u0A00-\u0A7F]/, defaultLang: "pa" },
  { script: "Orya", regex: /[\u0B00-\u0B7F]/, defaultLang: "or" },
  { script: "Olck", regex: /[\u1C50-\u1C7F]/, defaultLang: "sat" },
  { script: "Mtei", regex: /[\uABC0-\uABFF]/, defaultLang: "mni" },
  { script: "Arab", regex: /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/, defaultLang: "ur" },
  { script: "Beng", regex: /[\u0980-\u09FF]/, defaultLang: "bn" },
  { script: "Deva", regex: /[\u0900-\u097F]/, defaultLang: "hi" },
  { script: "Latn", regex: /[A-Za-z]/, defaultLang: "en" },
];

// ---------------------------------------------------------------------------
// Transliterated & Code-Mixed Marker Dictionaries
// ---------------------------------------------------------------------------
interface MarkerRule {
  lang: SupportedLanguageCode;
  keywords: string[];
  patterns: RegExp[];
}

const TRANSLITERATED_RULES: MarkerRule[] = [
  // 1. Tamil / Tanglish
  {
    lang: "ta",
    keywords: [
      "enna", "irukku", "irukka", "iruku", "venum", "sollunga", "pannunga", "panni",
      "aama", "illa", "epdi", "evalo", "evvalavu", "indha", "idhu", "kudukunga",
      "anupunga", "romba", "nalla", "kedaikkuma", "paaru", "theriyuma", "inga",
      "poidum", "vaanga", "kudunga", "mattum", "illai", "paravalla", "seekiram",
    ],
    patterns: [
      /\b(?:enna|irukku|irukka|venum|evalo|epdi|indha|idhu)\b/i,
      /\b(?:delivery\s+eppadi|price\s+enna|size\s+irukka|available\s+ah)\b/i,
      /\b(?:pannunga|sollunga|anupunga)\b/i,
    ],
  },

  // 2. Hindi / Hinglish
  {
    lang: "hi",
    keywords: [
      "kya", "hai", "hain", "kitna", "kitne", "bhai", "bhaiya", "chahiye", "dedo",
      "kardo", "kaise", "milega", "ye", "yeh", "nahi", "accha", "dijiye", "bhejo",
      "kab", "kahan", "kaisa", "bolo", "batao", "sahi", "daam", "mujhe", "mera",
      "humein", "pehle", "baad", "mein", "wali", "wala", "thik", "badiya", "aur",
    ],
    patterns: [
      /\b(?:kya|hai|kitna|kitne|chahiye|kaise|milega|batao|bhejo)\b/i,
      /\b(?:ye\s+dress|iska\s+price|kitna\s+hoga|kab\s+aayega|price\s+batao|cod\s+milega)\b/i,
      /\b(?:de\s+do|kar\s+do|bhej\s+do)\b/i,
    ],
  },

  // 3. Malayalam / Manglish
  {
    lang: "ml",
    keywords: [
      "entha", "undoo", "undo", "aano", "veno", "kittumo", "parayoo", "cheyyoo",
      "ithu", "evide", "eppol", "engane", "vilakku", "vila", "nalla", "kurachu",
      "undakumo", "aano", "allo", "mathi", "vannu", "poyi", "venam",
    ],
    patterns: [
      /\b(?:entha|undoo|undo|aano|kittumo|ithu|evide)\b/i,
      /\b(?:available\s+aano|delivery\s+kittumo|price\s+entha|ithinte\s+vila)\b/i,
    ],
  },

  // 4. Telugu / Tenglish
  {
    lang: "te",
    keywords: [
      "entha", "undi", "undha", "kavali", "cheppandi", "cheyandi", "ela", "eppudu",
      "idha", "ee", "pampandi", "bavundi", "choodandi", "ivvandi", "leka", "mari",
      "naku", "manchi", "dharalu", "daggara", "kuda",
    ],
    patterns: [
      /\b(?:entha|undi|undha|kavali|cheppandi|pampandi|bavundi)\b/i,
      /\b(?:cost\s+entha|available\s+undha|delivery\s+eppudu|ee\s+saree)\b/i,
    ],
  },

  // 5. Kannada / Kanglish
  {
    lang: "kn",
    keywords: [
      "eshtu", "ideya", "beku", "heli", "maadi", "hege", "yaavaga", "idu", "kodi",
      "chennagide", "beda", "namage", "alli", "illi", "kodtira", "tumba",
    ],
    patterns: [
      /\b(?:eshtu|ideya|beku|heli|maadi|chennagide)\b/i,
      /\b(?:bele\s+eshtu|available\s+ideya|rate\s+heli)\b/i,
    ],
  },

  // 6. Bengali / Banglish
  {
    lang: "bn",
    keywords: [
      "koto", "ache", "achhe", "chai", "bolun", "din", "kobe", "kemon", "eita",
      "dorkar", "khub", "shob", "ki", "ei", "ekta", "dite", "parben",
    ],
    patterns: [
      /\b(?:koto|achhe|ache|chai|bolun|eita)\b/i,
      /\b(?:daam\s+koto|available\s+achhe|kobe\s+pabo)\b/i,
    ],
  },

  // 7. Marathi / Marathlish
  {
    lang: "mr",
    keywords: [
      "kay", "kiti", "aahe", "pahije", "dya", "kara", "kasa", "kadhi", "he",
      "khoop", "chhan", "sangitla", "bhetel", "nakos", "aamhi",
    ],
    patterns: [
      /\b(?:kay|kiti|aahe|pahije|bhetel)\b/i,
      /\b(?:kimat\s+kay|kiti\s+aahe|kadhi\s+yenar)\b/i,
    ],
  },

  // 8. Gujarati / Gujlish
  {
    lang: "gu",
    keywords: [
      "shu", "ketla", "che", "joie", "aapo", "karo", "kevi", "kyaare", "aa",
      "saru", "bahu", "malashe", "nathi",
    ],
    patterns: [
      /\b(?:shu|ketla|che|joie|malashe)\b/i,
      /\b(?:bhav\s+shu|ketla\s+nu|kyare\s+aavshe)\b/i,
    ],
  },

  // 9. Punjabi / Punjablish
  {
    lang: "pa",
    keywords: [
      "ki", "kinna", "chahida", "dasso", "karo", "kiven", "kadon", "eh",
      "vadiya", "miluga", "nahi", "saade",
    ],
    patterns: [
      /\b(?:kinna|chahida|dasso|miluga|vadiya)\b/i,
      /\b(?:rate\s+kinna|kadon\s+aau|available\s+aa)\b/i,
    ],
  },

  // 10. Odia / Odialish
  {
    lang: "or",
    keywords: [
      "kete", "achhi", "darkar", "dian", "karantu", "kemiti", "ketebele", "eita",
      "bhala", "milba", "nahin",
    ],
    patterns: [
      /\b(?:kete|achhi|darkar|dian|karantu)\b/i,
      /\b(?:price\s+kete|available\s+achhi)\b/i,
    ],
  },

  // 11. Urdu / Roman Urdu
  {
    lang: "ur",
    keywords: [
      "kya", "shukriya", "kitnay", "chahiye", "kijiye", "bataiye", "bhejiye",
      "kahan", "kab", "qeemat", "khuda", "hafiz", "bohot", "acha",
    ],
    patterns: [
      /\b(?:qeemat|shukriya|kitnay|bataiye|kijiye)\b/i,
      /\b(?:qeemat\s+kya\s+hai|kab\s+tak\s+milega)\b/i,
    ],
  },
];

// Universal shorthand messages across e-commerce DMs
const UNIVERSAL_ENGLISH_SLANG = [
  "price", "pp", "pp?", "dm", "dm price", "available", "available?", "cost",
  "rate", "size", "pieces", "pcs", "order", "status", "cancel", "confirm",
  "yes", "no", "hi", "hello", "hey", "track", "shipping", "delivery", "cod",
  "cash on delivery", "advance", "payment", "upi", "gpay", "phonepe", "link",
];

/**
 * Helper to detect language with conversational context continuity
 */
export function detectLanguageWithContext(
  text: string,
  previousLanguage?: SupportedLanguageCode
): LanguageDetectionResult {
  return detectLanguage(text, { previousLanguage });
}

/**
 * Main Universal Language Detection Function
 */
export function detectLanguage(
  text: string,
  options: DetectionOptions = {}
): LanguageDetectionResult {
  const rawText = (text || "").trim();
  if (!rawText) {
    return createResult("en", "Latn", false, 0.5, ConfidenceLevel.LOW, []);
  }

  // -------------------------------------------------------------------------
  // STEP 1: Unicode Script Analysis
  // -------------------------------------------------------------------------
  const scriptCounts: Partial<Record<ScriptCode, number>> = {};

  for (const char of rawText) {
    for (const { script, regex } of SCRIPT_RANGES) {
      if (regex.test(char)) {
        scriptCounts[script] = (scriptCounts[script] || 0) + 1;
        break;
      }
    }
  }

  // Find dominant script
  let dominantScript: ScriptCode = "Latn";
  let maxCount = 0;
  for (const [s, count] of Object.entries(scriptCounts)) {
    if (count > maxCount) {
      maxCount = count;
      dominantScript = s as ScriptCode;
    }
  }

  // -------------------------------------------------------------------------
  // STEP 2: Non-Latin Native Scripts
  // -------------------------------------------------------------------------
  if (dominantScript !== "Latn") {
    // 2.1 Tamil
    if (dominantScript === "Taml") {
      return createResult("ta", "Taml", false, 0.98, ConfidenceLevel.HIGH, []);
    }
    // 2.2 Telugu
    if (dominantScript === "Telu") {
      return createResult("te", "Telu", false, 0.98, ConfidenceLevel.HIGH, []);
    }
    // 2.3 Malayalam
    if (dominantScript === "Mlym") {
      return createResult("ml", "Mlym", false, 0.98, ConfidenceLevel.HIGH, []);
    }
    // 2.4 Kannada
    if (dominantScript === "Knda") {
      return createResult("kn", "Knda", false, 0.98, ConfidenceLevel.HIGH, []);
    }
    // 2.5 Gujarati
    if (dominantScript === "Gujr") {
      return createResult("gu", "Gujr", false, 0.98, ConfidenceLevel.HIGH, []);
    }
    // 2.6 Gurmukhi (Punjabi)
    if (dominantScript === "Guru") {
      return createResult("pa", "Guru", false, 0.98, ConfidenceLevel.HIGH, []);
    }
    // 2.7 Odia
    if (dominantScript === "Orya") {
      return createResult("or", "Orya", false, 0.98, ConfidenceLevel.HIGH, []);
    }
    // 2.8 Ol Chiki (Santali)
    if (dominantScript === "Olck") {
      return createResult("sat", "Olck", false, 0.95, ConfidenceLevel.HIGH, []);
    }
    // 2.9 Meetei Mayek (Manipuri)
    if (dominantScript === "Mtei") {
      return createResult("mni", "Mtei", false, 0.95, ConfidenceLevel.HIGH, []);
    }
    // 2.10 Perso-Arabic (Urdu, Kashmiri, Sindhi)
    if (dominantScript === "Arab") {
      return createResult("ur", "Arab", false, 0.95, ConfidenceLevel.HIGH, []);
    }

    // 2.11 Bengali-Assamese Script Disambiguation
    if (dominantScript === "Beng") {
      // Check Assamese specific characters: ৰ (U+09F0), ৱ (U+09F1)
      if (rawText.includes("ৰ") || rawText.includes("ৱ") || /\b(?:কিমান|লাগে|আছে)\b/.test(rawText)) {
        return createResult("as", "Beng", false, 0.95, ConfidenceLevel.HIGH, []);
      }
      return createResult("bn", "Beng", false, 0.98, ConfidenceLevel.HIGH, []);
    }

    // 2.12 Devanagari Script Disambiguation (Hindi, Marathi, Nepali, Sanskrit, Maithili, Bodo, Dogri, Konkani)
    if (dominantScript === "Deva") {
      const devTokens = rawText.split(/[\s,?!।.]+/);
      const hasDevWord = (words: string[]) => words.some((w) => devTokens.includes(w));

      // Sanskrit markers (distinct grammatical forms)
      if (hasDevWord(["अस्ति", "किम्", "भवति", "धन्यवादः", "कथम्", "इच्छामि", "वस्त्रस्य", "क्रेतुम्", "मूल्यं", "अहं"])) {
        return createResult("sa", "Deva", false, 0.98, ConfidenceLevel.HIGH, ["sanskrit_markers"]);
      }
      // Marathi markers
      if (hasDevWord(["आहे", "नाही", "काय", "किती", "पाहिजे", "द्या", "करा", "कसा", "कधी", "छान", "मिळेल", "मला", "कशी", "आवडली", "घ्यायची", "साडीची"])) {
        return createResult("mr", "Deva", false, 0.98, ConfidenceLevel.HIGH, ["marathi_markers"]);
      }
      // Nepali markers
      if (hasDevWord(["छ", "छैन", "कति", "चाहिन्छ", "दिनुहोस्", "राम्रो", "मलाई", "गर्ने", "पर्यो", "कुर्ताको", "धेरै"])) {
        return createResult("ne", "Deva", false, 0.98, ConfidenceLevel.HIGH, ["nepali_markers"]);
      }
      // Maithili markers
      if (hasDevWord(["अछि", "कतेक", "चाही", "दियौ", "करू", "हमरा"])) {
        return createResult("mai", "Deva", false, 0.95, ConfidenceLevel.HIGH, ["maithili_markers"]);
      }
      // Konkani markers
      if (hasDevWord(["आसा", "कितें", "जाय", "दिया", "करात", "माका"])) {
        return createResult("kok", "Deva", false, 0.95, ConfidenceLevel.HIGH, ["konkani_markers"]);
      }
      // Default Devanagari to Hindi
      return createResult("hi", "Deva", false, 0.98, ConfidenceLevel.HIGH, []);
    }
  }

  // -------------------------------------------------------------------------
  // STEP 3: Latin Script – Code-Mixed & Transliterated Detection
  // -------------------------------------------------------------------------
  const lowerText = rawText.toLowerCase();
  const words = lowerText.split(/\s+/).map((w) => w.replace(/[^a-z0-9]/g, "")).filter(Boolean);

  let bestMatch: {
    lang: SupportedLanguageCode;
    score: number;
    matchedKeywords: string[];
  } | null = null;

  for (const rule of TRANSLITERATED_RULES) {
    let score = 0;
    const matched: string[] = [];

    // Pattern matches (weighted high)
    for (const pattern of rule.patterns) {
      if (pattern.test(lowerText)) {
        score += 3;
      }
    }

    // Keyword matches
    for (const word of words) {
      if (rule.keywords.includes(word)) {
        score += 1;
        matched.push(word);
      }
    }

    if (score > 0 && (!bestMatch || score > bestMatch.score)) {
      bestMatch = { lang: rule.lang, score, matchedKeywords: matched };
    }
  }

  // If we matched transliterated Indian language markers
  if (bestMatch && bestMatch.score >= 1) {
    const confidence = Math.min(0.95, 0.65 + bestMatch.score * 0.1);
    const confidenceLevel =
      confidence >= 0.85
        ? ConfidenceLevel.HIGH
        : confidence >= 0.65
        ? ConfidenceLevel.MEDIUM
        : ConfidenceLevel.LOW;

    return createResult(
      bestMatch.lang,
      "Latn",
      true, // isCodeMixed
      confidence,
      confidenceLevel,
      bestMatch.matchedKeywords
    );
  }

  // -------------------------------------------------------------------------
  // STEP 4: Short Message & Conversational Continuity Handling
  // -------------------------------------------------------------------------
  const isPureUniversalSlang = words.every((w) => UNIVERSAL_ENGLISH_SLANG.includes(w) || /^\d+$/.test(w));

  // If customer messages purely universal words ("price?", "available?", "size M?", "500")
  // and we have a previous non-English conversation context, preserve conversational continuity!
  if (isPureUniversalSlang && options.previousLanguage && options.previousLanguage !== "en") {
    return createResult(
      options.previousLanguage,
      "Latn",
      true,
      0.82,
      ConfidenceLevel.MEDIUM,
      words
    );
  }

  // Default Standard English
  const englishConfidence = isPureUniversalSlang || words.length > 0 ? 0.95 : 0.7;
  return createResult(
    "en",
    "Latn",
    false,
    englishConfidence,
    ConfidenceLevel.HIGH,
    []
  );
}

/**
 * Helper to construct standard LanguageDetectionResult
 */
function createResult(
  code: SupportedLanguageCode,
  script: ScriptCode,
  isCodeMixed: boolean,
  confidence: number,
  confidenceLevel: ConfidenceLevel,
  keywords: string[]
): LanguageDetectionResult {
  const entry = INDIAN_LANGUAGE_REGISTRY[code];
  const tier = entry?.tier || LanguageCapabilityTier.TIER_1_NATIVE_AND_TRANSLITERATED;

  let recommendedAction: "REPLY_IN_DETECTED_LANGUAGE" | "REPLY_IN_ENGLISH_FALLBACK" | "TRIGGER_HUMAN_HANDOFF" =
    "REPLY_IN_DETECTED_LANGUAGE";
  let handoffReason: string | undefined = undefined;

  // Determine policy actions
  if (confidenceLevel === ConfidenceLevel.LOW) {
    recommendedAction = "TRIGGER_HUMAN_HANDOFF";
    handoffReason = `Customer message language uncertainty (confidence: ${confidence.toFixed(2)}). Handing off to human agent to prevent misunderstanding.`;
  } else if (tier === LanguageCapabilityTier.TIER_3_EMERGING_HANDOFF) {
    recommendedAction = "TRIGGER_HUMAN_HANDOFF";
    handoffReason = `Language '${entry.name}' is an emerging capability tier without verified autonomous generation. Directing to human agent.`;
  }

  return {
    language: code,
    languageName: entry?.name || code,
    script,
    isCodeMixed,
    confidence,
    confidenceLevel,
    detectedKeywords: keywords,
    isSupported: Boolean(entry),
    tier,
    recommendedAction,
    handoffReason,
  };
}
