import { prisma } from "@/lib/prisma";
import { requireDashboardShellContext } from "@/lib/tenant/shell-context";
import { getWorkspaceMonthlyQuotaStatus } from "@/lib/ai/quota";
import { AppShell } from "@/components/dashboard/app-shell";
import { BillingClient } from "@/components/billing/billing-client";

export const instant = false;

export default async function BillingPage({
  searchParams,
}: {
  searchParams: Promise<{ workspace?: string }>;
}) {
  const { workspace: wsParam } = await searchParams;
  const { user, workspaces, currentWorkspace } = await requireDashboardShellContext(wsParam);

  const [quota, usageTotals] = await Promise.all([
    getWorkspaceMonthlyQuotaStatus(currentWorkspace.id),
    prisma.aIUsageLog.aggregate({
      where: { tenantId: currentWorkspace.id },
      _sum: { totalTokens: true, estimatedCostUsd: true },
    }),
  ]);

  return (
    <AppShell
      workspaces={workspaces}
      currentWorkspace={currentWorkspace}
      user={user}
      pageTitle="Billing & Subscription"
    >
      <BillingClient
        slug={currentWorkspace.slug}
        workspaceName={currentWorkspace.name}
        role={currentWorkspace.role}
        initialQuota={{
          ...quota,
          periodStart: quota.periodStart.toISOString(),
          periodEnd: quota.periodEnd.toISOString(),
        }}
        totalTokens={usageTotals._sum.totalTokens || 0}
        estimatedCostUsd={usageTotals._sum.estimatedCostUsd || 0}
      />
    </AppShell>
  );
}
