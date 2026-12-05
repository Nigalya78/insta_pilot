import { NextResponse } from "next/server";
import { processDueAIAutoReplyJobs } from "@/lib/ai/auto-reply-worker";
import { logger } from "@/lib/logger";

export const maxDuration = 60;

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
    const stats = await processDueAIAutoReplyJobs({ batchSize: 20 });
    const durationMs = Date.now() - startTime;

    logger.logCronMetric({
      jobName: "ai_auto_reply_worker",
      checkedCount: stats.checkedCount,
      processedCount: stats.completedCount + stats.draftCount,
      durationMs,
      errorsCount: stats.failedCount,
    });

    return NextResponse.json({
      success: true,
      timestamp: new Date().toISOString(),
      durationMs,
      ...stats,
    });
  } catch (error) {
    logger.error("Cron AI auto-reply runner failed", {}, error);
    return NextResponse.json(
      { error: "Internal server error during AI auto-reply sweep" },
      { status: 500 }
    );
  }
}
