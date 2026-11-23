/**
 * Seller-Side On-Demand Message Translation Service
 * Enables seamless cross-lingual communication between sellers and customers
 * without replacing original database messages or altering seller intentions.
 */

import { getAIProvider } from "../provider";
import { getLanguageEntry } from "./language-registry";
import { TranslationResult } from "./language-types";

export interface TranslateMessageOptions {
  text: string;
  sourceLanguage?: string;
  targetLanguage: string;
  providerName?: string;
}

/**
 * Translates message content while preserving critical commerce entities:
 * prices (₹), quantities, order IDs, product names, phone numbers, and addresses.
 */
export async function translateMessage(
  options: TranslateMessageOptions
): Promise<TranslationResult> {
  const { text, targetLanguage, sourceLanguage = "auto", providerName = "gemini" } = options;
  const rawText = (text || "").trim();

  if (!rawText) {
    return {
      originalText: text,
      translatedText: text,
      sourceLanguage,
      targetLanguage,
      confidence: 1.0,
      preservedEntities: [],
    };
  }

  const targetEntry = getLanguageEntry(targetLanguage) || {
    code: targetLanguage,
    name: targetLanguage,
    nativeName: targetLanguage,
  };

  const provider = getAIProvider(providerName);

  const prompt = `You are a high-accuracy, context-aware commerce translator for Indian Instagram DMs.
Translate the following customer service message into ${targetEntry.name} (${targetEntry.nativeName}).

CRITICAL PRESERVATION RULES:
- Preserve all numbers, prices (e.g. ₹500), quantities (e.g. 2 pcs), and product names exactly as written.
- Preserve all phone numbers, postal pincodes, and address lines without translation.
- Preserve order numbers (e.g. ORD-...).
- Maintain conversational DM tone suitable for Instagram.

Respond ONLY with a single JSON object in this format:
{
  "translatedText": "Translated text here",
  "detectedSourceLanguage": "Language name of the original text",
  "confidence": 0.0 to 1.0,
  "preservedEntities": ["list", "of", "preserved", "items"]
}

Message to translate:
"${rawText}"`;

  try {
    const response = await provider.generateStructuredResponse({
      systemPrompt: "You are a specialized multilingual commerce translator. Output raw JSON only.",
      messages: [{ role: "user", content: prompt }],
      options: { temperature: 0.1 },
    });

    const parsed = response.parsed as {
      translatedText?: string;
      detectedSourceLanguage?: string;
      confidence?: number;
      preservedEntities?: string[];
    } | null;

    return {
      originalText: rawText,
      translatedText: parsed?.translatedText || rawText,
      sourceLanguage: parsed?.detectedSourceLanguage || sourceLanguage,
      targetLanguage: targetEntry.code,
      confidence: typeof parsed?.confidence === "number" ? parsed.confidence : 0.95,
      preservedEntities: Array.isArray(parsed?.preservedEntities) ? parsed.preservedEntities : [],
    };
  } catch {
    // Graceful fallback: return original text without disrupting seller workflow
    return {
      originalText: rawText,
      translatedText: rawText,
      sourceLanguage,
      targetLanguage: targetEntry.code,
      confidence: 0.5,
      preservedEntities: [],
    };
  }
}
