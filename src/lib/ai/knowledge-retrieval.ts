import { prisma } from "@/lib/prisma";
import { generateEmbedding, computeCosineSimilarity } from "./embeddings";
import { RetrievedKnowledgeChunk } from "./types";
import { KnowledgeDocumentType } from "@prisma/client";

export interface KnowledgeRetrievalOptions {
  tenantId: string;
  query: string;
  limit?: number;
  minSimilarity?: number;
  documentType?: KnowledgeDocumentType;
}

/**
 * Retrieves relevant knowledge chunks for a given tenant and query.
 * Enforces strict multi-tenant isolation, calculates cosine similarity,
 * and filters by relevance threshold.
 */
export async function retrieveRelevantKnowledge(
  options: KnowledgeRetrievalOptions
): Promise<RetrievedKnowledgeChunk[]> {
  const {
    tenantId,
    query,
    limit = 3,
    minSimilarity = 0.50,
    documentType,
  } = options;

  if (!query || query.trim().length === 0) {
    return [];
  }

  // 1. Generate embedding for user query
  let queryEmbedding: number[];
  try {
    queryEmbedding = await generateEmbedding(query.trim());
  } catch (err) {
    console.warn("Failed to generate query embedding for RAG retrieval:", err);
    return [];
  }

  // 2. Fetch all ready chunks for this tenant
  const chunks = await prisma.knowledgeChunk.findMany({
    where: {
      tenantId, // Strict tenant isolation boundary
      document: {
        status: "READY",
        ...(documentType ? { documentType } : {}),
      },
    },
    select: {
      id: true,
      documentId: true,
      content: true,
      embedding: true,
      document: {
        select: {
          title: true,
          documentType: true,
        },
      },
    },
  });

  if (chunks.length === 0) {
    return [];
  }

  // 3. Score chunks by cosine similarity
  const scoredChunks: RetrievedKnowledgeChunk[] = [];

  for (const chunk of chunks) {
    if (!chunk.embedding || chunk.embedding.length === 0) continue;

    const similarity = computeCosineSimilarity(queryEmbedding, chunk.embedding);

    if (similarity >= minSimilarity) {
      scoredChunks.push({
        chunkId: chunk.id,
        documentId: chunk.documentId,
        documentTitle: chunk.document.title,
        documentType: chunk.document.documentType,
        content: chunk.content,
        similarity,
      });
    }
  }

  // 4. Sort descending by similarity and take limit
  scoredChunks.sort((a, b) => b.similarity - a.similarity);

  return scoredChunks.slice(0, limit);
}
