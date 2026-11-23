import { prisma } from "@/lib/prisma";
import { assertTenantAccess } from "@/lib/tenant/context";
import { TenantRole, KnowledgeDocumentType } from "@prisma/client";
import { splitTextIntoChunks } from "./chunking";
import { generateBatchEmbeddings, DEFAULT_EMBEDDING_MODEL } from "./embeddings";
import { z } from "zod";

export const CreateKnowledgeDocumentSchema = z.object({
  title: z.string().min(1, "Title is required").max(200),
  documentType: z.nativeEnum(KnowledgeDocumentType).default(KnowledgeDocumentType.CUSTOM_TEXT),
  content: z.string().min(1, "Content cannot be empty").max(50000),
  sourceUrl: z.string().url().optional().nullable(),
});

export const UpdateKnowledgeDocumentSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  documentType: z.nativeEnum(KnowledgeDocumentType).optional(),
  content: z.string().min(1).max(50000).optional(),
  sourceUrl: z.string().url().optional().nullable(),
});

/**
 * Creates and indexes a new knowledge document for a workspace.
 */
export async function createKnowledgeDocument(
  userId: string,
  slug: string,
  input: z.infer<typeof CreateKnowledgeDocumentSchema>
) {
  const context = await assertTenantAccess(userId, slug, [
    TenantRole.OWNER,
    TenantRole.ADMIN,
    TenantRole.AGENT,
  ]);
  const tenantId = context.tenant.id;

  const validated = CreateKnowledgeDocumentSchema.parse(input);

  // 1. Create document record in PROCESSING status
  const document = await prisma.knowledgeDocument.create({
    data: {
      tenantId,
      title: validated.title,
      documentType: validated.documentType,
      content: validated.content,
      sourceUrl: validated.sourceUrl ?? null,
      status: "PROCESSING",
      embeddingModel: DEFAULT_EMBEDDING_MODEL,
    },
  });

  try {
    // 2. Split content into semantic chunks
    const chunkTexts = splitTextIntoChunks(validated.content, {
      maxChunkSize: 600,
      chunkOverlap: 100,
    });

    if (chunkTexts.length === 0) {
      await prisma.knowledgeDocument.update({
        where: { id: document.id },
        data: {
          status: "READY",
          chunkCount: 0,
        },
      });
      return document;
    }

    // 3. Generate embeddings
    const embeddings = await generateBatchEmbeddings(chunkTexts);

    // 4. Batch insert chunks
    await prisma.$transaction(
      chunkTexts.map((text, idx) =>
        prisma.knowledgeChunk.create({
          data: {
            tenantId,
            documentId: document.id,
            chunkIndex: idx,
            content: text,
            tokenCount: Math.ceil(text.length / 4),
            embedding: embeddings[idx],
          },
        })
      )
    );

    // 5. Update document to READY
    const updated = await prisma.knowledgeDocument.update({
      where: { id: document.id },
      data: {
        status: "READY",
        chunkCount: chunkTexts.length,
        errorMessage: null,
      },
    });

    return updated;
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    await prisma.knowledgeDocument.update({
      where: { id: document.id },
      data: {
        status: "FAILED",
        errorMessage: errorMsg.slice(0, 500),
      },
    });
    throw err;
  }
}

/**
 * Reprocesses and re-indexes an existing knowledge document.
 */
export async function reprocessKnowledgeDocument(
  userId: string,
  slug: string,
  documentId: string
) {
  const context = await assertTenantAccess(userId, slug, [
    TenantRole.OWNER,
    TenantRole.ADMIN,
    TenantRole.AGENT,
  ]);
  const tenantId = context.tenant.id;

  const document = await prisma.knowledgeDocument.findFirst({
    where: { id: documentId, tenantId },
  });

  if (!document) {
    throw new Error("Document not found or access denied");
  }

  // Update status to PROCESSING
  await prisma.knowledgeDocument.update({
    where: { id: document.id },
    data: { status: "PROCESSING" },
  });

  try {
    // Delete existing chunks
    await prisma.knowledgeChunk.deleteMany({
      where: { documentId: document.id, tenantId },
    });

    // Split content
    const chunkTexts = splitTextIntoChunks(document.content, {
      maxChunkSize: 600,
      chunkOverlap: 100,
    });

    // Generate embeddings
    const embeddings = await generateBatchEmbeddings(chunkTexts);

    // Batch insert chunks
    await prisma.$transaction(
      chunkTexts.map((text, idx) =>
        prisma.knowledgeChunk.create({
          data: {
            tenantId,
            documentId: document.id,
            chunkIndex: idx,
            content: text,
            tokenCount: Math.ceil(text.length / 4),
            embedding: embeddings[idx],
          },
        })
      )
    );

    return await prisma.knowledgeDocument.update({
      where: { id: document.id },
      data: {
        status: "READY",
        chunkCount: chunkTexts.length,
        errorMessage: null,
      },
    });
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    await prisma.knowledgeDocument.update({
      where: { id: document.id },
      data: {
        status: "FAILED",
        errorMessage: errorMsg.slice(0, 500),
      },
    });
    throw err;
  }
}

/**
 * Deletes a knowledge document and cleans up all associated chunks and embeddings.
 */
export async function deleteKnowledgeDocument(
  userId: string,
  slug: string,
  documentId: string
) {
  const context = await assertTenantAccess(userId, slug, [
    TenantRole.OWNER,
    TenantRole.ADMIN,
  ]);
  const tenantId = context.tenant.id;

  const document = await prisma.knowledgeDocument.findFirst({
    where: { id: documentId, tenantId },
  });

  if (!document) {
    throw new Error("Document not found or access denied");
  }

  // Delete chunks first (or cascade via relation)
  await prisma.knowledgeChunk.deleteMany({
    where: { documentId: document.id, tenantId },
  });

  await prisma.knowledgeDocument.delete({
    where: { id: document.id },
  });

  return { success: true };
}

/**
 * Lists all knowledge documents for a workspace.
 */
export async function listKnowledgeDocuments(
  userId: string,
  slug: string,
  documentType?: KnowledgeDocumentType
) {
  const context = await assertTenantAccess(userId, slug);
  const tenantId = context.tenant.id;

  return await prisma.knowledgeDocument.findMany({
    where: {
      tenantId,
      ...(documentType ? { documentType } : {}),
    },
    orderBy: { createdAt: "desc" },
    include: {
      _count: {
        select: { chunks: true },
      },
    },
  });
}

/**
 * Retrieves details for a specific knowledge document and its chunks.
 */
export async function getKnowledgeDocument(
  userId: string,
  slug: string,
  documentId: string
) {
  const context = await assertTenantAccess(userId, slug);
  const tenantId = context.tenant.id;

  const doc = await prisma.knowledgeDocument.findFirst({
    where: { id: documentId, tenantId },
    include: {
      chunks: {
        orderBy: { chunkIndex: "asc" },
        select: {
          id: true,
          chunkIndex: true,
          content: true,
          tokenCount: true,
          createdAt: true,
        },
      },
    },
  });

  if (!doc) {
    throw new Error("Knowledge document not found");
  }

  return doc;
}
