export interface ChunkingOptions {
  maxChunkSize?: number; // approx chars per chunk (default 600)
  chunkOverlap?: number; // overlap between consecutive chunks (default 100)
}

/**
 * Splits text into overlapping chunks, attempting to break on markdown headings,
 * paragraphs, or sentence boundaries where possible.
 */
export function splitTextIntoChunks(
  text: string,
  options?: ChunkingOptions
): string[] {
  const maxChunkSize = options?.maxChunkSize ?? 600;
  const chunkOverlap = options?.chunkOverlap ?? 100;

  if (!text || text.trim().length === 0) {
    return [];
  }

  const normalized = text.replace(/\r\n/g, "\n").trim();

  // If text is already shorter than maxChunkSize, return it as single chunk
  if (normalized.length <= maxChunkSize) {
    return [normalized];
  }

  // Split into natural segments (double newlines, single newlines, or sentences)
  const segments = normalized.split(/\n\s*\n/).flatMap((p) => {
    if (p.length <= maxChunkSize) return [p.trim()];
    // If paragraph is large, split by sentence endings
    return p.match(/[^.!?]+[.!?]+(\s|$)|[^.!?]+$/g) || [p];
  });

  const chunks: string[] = [];
  let currentChunk = "";

  for (const segment of segments) {
    const trimmed = segment.trim();
    if (!trimmed) continue;

    if (currentChunk.length + trimmed.length + 1 <= maxChunkSize) {
      currentChunk = currentChunk ? `${currentChunk}\n${trimmed}` : trimmed;
    } else {
      if (currentChunk) {
        chunks.push(currentChunk);
        // Retain overlap from end of current chunk
        const overlapStart = Math.max(0, currentChunk.length - chunkOverlap);
        const overlap = currentChunk.slice(overlapStart).trim();
        currentChunk = overlap ? `${overlap}\n${trimmed}` : trimmed;
      } else {
        // Individual segment is larger than maxChunkSize; break forcefully
        for (let i = 0; i < trimmed.length; i += maxChunkSize - chunkOverlap) {
          chunks.push(trimmed.slice(i, i + maxChunkSize).trim());
        }
        currentChunk = "";
      }
    }
  }

  if (currentChunk.trim().length > 0) {
    chunks.push(currentChunk.trim());
  }

  return chunks.filter((c) => c.length > 0);
}

