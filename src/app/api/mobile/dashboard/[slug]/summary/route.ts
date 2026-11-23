import { NextResponse } from "next/server";
import { resolveUserFromRequest } from "@/lib/auth/mobile-token";
import { assertTenantAccess } from "@/lib/tenant/context";
import { prisma } from "@/lib/prisma";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const userPayload = await resolveUserFromRequest(req);
    if (!userPayload) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { slug } = await params;
    const { tenant } = await assertTenantAccess(userPayload.id, slug);

    // Parallel aggregated queries for dashboard metrics
    const [
      totalOrders,
      pendingOrders,
      ordersAggregate,
      unreadConversations,
      lowStockCount,
      recentOrders,
      aiLogsCount,
      instagramAccount,
    ] = await Promise.all([
      // 1. Total Orders
      prisma.order.count({ where: { tenantId: tenant.id } }),

      // 2. Pending Orders
      prisma.order.count({
        where: {
          tenantId: tenant.id,
          orderStatus: { in: ["PENDING_APPROVAL", "PROCESSING", "READY_TO_SHIP"] },
        },
      }),

      // 3. Revenue sum (non-cancelled orders)
      prisma.order.aggregate({
        where: {
          tenantId: tenant.id,
          orderStatus: { notIn: ["CANCELLED"] },
          paymentStatus: { in: ["PAID", "PARTIALLY_REFUNDED"] },
        },
        _sum: { totalAmount: true },
      }),

      // 4. Unread conversations
      prisma.conversation.count({
        where: {
          tenantId: tenant.id,
          unreadCount: { gt: 0 },
        },
      }),

      // 5. Low-stock inventory alerts
      prisma.inventoryAlert.count({
        where: {
          tenantId: tenant.id,
          status: "ACTIVE",
        },
      }),

      // 6. Recent 5 orders
      prisma.order.findMany({
        where: { tenantId: tenant.id },
        take: 5,
        orderBy: { createdAt: "desc" },
        include: {
          customer: { select: { id: true, name: true } },
          items: { take: 2, select: { productNameSnapshot: true, quantity: true } },
        },
      }),

      // 7. AI usage logs in the past 7 days
      prisma.aIUsageLog.count({
        where: {
          tenantId: tenant.id,
          createdAt: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) },
        },
      }),

      // 8. Instagram account status
      prisma.instagramAccount.findFirst({
        where: { tenantId: tenant.id, status: "CONNECTED" },
        select: { id: true, username: true, displayName: true },
      }),
    ]);

    const formattedRecentOrders = recentOrders.map((ord) => ({
      id: ord.id,
      orderNumber: ord.orderNumber,
      customerName: ord.customer?.name || "Customer",
      totalAmount: ord.totalAmount.toString(),
      orderStatus: ord.orderStatus,
      paymentStatus: ord.paymentStatus,
      createdAt: ord.createdAt.toISOString(),
      itemsPreview: ord.items.map((i) => `${i.productNameSnapshot} (x${i.quantity})`).join(", "),
    }));

    return NextResponse.json({
      workspace: {
        id: tenant.id,
        name: tenant.name,
        slug: tenant.slug,
        category: tenant.category,
      },
      instagramAccount: instagramAccount || null,
      metrics: {
        totalOrders,
        pendingOrders,
        totalRevenue: ordersAggregate._sum.totalAmount ? ordersAggregate._sum.totalAmount.toString() : "0.00",
        unreadConversations,
        lowStockAlerts: lowStockCount,
        aiAutomationsCount: aiLogsCount,
      },
      recentOrders: formattedRecentOrders,
    });
  } catch (error) {
    console.error("Mobile dashboard summary error:", error);
    return NextResponse.json(
      { error: "Failed to load mobile dashboard summary" },
      { status: 500 }
    );
  }
}
