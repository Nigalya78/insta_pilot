import { auth } from "@/auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import { assertTenantAccess, TenantAccessDeniedError } from "@/lib/tenant/context";
import { getUserWorkspaceOptions } from "@/lib/tenant/service";
import { prisma } from "@/lib/prisma";
import { getWorkspaceMonthlyQuotaStatus } from "@/lib/ai/quota";
import { AppShell } from "@/components/dashboard/app-shell";
import { Badge, Card, PageHeader } from "@/components/ui/design-system";
import { SalesPerformanceChart } from "@/components/dashboard/sales-chart";

export const instant = false;

function getWindowStart(days: number): Date {
  const since = new Date(Date.now() - (days - 1) * 24 * 60 * 60 * 1000);
  since.setHours(0, 0, 0, 0);
  return since;
}

export default async function WorkspaceDashboardPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ range?: string }>;
}) {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/login");
  }

  const { slug } = await params;
  const { range = "14d" } = await searchParams;

  let tenantContext;
  let allWorkspaces;
  try {
    [tenantContext, allWorkspaces] = await Promise.all([
      assertTenantAccess(session.user.id, slug),
      getUserWorkspaceOptions(session.user.id),
    ]);
  } catch (error) {
    if (error instanceof TenantAccessDeniedError) {
      redirect("/dashboard?error=access_denied");
    }
    redirect("/dashboard");
  }

  const workspace = tenantContext.tenant;
  const currentRole = tenantContext.role;
  const days = range === "30d" ? 30 : range === "7d" ? 7 : 14;
  const sinceDate = getWindowStart(days);

  const [
    totalConversations,
    unreadConversations,
    recentConversations,
    ordersInRange,
    recentOrders,
    topOrderItems,
    activeAlerts,
    instagramAccounts,
    aiStats,
    pendingApprovals,
    failedAiJobs,
    quota,
    businessProfile,
  ] = await Promise.all([
    prisma.conversation.count({ where: { tenantId: workspace.id } }),
    prisma.conversation.count({ where: { tenantId: workspace.id, unreadCount: { gt: 0 } } }),
    prisma.conversation.findMany({
      where: { tenantId: workspace.id },
      orderBy: { lastMessageAt: "desc" },
      take: 5,
      select: {
        id: true,
        participantName: true,
        participantUsername: true,
        controlMode: true,
        unreadCount: true,
        lastMessageAt: true,
      },
    }),
    prisma.order.findMany({
      where: { tenantId: workspace.id, createdAt: { gte: sinceDate } },
      select: {
        id: true,
        orderStatus: true,
        paymentStatus: true,
        totalAmount: true,
        createdAt: true,
      },
      orderBy: { createdAt: "asc" },
    }),
    prisma.order.findMany({
      where: { tenantId: workspace.id },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: {
        id: true,
        orderNumber: true,
        orderStatus: true,
        paymentStatus: true,
        totalAmount: true,
        createdAt: true,
        customer: { select: { name: true } },
      },
    }),
    prisma.orderItem.groupBy({
      by: ["productNameSnapshot"],
      where: {
        tenantId: workspace.id,
        order: { orderStatus: { notIn: ["CANCELLED", "REJECTED"] } },
      },
      _sum: { quantity: true, lineTotal: true },
      orderBy: { _sum: { quantity: "desc" } },
      take: 5,
    }),
    prisma.inventoryAlert.findMany({
      where: { tenantId: workspace.id, status: "ACTIVE" },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: { id: true, alertType: true, message: true },
    }),
    prisma.instagramAccount.findMany({
      where: { tenantId: workspace.id },
      select: { id: true, username: true, status: true },
    }),
    prisma.aIUsageLog.groupBy({
      by: ["responseType"],
      where: { tenantId: workspace.id, status: "SUCCESS" },
      _count: { id: true },
    }),
    prisma.aIAutoReplyJob.count({
      where: { tenantId: workspace.id, status: "APPROVAL_DRAFT" },
    }),
    prisma.aIAutoReplyJob.count({
      where: { tenantId: workspace.id, status: "FAILED" },
    }),
    getWorkspaceMonthlyQuotaStatus(workspace.id),
    prisma.businessProfile.findUnique({
      where: { tenantId: workspace.id },
      select: { currency: true },
    }),
  ]);

  const currency = businessProfile?.currency || "INR";

  // Aggregate daily chart points & KPI totals from real orders
  const dailyMap = new Map<string, { date: string; revenue: number; orders: number }>();
  let totalRevenue = 0;
  for (const ord of ordersInRange) {
    const key = ord.createdAt.toISOString().slice(0, 10);
    const point = dailyMap.get(key) || { date: key, revenue: 0, orders: 0 };
    point.orders += 1;
    const isPaid =
      ord.orderStatus !== "CANCELLED" &&
      ord.orderStatus !== "REJECTED" &&
      (ord.paymentStatus === "PAID" || ord.paymentStatus === "PARTIALLY_REFUNDED");
    if (isPaid) {
      const amt = Number(ord.totalAmount);
      point.revenue += amt;
      totalRevenue += amt;
    }
    dailyMap.set(key, point);
  }
  const salesSeries = Array.from(dailyMap.values());

  const totalOrdersCount = ordersInRange.length;
  const conversionRate =
    totalConversations > 0
      ? ((totalOrdersCount / totalConversations) * 100).toFixed(1)
      : "0.0";

  const handoffCount =
    aiStats.find((s) => s.responseType === "HUMAN_HANDOFF")?._count.id || 0;
  const totalAiReplies = aiStats.reduce((sum, s) => sum + s._count.id, 0);
  const connectedIg = instagramAccounts.find((a) => a.status === "CONNECTED");

  return (
    <AppShell
      workspaces={allWorkspaces}
      currentWorkspace={{ name: workspace.name, slug: workspace.slug, role: currentRole }}
      user={{ name: session.user.name, email: session.user.email }}
      pageTitle="Overview"
      unreadInboxCount={unreadConversations}
    >
      <div className="space-y-6">
        <PageHeader
          title={workspace.name}
          description={`Welcome back, ${session.user.name || "Seller"} • /${workspace.slug}`}
          actions={
            <>
              <div className="inline-flex rounded-lg border border-[var(--ip-border)] bg-[var(--ip-surface)] p-0.5 text-xs">
                {(["7d", "14d", "30d"] as const).map((r) => (
                  <Link
                    key={r}
                    href={`/dashboard/${workspace.slug}?range=${r}`}
                    className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                      range === r
                        ? "bg-[var(--ip-lavender)] text-[#833AB4]"
                        : "text-[var(--ip-text-secondary)] hover:text-[var(--ip-text)]"
                    }`}
                  >
                    {r.toUpperCase()}
                  </Link>
                ))}
              </div>
              <Link
                href={`/dashboard/settings/instagram?workspace=${encodeURIComponent(workspace.slug)}`}
                className="inline-flex items-center"
              >
                <Badge variant={connectedIg ? "success" : "warning"}>
                  {connectedIg ? `IG @${connectedIg.username} Connected` : "Connect Instagram API"}
                </Badge>
              </Link>
              <Link
                href={`/dashboard/billing?workspace=${encodeURIComponent(workspace.slug)}`}
                className="h-8 px-3 rounded-lg bg-[#833AB4] hover:bg-[#712F9D] text-white text-xs font-medium inline-flex items-center transition-colors shadow-xs"
              >
                Subscription Plans
              </Link>
            </>
          }
        />

        {/* KPI Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <Card className="p-4">
            <p className="text-xs font-medium text-[var(--ip-text-secondary)]">Total Conversations</p>
            <p className="mt-2 text-2xl font-semibold text-[var(--ip-text)] tabular-nums">
              {totalConversations.toLocaleString()}
            </p>
            <p className="mt-1 text-[11px] text-[var(--ip-text-muted)]">
              {unreadConversations} unread
            </p>
          </Card>

          <Card className="p-4">
            <p className="text-xs font-medium text-[var(--ip-text-secondary)]">AI Replies</p>
            <p className="mt-2 text-2xl font-semibold text-[#833AB4] dark:text-[#D8B4FE] tabular-nums">
              {totalAiReplies.toLocaleString()}
            </p>
            <p className="mt-1 text-[11px] text-[var(--ip-text-muted)]">
              {quota.remaining.toLocaleString()} monthly quota left
            </p>
          </Card>

          <Card className="p-4">
            <p className="text-xs font-medium text-[var(--ip-text-secondary)]">Orders ({days}d)</p>
            <p className="mt-2 text-2xl font-semibold text-[var(--ip-text)] tabular-nums">
              {totalOrdersCount.toLocaleString()}
            </p>
            <p className="mt-1 text-[11px] text-[var(--ip-text-muted)]">Last {days} days</p>
          </Card>

          <Card className="p-4">
            <p className="text-xs font-medium text-[var(--ip-text-secondary)]">Revenue ({days}d)</p>
            <p className="mt-2 text-2xl font-semibold text-[var(--ip-text)] tabular-nums">
              ₹{totalRevenue.toLocaleString("en-IN")}
            </p>
            <p className="mt-1 text-[11px] text-[var(--ip-text-muted)]">Paid &amp; active</p>
          </Card>

          <Card className="p-4">
            <p className="text-xs font-medium text-[var(--ip-text-secondary)]">Conversion Rate</p>
            <p className="mt-2 text-2xl font-semibold text-[var(--ip-text)] tabular-nums">
              {conversionRate}%
            </p>
            <p className="mt-1 text-[11px] text-[var(--ip-text-muted)]">Orders / conversations</p>
          </Card>
        </div>

        {/* Chart + AI Automation Activity */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Card className="p-5 lg:col-span-2">
            <SalesPerformanceChart data={salesSeries} currency={currency} />
          </Card>

          <Card className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[var(--ip-text)]">
                AI Automation Activity
              </h3>
              <Link
                href="/dashboard/settings/ai"
                className="text-xs font-medium text-[#833AB4] hover:underline"
              >
                Control Centre →
              </Link>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between py-1.5 border-b border-[var(--ip-divider)]">
                <span className="text-[var(--ip-text-secondary)]">AI replies generated</span>
                <span className="font-semibold tabular-nums text-[var(--ip-text)]">{totalAiReplies}</span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-[var(--ip-divider)]">
                <span className="text-[var(--ip-text-secondary)]">Human handoffs</span>
                <span className="font-semibold tabular-nums text-[var(--ip-text)]">{handoffCount}</span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-[var(--ip-divider)]">
                <span className="text-[var(--ip-text-secondary)]">Pending approvals</span>
                <Badge variant={pendingApprovals > 0 ? "ai" : "default"}>{pendingApprovals}</Badge>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-[var(--ip-divider)]">
                <span className="text-[var(--ip-text-secondary)]">Failed AI executions</span>
                <Badge variant={failedAiJobs > 0 ? "error" : "default"}>{failedAiJobs}</Badge>
              </div>
              <div className="flex items-center justify-between pt-1">
                <span className="text-[var(--ip-text-secondary)]">Monthly quota ({quota.planTier})</span>
                <Link
                  href={`/dashboard/billing?workspace=${encodeURIComponent(workspace.slug)}`}
                  className="font-semibold tabular-nums text-[#833AB4] hover:underline"
                >
                  {quota.used} / {quota.limit}
                </Link>
              </div>
            </div>

            <div className="pt-2">
              <Link
                href={`/dashboard/billing?workspace=${encodeURIComponent(workspace.slug)}`}
                className="w-full h-9 rounded-lg border border-[var(--ip-border)] bg-[var(--ip-bg-secondary)] hover:bg-[var(--ip-lavender)] text-xs font-medium text-[#833AB4] inline-flex items-center justify-center transition-colors"
              >
                Manage Subscription &amp; Plans →
              </Link>
            </div>
          </Card>
        </div>

        {/* Recent Conversations, Recent Orders, Top Products & Inventory Alerts */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card className="p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-[var(--ip-text)]">Recent Conversations</h3>
              <Link href="/dashboard/inbox" className="text-xs font-medium text-[#833AB4] hover:underline">
                Open Inbox →
              </Link>
            </div>
            {recentConversations.length === 0 ? (
              <p className="text-xs text-[var(--ip-text-muted)] py-6 text-center">
                No conversations yet.
              </p>
            ) : (
              <div className="divide-y divide-[var(--ip-divider)]">
                {recentConversations.map((c) => (
                  <Link
                    key={c.id}
                    href="/dashboard/inbox"
                    className="flex items-center justify-between py-2.5 hover:bg-[var(--ip-bg-secondary)] px-2 -mx-2 rounded-lg transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[var(--ip-text)] truncate">
                        {c.participantName || (c.participantUsername ? `@${c.participantUsername}` : "Instagram Customer")}
                      </p>
                      <p className="text-[11px] text-[var(--ip-text-muted)]">
                        {new Date(c.lastMessageAt).toLocaleDateString("en-IN")}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={c.controlMode === "AI_ACTIVE" ? "ai" : "default"}>
                        {c.controlMode.replace("_", " ")}
                      </Badge>
                      {c.unreadCount > 0 && (
                        <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded-full bg-[#E1306C] text-white">
                          {c.unreadCount}
                        </span>
                      )}
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </Card>

          <Card className="p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-[var(--ip-text)]">Recent Orders</h3>
              <Link
                href={`/dashboard/orders?workspace=${encodeURIComponent(workspace.slug)}`}
                className="text-xs font-medium text-[#833AB4] hover:underline"
              >
                View All →
              </Link>
            </div>
            {recentOrders.length === 0 ? (
              <p className="text-xs text-[var(--ip-text-muted)] py-6 text-center">
                No orders recorded yet.
              </p>
            ) : (
              <div className="divide-y divide-[var(--ip-divider)]">
                {recentOrders.map((o) => (
                  <Link
                    key={o.id}
                    href={`/dashboard/orders/${o.id}`}
                    className="flex items-center justify-between py-2.5 hover:bg-[var(--ip-bg-secondary)] px-2 -mx-2 rounded-lg transition-colors"
                  >
                    <div>
                      <p className="text-xs font-medium text-[var(--ip-text)]">{o.orderNumber}</p>
                      <p className="text-[11px] text-[var(--ip-text-muted)]">
                        {o.customer?.name || "Customer"}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs font-semibold tabular-nums text-[var(--ip-text)]">
                        ₹{Number(o.totalAmount).toLocaleString("en-IN")}
                      </p>
                      <p className="text-[11px] text-[var(--ip-text-muted)]">{o.orderStatus}</p>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </Card>

          <Card className="p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-[var(--ip-text)]">Top-Selling Products</h3>
              <Link
                href={`/dashboard/products?workspace=${encodeURIComponent(workspace.slug)}`}
                className="text-xs font-medium text-[#833AB4] hover:underline"
              >
                Catalogue →
              </Link>
            </div>
            {topOrderItems.length === 0 ? (
              <p className="text-xs text-[var(--ip-text-muted)] py-6 text-center">
                No product sales recorded yet.
              </p>
            ) : (
              <div className="divide-y divide-[var(--ip-divider)]">
                {topOrderItems.map((item) => (
                  <div key={item.productNameSnapshot} className="flex items-center justify-between py-2.5 text-xs">
                    <span className="font-medium text-[var(--ip-text)] truncate pr-4">
                      {item.productNameSnapshot}
                    </span>
                    <span className="text-[var(--ip-text-secondary)] tabular-nums shrink-0">
                      {item._sum.quantity || 0} sold • ₹{Number(item._sum.lineTotal || 0).toLocaleString("en-IN")}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-[var(--ip-text)]">Inventory Alerts</h3>
              <Link
                href={`/dashboard/inventory?workspace=${encodeURIComponent(workspace.slug)}`}
                className="text-xs font-medium text-[#833AB4] hover:underline"
              >
                Manage Stock →
              </Link>
            </div>
            {activeAlerts.length === 0 ? (
              <p className="text-xs text-[var(--ip-text-muted)] py-6 text-center">
                All tracked SKUs are healthy.
              </p>
            ) : (
              <div className="space-y-2">
                {activeAlerts.map((alert) => (
                  <div
                    key={alert.id}
                    className="flex items-center justify-between p-2.5 rounded-lg bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)] text-xs"
                  >
                    <span className="text-[var(--ip-text)] truncate pr-3">{alert.message}</span>
                    <Badge variant={alert.alertType === "OUT_OF_STOCK" ? "error" : "warning"}>
                      {alert.alertType.replace(/_/g, " ")}
                    </Badge>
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
