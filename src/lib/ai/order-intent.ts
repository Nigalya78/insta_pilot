import { z } from "zod";

export const OrderIntentEnum = z.enum([
  "PRODUCT_INQUIRY",
  "PURCHASE_INTENT",
  "ADD_ITEM",
  "REMOVE_ITEM",
  "CHANGE_QUANTITY",
  "CHANGE_VARIANT",
  "ORDER_CONFIRMATION",
  "ORDER_STATUS",
  "CANCEL_REQUEST",
  "GENERAL_QUESTION",
  "HUMAN_HANDOFF",
]);

export type OrderIntent = z.infer<typeof OrderIntentEnum>;

export interface IntentDetectionResult {
  intent: OrderIntent;
  confidence: number;
  extractedData?: {
    productQuery?: string;
    variantName?: string;
    quantity?: number;
    orderNumber?: string;
    customerNotes?: string;
  };
}

/**
 * Deterministic intent detection heuristic for incoming Instagram customer messages.
 * Complements LLM structured classification with reliable DM slang & pattern matching.
 */
export function detectOrderIntent(messageText: string): IntentDetectionResult {
  const normalized = (messageText || "").trim().toLowerCase();

  // 1. Human Handoff triggers (English, Hindi, Tamil, Telugu, Malayalam, Bengali, etc.)
  if (
    normalized.includes("talk to human") ||
    normalized.includes("human agent") ||
    normalized.includes("speak to a person") ||
    normalized.includes("speak with someone") ||
    normalized.includes("connect me to representative") ||
    normalized.includes("real person") ||
    normalized.includes("agent please") ||
    normalized.includes("manager") ||
    normalized.includes("call me") ||
    normalized.includes("phone call") ||
    normalized.includes("call on phone") ||
    normalized.includes("baat karni hai") || // Hindi
    normalized.includes("baat karao") ||
    normalized.includes("kisi se baat") ||
    normalized.includes("pesanum") || // Tamil
    normalized.includes("pesunga") ||
    normalized.includes("matladali") || // Telugu
    normalized.includes("matladu") ||
    normalized.includes("samsarikkanam") || // Malayalam
    normalized.includes("katha bolte chai") // Bengali
  ) {
    return { intent: "HUMAN_HANDOFF", confidence: 0.98 };
  }

  // 2. Cancellation Request triggers (Multilingual)
  if (
    normalized.includes("cancel order") ||
    normalized.includes("cancel my order") ||
    normalized.includes("want to cancel") ||
    normalized.includes("cancel kar") || // Hindi
    normalized.includes("cancel karo") ||
    normalized.includes("cancel kardo") ||
    normalized.includes("cancel karna") ||
    normalized.includes("cancel pannunga") || // Tamil
    normalized.includes("cancel pannanum") ||
    normalized.includes("order vendam") ||
    normalized.includes("cancel cheyandi") || // Telugu
    normalized.includes("cancel cheyali") ||
    normalized.includes("order vaddu") ||
    normalized.includes("cancel cheyyoo") || // Malayalam
    normalized.includes("order venda") ||
    normalized.includes("cancel korun") || // Bengali
    normalized.includes("cancel kara") || // Marathi
    normalized.includes("cancel maadi") || // Kannada
    normalized.startsWith("cancel #")
  ) {
    const match = normalized.match(/(?:order\s*(?:#|no\.?|number)?\s*|ord-)([a-z0-9-]+)/i);
    return {
      intent: "CANCEL_REQUEST",
      confidence: 0.95,
      extractedData: { orderNumber: match ? match[1].toUpperCase() : undefined },
    };
  }

  // 3. Order Status / Tracking triggers (Multilingual)
  if (
    normalized.includes("where is my order") ||
    normalized.includes("order status") ||
    normalized.includes("track my order") ||
    normalized.includes("track panradhu") ||
    normalized.includes("track") ||
    normalized.includes("tracking link") ||
    normalized.includes("tracking number") ||
    normalized.includes("has it shipped") ||
    normalized.includes("dispatch status") ||
    normalized.includes("when will it arrive") ||
    normalized.includes("delivery update") ||
    normalized.includes("order kahan") || // Hindi
    normalized.includes("kahan pahucha") ||
    normalized.includes("kab aayega") ||
    normalized.includes("order eppo varum") || // Tamil
    normalized.includes("enge irukku") ||
    normalized.includes("eppudu vastundi") || // Telugu
    normalized.includes("ekada undi") ||
    normalized.includes("eppol kittum") || // Malayalam
    normalized.includes("evide aayi") ||
    normalized.includes("kobe ashbe") || // Bengali
    normalized.startsWith("ord-")
  ) {
    const match = normalized.match(/(?:ord-[\w-]+)/i);
    return {
      intent: "ORDER_STATUS",
      confidence: 0.95,
      extractedData: { orderNumber: match ? match[0].toUpperCase() : undefined },
    };
  }

  // 4. Order Confirmation triggers (explicit buy confirmation - Multilingual)
  if (
    normalized === "yes" ||
    normalized === "yes please" ||
    normalized.includes("confirm order") ||
    normalized.includes("confirm the order") ||
    normalized.includes("confirm my order") ||
    normalized.includes("yes confirm") ||
    normalized.includes("place order") ||
    normalized.includes("place my order") ||
    normalized.includes("place the order") ||
    normalized.includes("go ahead and place") ||
    normalized === "confirm" ||
    normalized === "book it" ||
    normalized === "pack it" ||
    normalized.includes("confirm karo") || // Hindi
    normalized.includes("confirm kardo") ||
    normalized.includes("pack kardo") ||
    normalized.includes("haan confirm") ||
    normalized.includes("confirm pannunga") || // Tamil
    normalized.includes("aama confirm") ||
    normalized.includes("seri confirm") ||
    normalized.includes("confirm cheyandi") || // Telugu
    normalized.includes("avunu confirm") ||
    normalized.includes("confirm cheyyoo") || // Malayalam
    normalized.includes("athe confirm") ||
    normalized.includes("confirm korun") || // Bengali
    normalized.includes("confirm maadi") || // Kannada
    normalized.includes("confirm kara") // Marathi
  ) {
    return { intent: "ORDER_CONFIRMATION", confidence: 0.99 };
  }

  // 5. Change Variant triggers (size, color, metal, shade)
  if (
    /(?:change|switch|make it)\s+(?:size|color|shade|variant)\s+(?:to\s+)?([a-z0-9\s]+)/i.test(normalized) ||
    /^(?:size|color)\s+(?:s|m|l|xl|xxl|[a-z0-9]+)$/i.test(normalized) ||
    /^(?:make it|change to)\s+(?:s|m|l|xl|xxl)$/i.test(normalized)
  ) {
    const sizeMatch = normalized.match(/\b(xxl|xl|xs|small|medium|large|[sml])\b/i);
    return {
      intent: "CHANGE_VARIANT",
      confidence: 0.9,
      extractedData: { variantName: sizeMatch ? sizeMatch[1].toUpperCase() : undefined },
    };
  }

  // 6. Change Quantity triggers
  if (
    /(?:change|make it|update)\s+(?:quantity|qty)?\s*(?:to\s+)?(\d+)/i.test(normalized) ||
    /^(?:qty|quantity)\s*[:=]?\s*(\d+)$/i.test(normalized) ||
    /^(\d+)\s*(?:pieces|pcs|qty)$/i.test(normalized)
  ) {
    const match = normalized.match(/(\d+)/);
    return {
      intent: "CHANGE_QUANTITY",
      confidence: 0.92,
      extractedData: { quantity: match ? parseInt(match[1], 10) : undefined },
    };
  }

  // 7. Remove Item triggers
  if (
    normalized.includes("remove") ||
    normalized.includes("delete item") ||
    normalized.includes("take off") ||
    normalized.includes("don't want") ||
    normalized.includes("dont want")
  ) {
    return { intent: "REMOVE_ITEM", confidence: 0.88 };
  }

  // 8. Add Item / Cart triggers
  if (
    /(?:add|include|put in cart|add to cart)\s+(.*)/i.test(normalized) ||
    /(?:send me|i'll take|ill take|i need)\s+(\d+)?\s*(.*)/i.test(normalized)
  ) {
    const qtyMatch = normalized.match(/\b(\d+)\s*(?:pcs|pieces)?\b/);
    return {
      intent: "ADD_ITEM",
      confidence: 0.9,
      extractedData: {
        quantity: qtyMatch ? parseInt(qtyMatch[1], 10) : 1,
      },
    };
  }

  // 9. General Purchase Intent triggers (Multilingual)
  if (
    normalized.includes("want to buy") ||
    normalized.includes("how to buy") ||
    normalized.includes("interested in buying") ||
    normalized.includes("how can i order") ||
    normalized.includes("i want this") ||
    normalized.includes("want this") ||
    normalized.includes("i want") ||
    normalized.includes("place an order") ||
    normalized.includes("book this for me") ||
    normalized.includes("i would like to purchase") ||
    normalized.includes("can i get") ||
    normalized.includes("can i order") ||
    normalized.includes("kharidna hai") || // Hindi
    normalized.includes("buy karna") ||
    normalized.includes("lena hai") ||
    normalized.includes("chahiye") ||
    normalized.includes("vaanga mudiyuma") || // Tamil
    normalized.includes("vanga virumbugiren") ||
    normalized.includes("vanga") ||
    normalized.includes("venum") ||
    normalized.includes("konali") || // Telugu
    normalized.includes("kavali") ||
    normalized.includes("medikkanam") || // Malayalam
    normalized.includes("kinte chai") || // Bengali
    normalized.includes("beku") || // Kannada
    normalized.includes("pahije") // Marathi
  ) {
    return { intent: "PURCHASE_INTENT", confidence: 0.92 };
  }

  // 10. Product Inquiry (price, stock, details, sizing, materials, ingredients, policies - Multilingual)
  if (
    normalized.includes("price") ||
    normalized.includes("cost") ||
    normalized.includes("how much") ||
    normalized.includes("pp?") ||
    normalized.includes("dm price") ||
    normalized.includes("avail") ||
    normalized.includes("in stock") ||
    normalized.includes("stock") ||
    normalized.includes("size") ||
    normalized.includes("sizing") ||
    normalized.includes("material") ||
    normalized.includes("fabric") ||
    normalized.includes("details") ||
    normalized.includes("silver") ||
    normalized.includes("gold") ||
    normalized.includes("hallmark") ||
    normalized.includes("kitna") || // Hindi
    normalized.includes("kitne") ||
    normalized.includes("daam") ||
    normalized.includes("milega") ||
    normalized.includes("enna") || // Tamil
    normalized.includes("evalo") ||
    normalized.includes("irukka") ||
    normalized.includes("entha") || // Telugu / Malayalam
    normalized.includes("vila") ||
    normalized.includes("undha") ||
    normalized.includes("aano") ||
    normalized.includes("koto") || // Bengali
    normalized.includes("eshtu") || // Kannada
    normalized.includes("bele") ||
    normalized.includes("kiti") || // Marathi
    normalized.includes("kimat") ||
    normalized.includes("ketla") || // Gujarati
    normalized.includes("gluten") ||
    normalized.includes("peanut") ||
    normalized.includes("shelf life") ||
    normalized.includes("ingredients") ||
    normalized.includes("shade") ||
    normalized.includes("cruelty free") ||
    normalized.includes("vegan") ||
    normalized.includes("emboss") ||
    normalized.includes("return") ||
    normalized.includes("exchange") ||
    normalized.includes("refund") ||
    normalized.includes("policy")
  ) {
    return { intent: "PRODUCT_INQUIRY", confidence: 0.88 };
  }

  // Default fallback
  return { intent: "GENERAL_QUESTION", confidence: 0.7 };
}
