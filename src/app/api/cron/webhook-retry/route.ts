import { NextResponse } from "next/server";
import { processPendingWebhookEvents } from "@/lib/instagram/message-sync";
import { logger } from "@/lib/logger";

export const maxDuration = 60; // 60 seconds maximum execution for serverless cron

/**
 * Authorization Guard for Production Cron Execution
 * Supports standard Vercel Cron Authorization header:
 * Authorization: Bearer <CRON_SECRET>
 */
function verifyCronAuthorization(req: Request): boolean {
  const cronSecret = process.env.CRON_SECRET;

  if (process.env.NODE_ENV === "production" || cronSecret) {
    const authHeader = req.headers.get("authorization");
    if (!authHeader || !cronSecret) {
      return false;
    }
    const token = authHeader.replace(/^Bearer\s+/i, "").trim();
    return token === cronSecret;
  }

  // Non-production without CRON_SECRET configured: allow manual dev testing
  return true;
}

export async function GET(req: Request) {
  if (!verifyCronAuthorization(req)) {
    return NextResponse.json(
      { error: "Unauthorized: Invalid or missing CRON_SECRET bearer token" },
      { status: 401 }
    );
  }

  const startTime = Date.now();
  try {
    const result = await processPendingWebhookEvents({ batchSize: 25 });
    const durationMs = Date.now() - startTime;

    logger.logCronMetric({
      jobName: "webhook_retry_reconciliation",
      checkedCount: result.processedCount + result.failedCount + result.skippedCount,
      processedCount: result.processedCount,
      durationMs,
      errorsCount: result.failedCount,
    });

    return NextResponse.json({
      success: true,
      timestamp: new Date().toISOString(),
      processedCount: result.processedCount,
      failedCount: result.failedCount,
      skippedCount: result.skippedCount,
      durationMs,
    });
  } catch (error) {
    logger.error("Cron webhook retry runner failed", {}, error);
    return NextResponse.json(
      { error: "Internal server error during webhook reconciliation sweep" },
      { status: 500 }
    );
  }
}

