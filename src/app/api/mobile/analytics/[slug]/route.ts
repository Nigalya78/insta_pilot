import { NextResponse } from "next/server";
import { resolveUserFromRequest } from "@/lib/auth/mobile-token";
import {
  assertTenantAccess,
  TenantAccessDeniedError,
  TenantNotFoundError,
} from "@/lib/tenant/context";
import { prisma } from "@/lib/prisma";
import { resolveAnalyticsDateRange } from "@/lib/analytics/date-range";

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
    const { tenantId } = await assertTenantAccess(userPayload.id, slug);

    const { searchParams } = new URL(req.url);
    const { startDate, endDate, period } = resolveAnalyticsDateRange(
      searchParams.get("period") || "30d",
      searchParams.get("from"),
      searchParams.get("to")
    );

    const [orders, conversations, lowStockAlerts, aiUsageCount] = await Promise.all([
      prisma.order.findMany({
        where: {
          tenantId,
          createdAt: { gte: startDate, lte: endDate },
        },
        select: {
          id: true,
          orderStatus: true,
          paymentStatus: true,
          source: true,
          totalAmount: true,
          createdAt: true,
          items: {
            select: {
              productId: true,
              productNameSnapshot: true,
              variantNameSnapshot: true,
              quantity: true,
              lineTotal: true,
            },
          },
        },
        orderBy: { createdAt: "asc" },
      }),
      prisma.conversation.findMany({
        where: { tenantId },
        select: {
          id: true,
          unreadCount: true,
          controlMode: true,
          status: true,
        },
      }),
      prisma.inventoryAlert.count({
        where: { tenantId, status: "ACTIVE" },
      }),
      prisma.aIUsageLog.count({
        where: {
          tenantId,
          createdAt: { gte: startDate, lte: endDate },
        },
      }),
    ]);

    let totalRevenue = 0;
    let pendingOrders = 0;
    let completedOrders = 0;
    let cancelledOrders = 0;
    let paidOrderCount = 0;

    const ordersByStatus: Record<string, number> = {};
    const ordersBySource: Record<string, number> = {};
    const dailyMap = new Map<string, { date: string; revenue: number; orders: number }>();
    const productMap = new Map<
      string,
      {
        productId: string;
        productName: string;
        variantName: string | null;
        unitsSold: number;
        revenue: number;
      }
    >();

    for (const order of orders) {
      ordersByStatus[order.orderStatus] = (ordersByStatus[order.orderStatus] || 0) + 1;
      ordersBySource[order.source] = (ordersBySource[order.source] || 0) + 1;

      if (
        order.orderStatus === "PENDING_APPROVAL" ||
        order.orderStatus === "APPROVED" ||
        order.orderStatus === "PROCESSING" ||
        order.orderStatus === "READY_TO_SHIP"
      ) {
        pendingOrders++;
      } else if (order.orderStatus === "DELIVERED") {
        completedOrders++;
      } else if (order.orderStatus === "CANCELLED" || order.orderStatus === "REJECTED") {
        cancelledOrders++;
      }

      const amount = Number(order.totalAmount);
      const isCountableRevenue =
        order.orderStatus !== "CANCELLED" &&
        order.orderStatus !== "REJECTED" &&
        (order.paymentStatus === "PAID" || order.paymentStatus === "PARTIALLY_REFUNDED");

      if (isCountableRevenue) {
        totalRevenue += amount;
        paidOrderCount++;
      }

      const dayKey = order.createdAt.toISOString().slice(0, 10);
      const existingDay = dailyMap.get(dayKey) || { date: dayKey, revenue: 0, orders: 0 };
      existingDay.orders += 1;
      if (isCountableRevenue) {
        existingDay.revenue += amount;
      }
      dailyMap.set(dayKey, existingDay);

      if (order.orderStatus !== "CANCELLED" && order.orderStatus !== "REJECTED") {
        for (const item of order.items) {
          const key = `${item.productId || item.productNameSnapshot}::${
            item.variantNameSnapshot || ""
          }`;
          const existingProd = productMap.get(key) || {
            productId: item.productId || key,
            productName: item.productNameSnapshot,
            variantName: item.variantNameSnapshot || null,
            unitsSold: 0,
            revenue: 0,
          };
          existingProd.unitsSold += item.quantity;
          existingProd.revenue += Number(item.lineTotal);
          productMap.set(key, existingProd);
        }
      }
    }

    const topProducts = Array.from(productMap.values())
      .sort((a, b) => b.unitsSold - a.unitsSold || b.revenue - a.revenue)
      .slice(0, 6);

    const salesSeries = Array.from(dailyMap.values()).sort((a, b) =>
      a.date.localeCompare(b.date)
    );

    const averageOrderValue =
      paidOrderCount > 0 ? Number((totalRevenue / paidOrderCount).toFixed(2)) : 0;

    const conversationStats = {
      total: conversations.length,
      unread: conversations.filter((c) => c.unreadCount > 0).length,
      aiHandled: conversations.filter((c) => c.controlMode === "AI_ACTIVE").length,
      humanHandled: conversations.filter((c) => c.controlMode === "HUMAN_ACTIVE").length,
      paused: conversations.filter((c) => c.controlMode === "PAUSED").length,
    };

    return NextResponse.json({
      period,
      range: {
        startDate: startDate.toISOString(),
        endDate: endDate.toISOString(),
      },
      kpis: {
        totalOrders: orders.length,
        pendingOrders,
        completedOrders,
        cancelledOrders,
        totalRevenue: totalRevenue.toFixed(2),
        averageOrderValue: averageOrderValue.toFixed(2),
        lowStockProducts: lowStockAlerts,
        aiAutomationsCount: aiUsageCount,
      },
      salesSeries,
      ordersByStatus,
      ordersBySource,
      topProducts,
      conversations: conversationStats,
    });
  } catch (error) {
    if (error instanceof TenantAccessDeniedError || error instanceof TenantNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("Mobile analytics error:", error);
    return NextResponse.json(
      { error: "Failed to load analytics" },
      { status: 500 }
    );
  }
}
