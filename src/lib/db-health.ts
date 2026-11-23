import { prisma } from "./prisma";

export interface DatabaseHealthResult {
  ok: boolean;
  latencyMs: number;
  timestamp: string;
  error?: string;
}

/**
 * Performs a lightweight health check query (`SELECT 1;`) against the database.
 * Measures round-trip query latency and catches connection failures without exposing credentials.
 */
export async function checkDatabaseConnection(): Promise<DatabaseHealthResult> {
  const start = performance.now();
  try {
    await prisma.$queryRaw`SELECT 1`;
    const latencyMs = Math.round((performance.now() - start) * 100) / 100;
    return {
      ok: true,
      latencyMs,
      timestamp: new Date().toISOString(),
    };
  } catch (error) {
    const latencyMs = Math.round((performance.now() - start) * 100) / 100;
    const errorMessage =
      error instanceof Error ? error.message : "Database connection failed";
    return {
      ok: false,
      latencyMs,
      timestamp: new Date().toISOString(),
      error: errorMessage,
    };
  }
}

