/**
 * InstaPilot Multilingual Response Policy & Entity Preservation Engine
 */

import { LanguageDetectionResult } from "./language-types";
import { getLanguageEntry } from "./language-registry";

export interface LanguagePolicyDirectives {
  targetLanguageCode: string;
  targetLanguageName: string;
  nativeDisplayName: string;
  targetScript: string;
  isCodeMixed: boolean;
  systemPromptDirective: string;
}

/**
 * Builds the language instruction directive for the AI prompt builder.
 * Enforces dynamic language matching and strict preservation of business data.
 */
export function buildLanguagePolicyDirectives(
  detection: LanguageDetectionResult
): LanguagePolicyDirectives {
  const entry = getLanguageEntry(detection.language) || {
    code: "en",
    name: "English",
    nativeName: "English",
    scripts: ["Latn"],
  };

  const isCodeMixed = detection.isCodeMixed && detection.script === "Latn";
  const targetScript = isCodeMixed ? "Latin (Transliterated / Code-Mixed)" : entry.scripts[0] || "Native";

  const scriptDirective = isCodeMixed
    ? `The customer is chatting in informal transliterated ${entry.name} (${entry.name} written in English alphabet, e.g. Hinglish / Tanglish / Manglish / Tenglish).
Respond naturally in conversational, friendly ${entry.name} using the Latin alphabet (or simple clear native script if appropriate). Do NOT force rigid or archaic literary vocabulary.`
    : `The customer is chatting in ${entry.name} (${entry.nativeName}).
Respond fluently and respectfully in ${entry.name} using the native ${entry.name} script (${targetScript}).`;

  const systemPromptDirective = `
### MULTILINGUAL RESPONSE DIRECTIVE (MANDATORY):
- **Customer's Detected Language**: ${entry.name} (${entry.code}) [Confidence: ${(detection.confidence * 100).toFixed(0)}%]
- **Style / Script**: ${scriptDirective}
- **Language Adaptation**: If the customer changes language mid-conversation, match their newest language seamlessly.

### STRICT BUSINESS DATA & ENTITY PRESERVATION RULES:
You must NEVER translate, alter, or transliterate the following business entities:
1. **PRODUCT & BRAND NAMES**: Keep exact product catalog names (e.g. "Kanchipuram Pure Silk Saree", "Glow Boost Vitamin C Serum", "Kaju Katli").
2. **SKUs & IDENTIFIERS**: Keep exact SKU strings unmodified (e.g. "SAREE-RED-01", "BOX-500G").
3. **PRICES & NUMBERS**: Use exact numerical rupee amounts (e.g. "₹1,250", "2 pieces", "500g"). Never translate prices into descriptive words or change currency symbols.
4. **CUSTOMER ADDRESSES**: Keep street names, house numbers, and 6-digit postal PINCODES exactly as provided by the customer.
5. **ORDER NUMBERS**: Keep alphanumeric order codes intact (e.g. "ORD-20261111-ABCD").
`;

  return {
    targetLanguageCode: entry.code,
    targetLanguageName: entry.name,
    nativeDisplayName: entry.nativeName,
    targetScript,
    isCodeMixed,
    systemPromptDirective,
  };
}

