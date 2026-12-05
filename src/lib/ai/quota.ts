import { prisma } from "@/lib/prisma";

export const AI_PLAN_REPLY_LIMITS: Record<string, number> = {
  STARTER: 1000,
  GROWTH: 3000,
  PRO: 8000,
  BUSINESS: 20000,
};

export interface WorkspaceQuotaStatus {
  planTier: string;
  limit: number;
  used: number;
  remaining: number;
  exhausted: boolean;
  periodStart: Date;
  periodEnd: Date;
}

export function getCurrentBillingPeriod(now: Date = new Date()): {
  periodStart: Date;
  periodEnd: Date;
} {
  const periodStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0));
  const periodEnd = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0, 23, 59, 59, 999)
  );
  return { periodStart, periodEnd };
}

export function resolvePlanLimit(planTier?: string | null, overrideLimit?: number | null): number {
  if (typeof overrideLimit === "number" && overrideLimit >= 0) {
    return overrideLimit;
  }
  const normalized = (planTier || "STARTER").toUpperCase();
  return AI_PLAN_REPLY_LIMITS[normalized] ?? AI_PLAN_REPLY_LIMITS.STARTER;
}

export function estimateGeminiCostUsd(
  model: string,
  promptTokens: number,
  completionTokens: number
): number {
  // Approximate standard Gemini Flash pricing per 1M tokens
  const isPro = model.toLowerCase().includes("pro");
  const inputPerMillion = isPro ? 1.25 : 0.15;
  const outputPerMillion = isPro ? 5.0 : 0.6;
  const cost =
    (Math.max(0, promptTokens) / 1_000_000) * inputPerMillion +
    (Math.max(0, completionTokens) / 1_000_000) * outputPerMillion;
  return Number(cost.toFixed(6));
}

/**
 * Computes monthly AI reply quota status for a workspace.
 * Counts only completed AI-generated replies (`isCompletedReply = true`, `status = SUCCESS`).
 */
export async function getWorkspaceMonthlyQuotaStatus(
  tenantId: string,
  now: Date = new Date()
): Promise<WorkspaceQuotaStatus> {
  const { periodStart, periodEnd } = getCurrentBillingPeriod(now);

  const [settings, used] = await Promise.all([
    prisma.workspaceAISettings.findUnique({
      where: { tenantId },
      select: { planTier: true, monthlyReplyLimit: true },
    }),
    prisma.aIUsageLog.count({
      where: {
        tenantId,
        isCompletedReply: true,
        status: "SUCCESS",
        createdAt: {
          gte: periodStart,
          lte: periodEnd,
        },
      },
    }),
  ]);

  const planTier = (settings?.planTier || "STARTER").toUpperCase();
  const limit = resolvePlanLimit(planTier, settings?.monthlyReplyLimit);
  const remaining = Math.max(0, limit - used);

  return {
    planTier,
    limit,
    used,
    remaining,
    exhausted: used >= limit,
    periodStart,
    periodEnd,
  };
}
