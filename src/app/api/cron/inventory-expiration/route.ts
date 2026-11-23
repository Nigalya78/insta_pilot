import { NextResponse } from "next/server";
import { processReservationExpirations } from "@/lib/inventory/expiration-worker";

export const maxDuration = 60; // 60 seconds maximum execution for serverless cron

/**
 * Authorization Guard for Production Cron Execution
 * Supports standard Vercel Cron Authorization header:
 * Authorization: Bearer <CRON_SECRET>
 */
function verifyCronAuthorization(req: Request): boolean {
  const cronSecret = process.env.CRON_SECRET;

  // In production, CRON_SECRET is strictly required
  if (process.env.NODE_ENV === "production" || cronSecret) {
    const authHeader = req.headers.get("authorization");
    if (!authHeader || !cronSecret) {
      return false;
    }
    const token = authHeader.replace(/^Bearer\s+/i, "").trim();
    return token === cronSecret;
  }

  // In non-production without CRON_SECRET configured, allow manual dev testing
  return true;
}

async function handleExpirationExecution(req: Request) {
  if (!verifyCronAuthorization(req)) {
    return NextResponse.json(
      { error: "Unauthorized: Invalid or missing CRON_SECRET bearer token" },
      { status: 401 }
    );
  }

  try {
    const result = await processReservationExpirations({
      batchSize: 50,
      maxBatches: 20, // Processes up to 1,000 reservations per cron invocation
    });

    return NextResponse.json({
      success: true,
      timestamp: new Date().toISOString(),
      checkedCount: result.checkedCount,
      expiredCount: result.expiredCount,
      skippedCount: result.skippedCount,
      batchesProcessed: result.batchesProcessed,
      hasMore: result.hasMore,
      durationMs: result.durationMs,
      errorsCount: result.errors.length,
    });
  } catch (error) {
    console.error("Cron inventory expiration runner error:", error);
    return NextResponse.json(
      {
        error: "Internal server error during reservation expiration sweep",
        durationMs: 0,
      },
      { status: 500 }
    );
  }
}

/**
 * Vercel Cron calls endpoints via GET by default
 */
export async function GET(req: Request) {
  return handleExpirationExecution(req);
}

/**
 * Also support POST for webhook-based triggers (e.g. GitHub Actions, QStash, Cloudflare)
 */
export async function POST(req: Request) {
  return handleExpirationExecution(req);
}

