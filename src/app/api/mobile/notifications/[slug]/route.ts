import { NextResponse } from "next/server";
import { resolveUserFromRequest } from "@/lib/auth/mobile-token";
import {
  assertTenantAccess,
  TenantAccessDeniedError,
  TenantNotFoundError,
} from "@/lib/tenant/context";
import { prisma } from "@/lib/prisma";

export type NotificationCategory =
  | "ORDERS"
  | "MESSAGES"
  | "INVENTORY"
  | "PAYMENTS"
  | "SYSTEM";

export interface AggregatedNotificationItem {
  id: string;
  category: NotificationCategory;
  type: string;
  title: string;
  description: string;
  timestamp: string;
  isUnreadHint: boolean;
  entityType: "conversation" | "order" | "product" | "inventory" | "system";
  entityId: string;
  referenceLabel?: string;
}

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
    const categoryParam = (searchParams.get("category") || "ALL").toUpperCase();
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
    const limit = Math.min(50, Math.max(5, parseInt(searchParams.get("limit") || "20", 10) || 20));

    const [
      unreadConversations,
      activeInventoryAlerts,
      recentOrderHistory,
      recentPayments,
      recentAssignments,
    ] = await Promise.all([
      prisma.conversation.findMany({
        where: { tenantId, unreadCount: { gt: 0 } },
        take: 25,
        orderBy: { lastMessageAt: "desc" },
        select: {
          id: true,
          participantName: true,
          participantUsername: true,
          unreadCount: true,
          lastMessageAt: true,
          messages: {
            take: 1,
            orderBy: { createdAt: "desc" },
            select: { content: true },
          },
        },
      }),
      prisma.inventoryAlert.findMany({
        where: { tenantId, status: { in: ["ACTIVE", "ACKNOWLEDGED"] } },
        take: 25,
        orderBy: { createdAt: "desc" },
        include: {
          inventory: {
            include: {
              variant: {
                select: {
                  id: true,
                  sku: true,
                  variantName: true,
                  productId: true,
                  product: { select: { name: true } },
                },
              },
            },
          },
        },
      }),
      prisma.orderStatusHistory.findMany({
        where: { order: { tenantId } },
        take: 25,
        orderBy: { createdAt: "desc" },
        include: {
          order: {
            select: {
              id: true,
              orderNumber: true,
              totalAmount: true,
              customer: { select: { name: true } },
            },
          },
        },
      }),
      prisma.orderPayment.findMany({
        where: { order: { tenantId } },
        take: 20,
        orderBy: { createdAt: "desc" },
        include: {
          order: {
            select: {
              id: true,
              orderNumber: true,
              customer: { select: { name: true } },
            },
          },
        },
      }),
      prisma.conversationAssignment.findMany({
        where: {
          conversation: { tenantId },
          assignedToId: userPayload.id,
        },
        take: 15,
        orderBy: { createdAt: "desc" },
        include: {
          conversation: {
            select: {
              id: true,
              participantName: true,
              participantUsername: true,
            },
          },
        },
      }),
    ]);

    const items: AggregatedNotificationItem[] = [];

    for (const conv of unreadConversations) {
      const sender =
        conv.participantName ||
        (conv.participantUsername ? `@${conv.participantUsername}` : "Instagram Customer");
      const preview = conv.messages[0]?.content || "New incoming Instagram message";
      items.push({
        id: `msg_${conv.id}_${conv.lastMessageAt.getTime()}`,
        category: "MESSAGES",
        type: "NEW_MESSAGE",
        title: `New message from ${sender}`,
        description: `${conv.unreadCount} unread — ${preview}`,
        timestamp: conv.lastMessageAt.toISOString(),
        isUnreadHint: true,
        entityType: "conversation",
        entityId: conv.id,
        referenceLabel: conv.participantUsername ? `@${conv.participantUsername}` : undefined,
      });
    }

    for (const alert of activeInventoryAlerts) {
      const productName = alert.inventory?.variant?.product?.name || "Product";
      const variantName = alert.inventory?.variant?.variantName || "";
      const sku = alert.inventory?.variant?.sku || "";
      items.push({
        id: `inv_${alert.id}`,
        category: "INVENTORY",
        type: alert.alertType,
        title:
          alert.alertType === "OUT_OF_STOCK"
            ? `Out of stock: ${productName}`
            : `Low stock alert: ${productName}`,
        description: `${variantName ? `${variantName} • ` : ""}${alert.message}`,
        timestamp: alert.createdAt.toISOString(),
        isUnreadHint: alert.status === "ACTIVE",
        entityType: "inventory",
        entityId: alert.inventory?.variant?.productId || alert.inventoryId,
        referenceLabel: sku || undefined,
      });
    }

    for (const hist of recentOrderHistory) {
      const customerName = hist.order.customer?.name || "Customer";
      const isNew = !hist.previousStatus && hist.newStatus === "PENDING_APPROVAL";
      items.push({
        id: `ord_${hist.id}`,
        category: "ORDERS",
        type: isNew ? "NEW_ORDER" : "ORDER_STATUS_CHANGE",
        title: isNew
          ? `New order ${hist.order.orderNumber}`
          : `Order ${hist.order.orderNumber} → ${hist.newStatus.replace(/_/g, " ")}`,
        description: `${customerName} • ₹${Number(hist.order.totalAmount).toLocaleString("en-IN")}${
          hist.note ? ` • ${hist.note}` : ""
        }`,
        timestamp: hist.createdAt.toISOString(),
        isUnreadHint: isNew,
        entityType: "order",
        entityId: hist.order.id,
        referenceLabel: hist.order.orderNumber,
      });
    }

    for (const pay of recentPayments) {
      const isRefund = pay.status === "REFUNDED" || pay.status === "PARTIALLY_REFUNDED";
      items.push({
        id: `pay_${pay.id}`,
        category: "PAYMENTS",
        type: isRefund ? "REFUND_UPDATE" : "PAYMENT_UPDATE",
        title: isRefund
          ? `Refund recorded for ${pay.order.orderNumber}`
          : `Payment ${pay.status.toLowerCase()} for ${pay.order.orderNumber}`,
        description: `${pay.order.customer?.name || "Customer"} • ₹${Number(
          pay.amount
        ).toLocaleString("en-IN")} via ${pay.provider}`,
        timestamp: pay.createdAt.toISOString(),
        isUnreadHint: pay.status === "PAID" || isRefund,
        entityType: "order",
        entityId: pay.order.id,
        referenceLabel: pay.order.orderNumber,
      });
    }

    for (const assign of recentAssignments) {
      const sender =
        assign.conversation.participantName ||
        (assign.conversation.participantUsername
          ? `@${assign.conversation.participantUsername}`
          : "Customer");
      items.push({
        id: `sys_assign_${assign.id}`,
        category: "SYSTEM",
        type: "AGENT_ASSIGNMENT",
        title: `Conversation assigned to you`,
        description: `You were assigned to handle ${sender}${
          assign.notes ? ` — ${assign.notes}` : ""
        }`,
        timestamp: assign.createdAt.toISOString(),
        isUnreadHint: true,
        entityType: "conversation",
        entityId: assign.conversation.id,
        referenceLabel: assign.conversation.participantUsername
          ? `@${assign.conversation.participantUsername}`
          : undefined,
      });
    }

    items.sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );

    const filtered =
      categoryParam === "ALL"
        ? items
        : items.filter((item) => item.category === categoryParam);

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const offset = (page - 1) * limit;
    const paginated = filtered.slice(offset, offset + limit);

    return NextResponse.json({
      notifications: paginated,
      unreadHintCount: items.filter((i) => i.isUnreadHint).length,
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
      },
    });
  } catch (error) {
    if (error instanceof TenantAccessDeniedError || error instanceof TenantNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("Mobile notifications feed error:", error);
    return NextResponse.json(
      { error: "Failed to load notifications" },
      { status: 500 }
    );
  }
}
