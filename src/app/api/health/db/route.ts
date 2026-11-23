import { NextResponse } from "next/server";
import { checkDatabaseConnection } from "@/lib/db-health";

export async function GET() {
  const health = await checkDatabaseConnection();

  if (!health.ok) {
    return NextResponse.json(
      {
        status: "unhealthy",
        database: "disconnected",
        latencyMs: health.latencyMs,
        timestamp: health.timestamp,
        error: process.env.NODE_ENV === "development" ? health.error : "Database unavailable",
      },
      { status: 503 }
    );
  }

  return NextResponse.json(
    {
      status: "healthy",
      database: "connected",
      latencyMs: health.latencyMs,
      timestamp: health.timestamp,
    },
    { status: 200 }
  );
}
