/**
 * Developer-Only Gemini Live Connectivity Smoke Test
 *
 * Checks:
 * 1. Whether GEMINI_API_KEY is configured (without ever printing the key)
 * 2. Live generation via GeminiProvider (gemini-2.5-flash)
 * 3. Live embedding via text-embedding-004
 * 4. Structured JSON validation, model, and latency reporting
 *
 * Usage: npx tsx scripts/test-gemini-smoke.ts
 */

import "dotenv/config";
import { GeminiProvider, isValidConfiguredGeminiKey } from "../src/lib/ai/providers/gemini";
import { generateEmbedding, DEFAULT_EMBEDDING_MODEL } from "../src/lib/ai/embeddings";
import { StructuredAIResponseSchema } from "../src/lib/ai/schemas";

async function runGeminiSmokeTest() {
  console.log("=================================================================");
  console.log("  INSTAPILOT – GEMINI LIVE CONNECTIVITY SMOKE TEST");
  console.log("=================================================================\n");

  const apiKey = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";

  if (!isValidConfiguredGeminiKey(apiKey)) {
    console.error("[FAIL] GEMINI_API_KEY is missing or still a placeholder.");
    process.exit(1);
  }
  console.log("[PASS] GEMINI_API_KEY is configured (value redacted).");
  console.log(`[INFO] Configured generation model: ${model}`);
  console.log(`[INFO] Configured embedding model:  ${DEFAULT_EMBEDDING_MODEL}\n`);

  // 1. Live Generation Smoke Test
  try {
    const provider = new GeminiProvider(apiKey, model);
    const res = await provider.generateStructuredResponse({
      systemPrompt:
        'You are a test assistant. Output ONLY valid JSON matching: {"responseType":"TEXT_REPLY","text":"string","intent":"GENERAL_INQUIRY","confidence":0.95,"clarificationFields":[],"toolRequest":null,"handoffReason":null}',
      messages: [{ role: "user", content: "Say hello in one short sentence." }],
      options: { temperature: 0.1, maxOutputTokens: 256 },
    });

    const parsed = StructuredAIResponseSchema.safeParse(res.parsed);
    if (!parsed.success) {
      console.error("[FAIL] Generation returned JSON that failed StructuredAIResponseSchema:", parsed.error.format());
      process.exit(1);
    }

    console.log(
      `[PASS] Generation succeeded | model=${res.model} | latency=${res.durationMs}ms | tokens=${res.usage.totalTokens}`
    );
  } catch (err) {
    console.error(
      `[FAIL] Live Gemini generation failed: ${err instanceof Error ? err.message : String(err)}`
    );
    process.exit(1);
  }

  // 2. Live Embedding Smoke Test
  try {
    const start = Date.now();
    const vec = await generateEmbedding("InstaPilot silk saree return policy");
    const latency = Date.now() - start;
    console.log(
      `[PASS] Embedding succeeded  | model=${DEFAULT_EMBEDDING_MODEL} | dims=${vec.length} | latency=${latency}ms`
    );
  } catch (err) {
    console.error(
      `[FAIL] Live Gemini embedding failed: ${err instanceof Error ? err.message : String(err)}`
    );
    process.exit(1);
  }

  console.log("\n=================================================================");
  console.log("  SMOKE TEST COMPLETE: LIVE GEMINI CONNECTION VERIFIED");
  console.log("=================================================================");
}

runGeminiSmokeTest().catch((err) => {
  console.error("Smoke test error:", err);
  process.exit(1);
});
