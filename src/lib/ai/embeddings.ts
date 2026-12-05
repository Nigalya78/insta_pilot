import { AIConfigurationError, AIProviderError, AITimeoutError } from "./errors";
import { isValidConfiguredGeminiKey } from "./providers/gemini";

export const DEFAULT_EMBEDDING_MODEL = "text-embedding-004";
export const EMBEDDING_DIMENSIONS = 768;

export interface EmbeddingOptions {
  model?: string;
  timeoutMs?: number;
}

/**
 * Generates vector embeddings using Google Gemini's official text-embedding-004 model.
 * Produces unit-normalized 768-dimensional float arrays.
 */
export async function generateEmbedding(
  text: string,
  options?: EmbeddingOptions
): Promise<number[]> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!isValidConfiguredGeminiKey(apiKey)) {
    throw new AIConfigurationError("GEMINI_API_KEY is missing or still set to a placeholder value");
  }

  const model = options?.model || DEFAULT_EMBEDDING_MODEL;
  const timeoutMs = options?.timeoutMs || 15000;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:embedContent?key=${apiKey}`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: `models/${model}`,
        content: {
          parts: [{ text: text.trim() }],
        },
      }),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!res.ok) {
      const errText = await res.text();
      throw new AIProviderError(
        `Gemini embedding API failed with status ${res.status}: ${errText.slice(0, 300)}`,
        "gemini-embedding",
        errText,
        res.status
      );
    }

    const data = await res.json();
    const values: number[] = data.embedding?.values;

    if (!Array.isArray(values) || values.length === 0) {
      throw new AIProviderError(
        "Gemini embedding API returned empty or missing vector values",
        "gemini-embedding",
        data
      );
    }

    return values;
  } catch (err: unknown) {
    clearTimeout(timeoutId);

    if (err instanceof Error && (err.name === "AbortError" || err.message.includes("aborted"))) {
      throw new AITimeoutError(`Embedding generation timed out after ${timeoutMs}ms`, timeoutMs);
    }

    if (err instanceof AIProviderError || err instanceof AIConfigurationError) {
      throw err;
    }

    throw new AIProviderError(
      `Failed to generate embedding: ${err instanceof Error ? err.message : String(err)}`,
      "gemini-embedding",
      err,
      500
    );
  }
}

/**
 * Generates embeddings for an array of texts sequentially or with controlled concurrency.
 */
export async function generateBatchEmbeddings(
  texts: string[],
  options?: EmbeddingOptions
): Promise<number[][]> {
  const embeddings: number[][] = [];
  // Process in small batches of 5 to avoid Gemini rate limit bursts
  const BATCH_SIZE = 5;

  for (let i = 0; i < texts.length; i += BATCH_SIZE) {
    const chunk = texts.slice(i, i + BATCH_SIZE);
    const batchResults = await Promise.all(
      chunk.map((text) => generateEmbedding(text, options))
    );
    embeddings.push(...batchResults);
  }

  return embeddings;
}

/**
 * Computes cosine similarity between two unit-normalized vectors.
 * Returns a value between -1.0 and 1.0 (typically 0.0 to 1.0 for normalized text embeddings).
 */
export function computeCosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length || a.length === 0) {
    return 0;
  }

  let dotProduct = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < a.length; i++) {
    dotProduct += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }

  const denominator = Math.sqrt(normA) * Math.sqrt(normB);
  if (denominator === 0) return 0;

  return dotProduct / denominator;
}

