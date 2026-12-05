"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Badge, Button, Card, PageHeader } from "@/components/ui/design-system";

export interface BillingQuotaState {
  planTier: string;
  limit: number;
  used: number;
  remaining: number;
  exhausted: boolean;
  periodStart: string;
  periodEnd: string;
}

const PLANS = [
  {
    key: "STARTER",
    name: "Starter",
    replies: 1000,
    priceLabel: "Included",
    desc: "For new Instagram boutiques automating daily DMs.",
  },
  {
    key: "GROWTH",
    name: "Growth",
    replies: 3000,
    priceLabel: "₹1,499/mo",
    desc: "For growing D2C brands with steady order volume.",
  },
  {
    key: "PRO",
    name: "Pro",
    replies: 8000,
    priceLabel: "₹3,499/mo",
    desc: "For high-volume sellers with multi-agent handoffs.",
  },
  {
    key: "BUSINESS",
    name: "Business",
    replies: 20000,
    priceLabel: "₹7,999/mo",
    desc: "For established brands running full-scale DM commerce.",
  },
];

export function BillingClient({
  slug,
  workspaceName,
  role,
  initialQuota,
  totalTokens,
  estimatedCostUsd,
}: {
  slug: string;
  workspaceName: string;
  role: string;
  initialQuota: BillingQuotaState;
  totalTokens: number;
  estimatedCostUsd: number;
}) {
  const router = useRouter();
  const [quota, setQuota] = useState<BillingQuotaState>(initialQuota);
  const [switchingPlan, setSwitchingPlan] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );

  const canManage = role === "OWNER" || role === "ADMIN";
  const pct = quota.limit > 0 ? Math.min(100, Math.round((quota.used / quota.limit) * 100)) : 0;

  const handleSelectPlan = async (planKey: string) => {
    if (!canManage || planKey === quota.planTier) return;
    setSwitchingPlan(planKey);
    setFeedback(null);

    try {
      const res = await fetch(`/api/workspaces/${encodeURIComponent(slug)}/ai/settings`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planTier: planKey }),
      });

      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "Failed to update plan." });
        return;
      }

      const usageRes = await fetch(`/api/workspaces/${encodeURIComponent(slug)}/ai/usage?limit=5`);
      if (usageRes.ok) {
        const usageData = await usageRes.json();
        if (usageData.quota) {
          setQuota(usageData.quota);
        }
      }

      setFeedback({
        type: "success",
        text: `Workspace plan updated to ${planKey}. Monthly AI reply allowance is now active.`,
      });
      router.refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Network error updating plan.",
      });
    } finally {
      setSwitchingPlan(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Billing & Subscription"
        description={`Manage your AI reply allowance for ${workspaceName}`}
        actions={<Badge variant="ai">Current Plan: {quota.planTier}</Badge>}
      />

      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-medium ${
            feedback.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-[#16A34A] dark:bg-emerald-950/30 dark:border-emerald-800/50 dark:text-emerald-300"
              : "bg-rose-50 border-rose-200 text-[#DC2626] dark:bg-rose-950/30 dark:border-rose-800/50 dark:text-rose-300"
          }`}
        >
          {feedback.text}
        </div>
      )}

      <Card className="p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[var(--ip-text)]">
              Monthly AI Reply Allowance
            </h2>
            <p className="text-xs text-[var(--ip-text-secondary)]">
              Billing cycle: {new Date(quota.periodStart).toLocaleDateString("en-IN")} –{" "}
              {new Date(quota.periodEnd).toLocaleDateString("en-IN")}
            </p>
          </div>
          <Badge variant={quota.exhausted ? "error" : "success"}>
            {quota.exhausted
              ? "Quota Exhausted"
              : `${quota.remaining.toLocaleString()} replies remaining`}
          </Badge>
        </div>

        <div className="w-full h-2.5 rounded-full bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)] overflow-hidden">
          <div className="h-full ip-brand-gradient transition-all" style={{ width: `${pct}%` }} />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-2">
          <div className="p-3.5 rounded-lg bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)]">
            <p className="text-xs text-[var(--ip-text-secondary)]">Used Replies</p>
            <p className="mt-1 text-xl font-semibold tabular-nums text-[var(--ip-text)]">
              {quota.used.toLocaleString()}
            </p>
          </div>
          <div className="p-3.5 rounded-lg bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)]">
            <p className="text-xs text-[var(--ip-text-secondary)]">Remaining Quota</p>
            <p className="mt-1 text-xl font-semibold tabular-nums text-[#833AB4]">
              {quota.remaining.toLocaleString()}
            </p>
          </div>
          <div className="p-3.5 rounded-lg bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)]">
            <p className="text-xs text-[var(--ip-text-secondary)]">Plan Limit</p>
            <p className="mt-1 text-xl font-semibold tabular-nums text-[var(--ip-text)]">
              {quota.limit.toLocaleString()} / mo
            </p>
          </div>
          <div className="p-3.5 rounded-lg bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)]">
            <p className="text-xs text-[var(--ip-text-secondary)]">Total AI Tokens</p>
            <p className="mt-1 text-xl font-semibold tabular-nums text-[var(--ip-text)]">
              {totalTokens.toLocaleString()}
            </p>
            <p className="text-[11px] text-[var(--ip-text-muted)]">
              Est. ${estimatedCostUsd.toFixed(4)}
            </p>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {PLANS.map((plan) => {
          const isCurrent = quota.planTier === plan.key;
          return (
            <Card
              key={plan.key}
              className={`p-5 flex flex-col justify-between ${
                isCurrent ? "border-[#833AB4] ring-1 ring-[#833AB4]/20" : ""
              }`}
            >
              <div>
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[var(--ip-text)]">{plan.name}</h3>
                  {isCurrent && <Badge variant="ai">Active</Badge>}
                </div>
                <p className="mt-2 text-2xl font-semibold tabular-nums text-[var(--ip-text)]">
                  {plan.replies.toLocaleString()}
                </p>
                <p className="text-[11px] text-[var(--ip-text-muted)]">
                  AI replies / month • {plan.priceLabel}
                </p>
                <p className="mt-3 text-xs text-[var(--ip-text-secondary)] leading-relaxed">
                  {plan.desc}
                </p>
              </div>

              <div className="mt-5 pt-3 border-t border-[var(--ip-divider)]">
                {isCurrent ? (
                  <Button variant="secondary" size="sm" disabled className="w-full">
                    Current Plan
                  </Button>
                ) : canManage ? (
                  <Button
                    variant="primary"
                    size="sm"
                    loading={switchingPlan === plan.key}
                    onClick={() => handleSelectPlan(plan.key)}
                    className="w-full"
                  >
                    Switch to {plan.name}
                  </Button>
                ) : (
                  <span className="text-[11px] text-[var(--ip-text-muted)]">
                    Only OWNER / ADMIN can change plan
                  </span>
                )}
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
