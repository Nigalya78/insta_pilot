/**
 * InstaPilot Universal Indian Language Evaluation Test Suite
 * Covers all 22 Eighth Schedule Indian Languages + English.
 * Evaluates:
 * 1. Language Registry integrity
 * 2. Script & Native Language Detection
 * 3. Transliterated / Code-mixed Detection (Hinglish, Tanglish, Manglish, Tenglish, etc.)
 * 4. Devanagari & Bengali-Assamese Script Disambiguation
 * 5. Conversational Continuity & Short Inquiries
 * 6. Multilingual Order Intent Recognition
 * 7. Business Entity Preservation Directives
 * 8. Language Confidence & Safety Handoff Engine
 * 9. Seller-Side Translation Service
 * 10. Workspace Language Analytics Aggregation
 */

import {
  getAllLanguages,
  getLanguageEntry,
  getFullySupportedLanguages,
} from "../src/lib/ai/language/language-registry";
import {
  detectLanguage,
  detectLanguageWithContext,
} from "../src/lib/ai/language/language-detector";
import { evaluateLanguageSafety } from "../src/lib/ai/language/language-confidence";
import { buildLanguagePolicyDirectives } from "../src/lib/ai/language/language-policy";
import { detectOrderIntent } from "../src/lib/ai/order-intent";
import { translateMessage } from "../src/lib/ai/language/seller-translation";
import { aggregateLanguageStats } from "../src/lib/ai/language/language-analytics";
import {
  ScheduledLanguageCode,
  ConfidenceLevel,
} from "../src/lib/ai/language/language-types";

// ANSI colors for clean test logging
const GREEN = "\x1b[32m";
const RED = "\x1b[31m";
const CYAN = "\x1b[36m";
const YELLOW = "\x1b[33m";
const RESET = "\x1b[0m";

let passed = 0;
let failed = 0;

function assert(condition: boolean, testName: string, detail?: string) {
  if (condition) {
    passed++;
    console.log(`  ${GREEN}✓${RESET} ${testName}`);
  } else {
    failed++;
    console.error(`  ${RED}✗${RESET} ${testName} ${detail ? `(${detail})` : ""}`);
  }
}

async function runMultilingualEvaluation() {
  console.log(`\n${CYAN}================================================================${RESET}`);
  console.log(`${CYAN}   INSTAPILOT UNIVERSAL INDIAN LANGUAGE EVALUATION SUITE   ${RESET}`);
  console.log(`${CYAN}================================================================\n${RESET}`);

  // -------------------------------------------------------------
  // TEST 1: Language Registry Coverage (All 22 Scheduled + English)
  // -------------------------------------------------------------
  console.log(`${YELLOW}1. Auditing Language Registry (22 Scheduled Languages + English)${RESET}`);
  const allLangs = getAllLanguages();
  assert(allLangs.length === 23, "Registry contains exactly 23 languages (22 Scheduled + English)", `Found ${allLangs.length}`);

  const scheduledCodes: ScheduledLanguageCode[] = [
    "as", "bn", "brx", "doi", "gu", "hi", "kn", "ks", "kok", "mai",
    "ml", "mni", "mr", "ne", "or", "pa", "sa", "sat", "sd", "ta", "te", "ur"
  ];

  let allScheduledPresent = true;
  for (const code of scheduledCodes) {
    const entry = getLanguageEntry(code);
    if (!entry || !entry.isScheduled) {
      allScheduledPresent = false;
      console.error(`Missing scheduled language: ${code}`);
    }
  }
  assert(allScheduledPresent, "All 22 Constitution Eighth Schedule languages present and flagged isScheduled=true");

  const enEntry = getLanguageEntry("en");
  assert(enEntry !== undefined && !enEntry.isScheduled, "English present as non-scheduled universal commerce language");

  const fullySupported = getFullySupportedLanguages();
  assert(fullySupported.length >= 8, `Tier 1 & verified generation languages: ${fullySupported.length}`);

  // -------------------------------------------------------------
  // TEST 2: Native Script Language Detection
  // -------------------------------------------------------------
  console.log(`\n${YELLOW}2. Testing Native Script Language Detection Across Indian Scripts${RESET}`);

  const nativeTestCases: Array<{ text: string; expectedLang: string; name: string }> = [
    { text: "இந்த சேலையின் விலை என்ன? எனக்கு நீல நிறம் வேண்டும்", expectedLang: "ta", name: "Tamil (தமிழ்)" },
    { text: "ఈ చీర ధర ఎంత? నాకు బ్లూ కలర్ కావాలి", expectedLang: "te", name: "Telugu (తెలుగు)" },
    { text: "ഈ സാരിയുടെ വില എത്രയാണ്? എനിക്ക് നീല നിറം വേണം", expectedLang: "ml", name: "Malayalam (മലയാളം)" },
    { text: "ಈ ಸೀರೆಯ ಬೆಲೆ ಎಷ್ಟು? ನನಗೆ ನೀಲಿ ಬಣ್ಣ ಬೇಕು", expectedLang: "kn", name: "Kannada (ಕನ್ನಡ)" },
    { text: "આ સાડીની કિંમત શું છે? મને વાદળી રંગ જોઈએ છે", expectedLang: "gu", name: "Gujarati (ગુજરાતી)" },
    { text: "ਇਸ ਸਾੜੀ ਦੀ ਕੀਮਤ ਕੀ ਹੈ? ਮੈਨੂੰ ਨੀਲਾ ਰੰਗ ਚਾਹੀਦਾ ਹੈ", expectedLang: "pa", name: "Punjabi (ਪੰਜਾਬੀ)" },
    { text: "ଏହି ଶାଢ଼ୀର ମୂଲ୍ୟ କେତେ? ମୋତେ ନୀଳ ରଙ୍ଗ ଦରକାର", expectedLang: "or", name: "Odia (ଓଡ଼ିଆ)" },
    { text: "এই শাড়ির দাম কত? আমি কি এটা অর্ডার করতে পারি?", expectedLang: "bn", name: "Bengali (বাংলা)" },
    { text: "এই শাৰীখনৰ দাম কিমান? মই এটা কিনিব বিচাৰোঁ", expectedLang: "as", name: "Assamese (অসমীয়া with ৰ/ৱ)" },
    { text: "اس سوٹ کی قیمت کیا ہے؟ کیا کیش آن ڈیلیوری دستیاب ہے؟", expectedLang: "ur", name: "Urdu (اردو)" },
    { text: "या साडीची किंमत किती आहे? मला ही साडी विकत घ्यायची आहे", expectedLang: "mr", name: "Marathi (मराठी Devanagari)" },
    { text: "इस कुर्ते का प्राइस क्या है? क्या मीडियम साइज मिलेगा?", expectedLang: "hi", name: "Hindi (हिन्दी Devanagari)" },
    { text: "यो कुर्ताको मूल्य कति हो? मलाई मध्यम आकार चाहिन्छ", expectedLang: "ne", name: "Nepali (नेपाली Devanagari)" },
    { text: "अस्य वस्त्रस्य मूल्यं किम्? अहं एतत् क्रेतुम् इच्छामि", expectedLang: "sa", name: "Sanskrit (संस्कृतम् Devanagari)" },
    { text: "ᱦᱟᱸᱰᱮ ᱥᱟᱹᱲᱤ ᱨᱮᱭᱟᱜ ᱜᱚᱱᱚᱝ ᱛᱤᱱᱟᱹᱜ?", expectedLang: "sat", name: "Santali (ᱥᱟᱱᱛᱟᱲᱤ Ol Chiki)" },
    { text: "What is the price of this dress? Do you have size M?", expectedLang: "en", name: "English (Universal)" },
  ];

  for (const tc of nativeTestCases) {
    const res = detectLanguage(tc.text);
    assert(
      res.language === tc.expectedLang,
      `Native Script: ${tc.name} -> detected '${res.language}' (expected '${tc.expectedLang}', confidence ${(res.confidence * 100).toFixed(0)}%)`
    );
  }

  // -------------------------------------------------------------
  // TEST 3: Transliterated & Code-Mixed Detection (Latin Script)
  // -------------------------------------------------------------
  console.log(`\n${YELLOW}3. Testing Transliterated & Code-Mixed Customer DMs (Latin Script)${RESET}`);

  const transliteratedCases: Array<{ text: string; expectedLang: string; dialect: string }> = [
    { text: "bhaiya iska price kya hai? size M milega kya?", expectedLang: "hi", dialect: "Hinglish" },
    { text: "ye kurta kitne ka hai aur delivery kab tak hoga?", expectedLang: "hi", dialect: "Hinglish" },
    { text: "inda saree oda price enna bro? size medium irukka?", expectedLang: "ta", dialect: "Tanglish" },
    { text: "enakku idhu romba pidichurukku, epdi order panradhu?", expectedLang: "ta", dialect: "Tanglish" },
    { text: "ee saree price entha andi? delivery charges unnaaya?", expectedLang: "te", dialect: "Tenglish" },
    { text: "ithinte price ethraya? cash on delivery undo?", expectedLang: "ml", dialect: "Manglish" },
    { text: "ee dress price eshtu? bangalore ge delivery aagutha?", expectedLang: "kn", dialect: "Kanglish" },
    { text: "ei saree tar dam koto? kolkata delivery hobe ki?", expectedLang: "bn", dialect: "Banglish" },
    { text: "hya dress chi kimat kay ahe? mala 2 pieces havet", expectedLang: "mr", dialect: "Marathlish" },
    { text: "aa dress ni price su chhe? ahmedabad ma delivery thashe?", expectedLang: "gu", dialect: "Gujlish" },
  ];

  for (const tc of transliteratedCases) {
    const res = detectLanguage(tc.text);
    assert(
      res.language === tc.expectedLang && res.isCodeMixed,
      `Code-Mixed: ${tc.dialect} "${tc.text.slice(0, 30)}..." -> detected '${res.language}' (isCodeMixed=${res.isCodeMixed})`
    );
  }

  // -------------------------------------------------------------
  // TEST 4: Script Disambiguation (Devanagari & Bengali-Assamese)
  // -------------------------------------------------------------
  console.log(`\n${YELLOW}4. Testing Script Disambiguation Sub-Engines${RESET}`);

  // Marathi vs Hindi in Devanagari
  const marathiRes = detectLanguage("मला ही साडी खूप आवडली आहे, कृपया ऑर्डर कशी करायची सांगा?");
  assert(marathiRes.language === "mr", "Devanagari Marathi disambiguation (मला, आहे, कशी)", `got ${marathiRes.language}`);

  const hindiRes = detectLanguage("मुझे यह साड़ी बहुत पसंद आई, कृपया बताएं कैसे आर्डर करें?");
  assert(hindiRes.language === "hi", "Devanagari Hindi disambiguation (मुझे, बहुत, कैसे)", `got ${hindiRes.language}`);

  const nepaliRes = detectLanguage("मलाई यो कुर्ता धेरै मन पर्यो, कसरी अर्डर गर्ने होला?");
  assert(nepaliRes.language === "ne", "Devanagari Nepali disambiguation (मलाई, धेरै, गर्छ)", `got ${nepaliRes.language}`);

  // Assamese vs Bengali in Bengali-Assamese Script
  const assameseRes = detectLanguage("মই এই শাৰীখন কিনিব বিচাৰোঁ, ৰঙ নীলা আছে নেকি?");
  assert(assameseRes.language === "as", "Bengali-Assamese script disambiguation: Assamese with ৰ (U+09F0)", `got ${assameseRes.language}`);

  const bengaliRes = detectLanguage("আমি এই শাড়িটি কিনতে চাই, নীল রঙের আছে কি?");
  assert(bengaliRes.language === "bn", "Bengali-Assamese script disambiguation: Bengali without Assamese letters", `got ${bengaliRes.language}`);

  // -------------------------------------------------------------
  // TEST 5: Conversational Continuity & Short Inquiries
  // -------------------------------------------------------------
  console.log(`\n${YELLOW}5. Testing Conversational Continuity & Short Messages${RESET}`);

  // Very short query with no prior context defaults to 'en'
  const isolatedShort = detectLanguage("Price?");
  assert(isolatedShort.language === "en", "Isolated short query 'Price?' defaults to English");

  // Short query in ongoing Tamil conversation retains Tamil continuity
  const tamilContext = detectLanguageWithContext("Price?", "ta");
  assert(
    tamilContext.language === "ta" && tamilContext.confidence >= 0.80,
    `Context continuity: 'Price?' in Tamil conversation retains 'ta' with confidence ${(tamilContext.confidence * 100).toFixed(0)}%`
  );

  const hindiContext = detectLanguageWithContext("Available?", "hi");
  assert(
    hindiContext.language === "hi",
    "Context continuity: 'Available?' in Hindi conversation retains 'hi'"
  );

  // But an explicit switch overrides previous context
  const languageSwitch = detectLanguageWithContext("ഈ സാരിയുടെ വില എത്രയാണ്?", "hi");
  assert(
    languageSwitch.language === "ml",
    "Language switch: Customer switches from Hindi context to Malayalam text -> detects Malayalam"
  );

  // -------------------------------------------------------------
  // TEST 6: Multilingual Order Intent Recognition
  // -------------------------------------------------------------
  console.log(`\n${YELLOW}6. Testing Multilingual Order Intent Recognition across Indian Languages${RESET}`);

  const intentCases: Array<{ text: string; expectedIntent: string; lang: string }> = [
    // Human handoff
    { text: "kisi agent se baat karni hai please", expectedIntent: "HUMAN_HANDOFF", lang: "Hindi/Hinglish" },
    { text: "enakku human agent venum", expectedIntent: "HUMAN_HANDOFF", lang: "Tamil/Tanglish" },
    { text: "call me on phone", expectedIntent: "HUMAN_HANDOFF", lang: "English" },

    // Cancel request
    { text: "order cancel kar do mera", expectedIntent: "CANCEL_REQUEST", lang: "Hinglish" },
    { text: "order cancel pannunga", expectedIntent: "CANCEL_REQUEST", lang: "Tanglish" },
    { text: "naaku order vaddu cancel cheyandi", expectedIntent: "CANCEL_REQUEST", lang: "Tenglish" },

    // Order status
    { text: "mera order kahan pahucha?", expectedIntent: "ORDER_STATUS", lang: "Hinglish" },
    { text: "order epdi track panradhu?", expectedIntent: "ORDER_STATUS", lang: "Tanglish" },
    { text: "order tracking link send cheyandi", expectedIntent: "ORDER_STATUS", lang: "Tenglish" },

    // Purchase intent
    { text: "mujhe ye buy karna hai", expectedIntent: "PURCHASE_INTENT", lang: "Hinglish" },
    { text: "idhai naan vanga virumbugiren", expectedIntent: "PURCHASE_INTENT", lang: "Tamil" },
    { text: "naaku ee item kavali order cheyandi", expectedIntent: "PURCHASE_INTENT", lang: "Telugu" },
    { text: "I want to place an order for this dress", expectedIntent: "PURCHASE_INTENT", lang: "English" },

    // Order confirmation
    { text: "haan confirm kar dijiye", expectedIntent: "ORDER_CONFIRMATION", lang: "Hinglish" },
    { text: "aama confirm pannunga", expectedIntent: "ORDER_CONFIRMATION", lang: "Tanglish" },
    { text: "yes please confirm the order", expectedIntent: "ORDER_CONFIRMATION", lang: "English" },
  ];

  for (const tc of intentCases) {
    const res = detectOrderIntent(tc.text);
    assert(
      res.intent === tc.expectedIntent,
      `Intent: [${tc.lang}] "${tc.text}" -> ${res.intent} (expected ${tc.expectedIntent}, confidence ${res.confidence})`
    );
  }

  // -------------------------------------------------------------
  // TEST 7: Business Entity Preservation Directives
  // -------------------------------------------------------------
  console.log(`\n${YELLOW}7. Auditing Entity Preservation Directives & Prompt Generation${RESET}`);

  const mockTamilDetection = detectLanguage("inda saree oda price enna bro?");
  const tamilPolicy = buildLanguagePolicyDirectives(mockTamilDetection);

  assert(tamilPolicy.systemPromptDirective.includes("NEVER translate, alter, or transliterate"), "Directives strictly forbid transliterating names");
  assert(tamilPolicy.systemPromptDirective.includes("PRODUCT & BRAND NAMES"), "Product names protected");
  assert(tamilPolicy.systemPromptDirective.includes("PRICES & NUMBERS"), "Prices (₹) protected");
  assert(tamilPolicy.systemPromptDirective.includes("SKUs & IDENTIFIERS"), "SKUs protected");
  assert(tamilPolicy.systemPromptDirective.includes("CUSTOMER ADDRESSES"), "Addresses protected");
  assert(tamilPolicy.targetLanguageCode === "ta", "Target language code matches Tamil (ta)");

  // -------------------------------------------------------------
  // TEST 8: Language Confidence & Safety Handoff Engine
  // -------------------------------------------------------------
  console.log(`\n${YELLOW}8. Testing Language Confidence & Safety Handoff Engine${RESET}`);

  // High confidence Tier 1 language (Tamil) -> Safe
  const highConfTa = detectLanguage("இந்த சேலையின் விலை என்ன?");
  const safeTa = evaluateLanguageSafety(highConfTa);
  assert(safeTa.isSafeForAutonomousReply, "High-confidence Tamil is safe for autonomous reply");

  // Low confidence detection -> Requires handoff
  const lowConfDetection = {
    ...highConfTa,
    confidence: 0.45,
    confidenceLevel: ConfidenceLevel.LOW,
  };
  const lowConf = evaluateLanguageSafety(lowConfDetection);
  assert(
    Boolean(lowConf.requiresHumanHandoff && lowConf.handoffReason?.includes("Low language detection confidence")),
    "Low confidence (0.45) triggers safe human handoff with explanatory reason"
  );

  // Tier 3 emerging language (Santali) -> Requires handoff for generation safety
  const santaliDetection = detectLanguage("ᱦᱟᱸᱰᱮ ᱥᱟᱹᱲᱤ ᱨᱮᱭﺎᱜ ᱜᱚᱱᱚᱝ ᱛᱤᱱᱟᱹᱜ?");
  const santaliCheck = evaluateLanguageSafety(santaliDetection);
  assert(
    Boolean(santaliCheck.requiresHumanHandoff && santaliCheck.handoffReason?.includes("Santali")),
    "Tier 3 language (Santali) recommends human handoff for high-touch commerce safety"
  );

  // Manipuri (Meitei) -> Requires handoff
  const mniDetection = detectLanguage("ꯃꯤꯇꯩꯂꯣꯟ ꯀꯨꯔꯇꯥ");
  const mniCheck = evaluateLanguageSafety(mniDetection);
  assert(
    Boolean(mniCheck.requiresHumanHandoff && mniCheck.handoffReason?.includes("Manipuri")),
    "Tier 3 language (Manipuri) recommends human handoff"
  );

  // -------------------------------------------------------------
  // TEST 9: Seller-Side Translation Service
  // -------------------------------------------------------------
  console.log(`\n${YELLOW}9. Testing Seller-Side Translation Service & Entity Safeguards${RESET}`);

  // Translate empty text returns gracefully
  const emptyRes = await translateMessage({ text: "", targetLanguage: "en" });
  assert(emptyRes.confidence === 1.0, "Empty translation returns gracefully with 1.0 confidence");

  // Translate customer message
  const custRes = await translateMessage({
    text: "இந்த நீல நிற புடவையின் விலை ₹1,999 ஆ?",
    targetLanguage: "en",
  });
  assert(custRes.targetLanguage === "en", "Customer translation target is English");
  assert(custRes.originalText.includes("1,999"), "Preserved original text with ₹1,999");

  // -------------------------------------------------------------
  // TEST 10: Multilingual Analytics Engine
  // -------------------------------------------------------------
  console.log(`\n${YELLOW}10. Testing Multilingual Workspace Analytics Engine${RESET}`);

  const mockConversations = [
    { detectedLanguage: "ta", controlMode: "AI_ACTIVE", messages: [{ metadata: { isCodeMixed: true } }] },
    { detectedLanguage: "ta", controlMode: "AI_ACTIVE", messages: [{ metadata: { isCodeMixed: false } }] },
    { detectedLanguage: "ta", controlMode: "HUMAN_ACTIVE", messages: [{ metadata: { isCodeMixed: true } }] },
    { detectedLanguage: "hi", controlMode: "AI_ACTIVE", messages: [{ metadata: { isCodeMixed: true } }] },
    { detectedLanguage: "hi", controlMode: "AI_ACTIVE", messages: [{ metadata: { isCodeMixed: false } }] },
    { detectedLanguage: "te", controlMode: "AI_ACTIVE", messages: [{ metadata: { isCodeMixed: false } }] },
    { detectedLanguage: "en", controlMode: "AI_ACTIVE", messages: [{ metadata: { isCodeMixed: false } }] },
    { detectedLanguage: "ml", controlMode: "HUMAN_ACTIVE", messages: [{ metadata: { isCodeMixed: true } }] },
  ];

  const analytics = aggregateLanguageStats("ws_test", mockConversations);
  assert(analytics.totalEnquiries === 8, "Analytics analyzed all 8 mock conversations");
  assert(analytics.topLanguage.toLowerCase().includes("tamil"), "Top language identified correctly as Tamil");
  assert(analytics.breakdown.length === 5, "Breakdown includes 5 distinct languages");
  assert(analytics.codeMixedPercentage === 50, "Code-mixed percentage computed as 50% (4/8)");
  assert(analytics.multilingualInsights.length >= 2, "Generated readable demographic insights for seller");

  // -------------------------------------------------------------
  // SUMMARY
  // -------------------------------------------------------------
  console.log(`\n${CYAN}================================================================${RESET}`);
  console.log(`  EVALUATION RESULTS: ${GREEN}${passed} PASSED${RESET}, ${failed > 0 ? `${RED}${failed} FAILED` : "0 FAILED"}`);
  console.log(`${CYAN}================================================================\n${RESET}`);

  if (failed > 0) {
    process.exit(1);
  }
}

runMultilingualEvaluation().catch((err) => {
  console.error("Evaluation error:", err);
  process.exit(1);
});
