import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requireDashboardShellContext } from "@/lib/tenant/shell-context";
import { getWorkspaceLanguageAnalytics } from "@/lib/ai/language/language-analytics";
import { AppShell } from "@/components/dashboard/app-shell";
import { Badge, Card, PageHeader } from "@/components/ui/design-system";
import { SalesPerformanceChart } from "@/components/dashboard/sales-chart";

export const instant = false;

function getAnalyticsWindowStart(days: number): Date {
  const since = new Date(Date.now() - (days - 1) * 24 * 60 * 60 * 1000);
  since.setHours(0, 0, 0, 0);
  return since;
}

export default async function AnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{ workspace?: string; range?: string }>;
}) {
  const { workspace: wsParam, range = "30d" } = await searchParams;
  const { user, workspaces, currentWorkspace } = await requireDashboardShellContext(wsParam);

  const days = range === "7d" ? 7 : range === "90d" ? 90 : 30;
  const sinceDate = getAnalyticsWindowStart(days);

  const [orders, conversations, aiCount, topProducts, languageAnalytics] = await Promise.all([
    prisma.order.findMany({
      where: { tenantId: currentWorkspace.id, createdAt: { gte: sinceDate } },
      select: { orderStatus: true, paymentStatus: true, totalAmount: true, createdAt: true },
      orderBy: { createdAt: "asc" },
    }),
    prisma.conversation.findMany({
      where: { tenantId: currentWorkspace.id },
      select: { controlMode: true, unreadCount: true },
    }),
    prisma.aIUsageLog.count({
      where: { tenantId: currentWorkspace.id, status: "SUCCESS", createdAt: { gte: sinceDate } },
    }),
    prisma.orderItem.groupBy({
      by: ["productNameSnapshot"],
      where: {
        tenantId: currentWorkspace.id,
        order: { orderStatus: { notIn: ["CANCELLED", "REJECTED"] }, createdAt: { gte: sinceDate } },
      },
      _sum: { quantity: true, lineTotal: true },
      orderBy: { _sum: { lineTotal: "desc" } },
      take: 6,
    }),
    getWorkspaceLanguageAnalytics(currentWorkspace.id),
  ]);

  const dailyMap = new Map<string, { date: string; revenue: number; orders: number }>();
  let totalRevenue = 0;
  let paidOrders = 0;

  for (const ord of orders) {
    const key = ord.createdAt.toISOString().slice(0, 10);
    const pt = dailyMap.get(key) || { date: key, revenue: 0, orders: 0 };
    pt.orders += 1;
    const countable =
      ord.orderStatus !== "CANCELLED" &&
      ord.orderStatus !== "REJECTED" &&
      (ord.paymentStatus === "PAID" || ord.paymentStatus === "PARTIALLY_REFUNDED");
    if (countable) {
      const amt = Number(ord.totalAmount);
      pt.revenue += amt;
      totalRevenue += amt;
      paidOrders++;
    }
    dailyMap.set(key, pt);
  }

  const aov = paidOrders > 0 ? totalRevenue / paidOrders : 0;
  const conversionRate =
    conversations.length > 0 ? ((orders.length / conversations.length) * 100).toFixed(1) : "0.0";

  return (
    <AppShell
      workspaces={workspaces}
      currentWorkspace={currentWorkspace}
      user={user}
      pageTitle="Analytics"
    >
      <div className="space-y-6">
        <PageHeader
          title="Analytics"
          description={`Performance overview for ${currentWorkspace.name} (Last ${days} days)`}
          actions={
            <div className="inline-flex rounded-lg border border-[var(--ip-border)] bg-[var(--ip-surface)] p-0.5 text-xs">
              {(["7d", "30d", "90d"] as const).map((r) => (
                <Link
                  key={r}
                  href={`/dashboard/analytics?workspace=${encodeURIComponent(currentWorkspace.slug)}&range=${r}`}
                  className={`px-2.5 py-1 rounded-md font-medium ${
                    range === r
                      ? "bg-[var(--ip-lavender)] text-[#833AB4]"
                      : "text-[var(--ip-text-secondary)] hover:text-[var(--ip-text)]"
                  }`}
                >
                  {r.toUpperCase()}
                </Link>
              ))}
            </div>
          }
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card className="p-4">
            <p className="text-xs text-[var(--ip-text-secondary)]">Revenue ({days}d)</p>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-[var(--ip-text)]">
              ₹{totalRevenue.toLocaleString("en-IN")}
            </p>
          </Card>
          <Card className="p-4">
            <p className="text-xs text-[var(--ip-text-secondary)]">Avg. Order Value</p>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-[var(--ip-text)]">
              ₹{Math.round(aov).toLocaleString("en-IN")}
            </p>
          </Card>
          <Card className="p-4">
            <p className="text-xs text-[var(--ip-text-secondary)]">Conversion Rate</p>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-[var(--ip-text)]">
              {conversionRate}%
            </p>
          </Card>
          <Card className="p-4">
            <p className="text-xs text-[var(--ip-text-secondary)]">AI Replies ({days}d)</p>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-[#833AB4]">
              {aiCount.toLocaleString()}
            </p>
          </Card>
        </div>

        <Card className="p-5">
          <SalesPerformanceChart data={Array.from(dailyMap.values())} />
        </Card>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card className="p-5">
            <h3 className="text-sm font-semibold text-[var(--ip-text)] mb-4">Product Performance</h3>
            {topProducts.length === 0 ? (
              <p className="text-xs text-[var(--ip-text-muted)] py-6 text-center">
                No product sales in this period.
              </p>
            ) : (
              <div className="divide-y divide-[var(--ip-divider)]">
                {topProducts.map((p) => (
                  <div key={p.productNameSnapshot} className="flex items-center justify-between py-2.5 text-xs">
                    <span className="font-medium text-[var(--ip-text)] truncate pr-3">
                      {p.productNameSnapshot}
                    </span>
                    <span className="tabular-nums text-[var(--ip-text-secondary)]">
                      {p._sum.quantity || 0} units • ₹{Number(p._sum.lineTotal || 0).toLocaleString("en-IN")}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-[var(--ip-text)]">Language Distribution</h3>
              <Badge variant="ai">{languageAnalytics.totalEnquiries} conversations</Badge>
            </div>
            {languageAnalytics.breakdown.length === 0 ? (
              <p className="text-xs text-[var(--ip-text-muted)] py-6 text-center">
                No customer enquiries recorded yet.
              </p>
            ) : (
              <div className="divide-y divide-[var(--ip-divider)]">
                {languageAnalytics.breakdown.slice(0, 6).map((lang) => (
                  <div key={lang.languageCode} className="flex items-center justify-between py-2.5 text-xs">
                    <span className="font-medium text-[var(--ip-text)]">
                      {lang.languageName} ({lang.nativeName})
                    </span>
                    <span className="tabular-nums text-[var(--ip-text-secondary)]">
                      {lang.count} ({Math.round(lang.percentage)}%)
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
