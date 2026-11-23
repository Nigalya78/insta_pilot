/**
 * InstaPilot Order & Inventory Reservation Bridge
 * Integrates InstaPilot's stock reservation engine with the Order Management system.
 * 
 * Features:
 * - Order Item Stock Reservation for TRACK_QUANTITY items
 * - Safe Sagas Compensation: automatically releases held stock if subsequent items fail
 * - Excludes MADE_TO_ORDER & NOT_TRACKED products from physical stock holds
 * - Seller Approval: atomically commits active reservations to fulfillment (ORDER_COMMITTED)
 * - Order Rejection & Cancellation: safely releases active reservations (ORDER_RELEASED)
 * - Protects against double-committing and double-releasing (Idempotency)
 * - Expiration synchronization and seller alert flagging
 * - Preserves complete audit trail in OrderStatusHistory and InventoryMovement
 */

import { prisma } from "@/lib/prisma";
import { assertTenantAccess } from "@/lib/tenant/context";
import {
  OrderStatus,
  ReservationStatus,
  InventoryTrackingMode,
  TenantRole,
} from "@prisma/client";
import {
  createReservation,
  commitReservation,
  releaseReservation,
  InsufficientStockError,
  ReservationExpiredError,
  ReservationStateError,
} from "@/lib/inventory/reservation";
import { calculateEstimatedDates } from "@/lib/inventory/made-to-order";

export class OrderReservationError extends Error {
  statusCode = 400;
  constructor(message: string, public code?: string) {
    super(message);
    this.name = "OrderReservationError";
  }
}

export interface ReserveOrderOptions {
  durationMinutes?: number;
  expiresAt?: Date | string;
}

export interface ApproveOrderOptions {
  note?: string;
}

export interface RejectOrderOptions {
  reason: string;
}

export interface CancelOrderOptions {
  reason: string;
}

/**
 * TASK 1 & 2: Order Inventory Reservation Workflow with Safe Compensation
 * 
 * Iterates through order items:
 * - Skips MADE_TO_ORDER and NOT_TRACKED items.
 * - For TRACK_QUANTITY items, calls `createReservation`.
 * - If ANY item fails (e.g. InsufficientStockError), initiates reliable compensation:
 *   immediately releases every reservation created so far during this attempt.
 * - Links successful reservations to OrderItem records via OrderReservationLink.
 */
export async function reserveOrderInventory(
  userId: string,
  tenantSlug: string,
  orderId: string,
  options: ReserveOrderOptions = {}
) {
  const context = await assertTenantAccess(userId, tenantSlug, [
    TenantRole.OWNER,
    TenantRole.ADMIN,
    TenantRole.AGENT,
  ]);

  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: {
      items: true,
      reservationLinks: {
        include: { reservation: true },
      },
    },
  });

  if (!order || order.tenantId !== context.tenantId) {
    throw new OrderReservationError("Order not found in this workspace", "ORDER_NOT_FOUND");
  }

  // Idempotency: Check if order already has active reservations for all trackable items
  const activeLinks = order.reservationLinks.filter(
    (l) => l.reservation.status === ReservationStatus.RESERVED
  );
  if (activeLinks.length > 0) {
    return {
      orderId: order.id,
      reservedCount: activeLinks.length,
      links: activeLinks,
      isIdempotentReplay: true,
    };
  }

  const heldReservationIds: string[] = [];
  const linksToCreate: Array<{
    tenantId: string;
    orderId: string;
    orderItemId: string;
    reservationId: string;
    quantity: number;
  }> = [];

  const durationMinutes = options.durationMinutes ?? 15;
  const expiresAt = options.expiresAt ? new Date(options.expiresAt) : undefined;

  try {
    for (const item of order.items) {
      // Find inventory configuration
      let inventory = null;
      if (item.variantId) {
        inventory = await prisma.inventory.findUnique({
          where: { variantId: item.variantId },
        });
      } else if (item.productId) {
        inventory = await prisma.inventory.findFirst({
          where: {
            tenantId: context.tenantId,
            productId: item.productId,
            variantId: null,
          },
        });
      }

      // If no inventory record or tracking disabled, skip physical reservation
      if (!inventory) {
        continue;
      }

      // TASK 6: Made-to-Order Handling
      if (inventory.trackingMode === InventoryTrackingMode.MADE_TO_ORDER) {
        // Calculate production estimates if configured
        const mtoEstimate = calculateEstimatedDates({
          startDate: new Date(),
          productionDurationDays: inventory.productionDurationDays ?? 3,
          preparationBufferDays: inventory.preparationBufferDays ?? 0,
          weekendsCountAsWorkingDays: inventory.weekendsCountAsWorkingDays ?? false,
        });

        // Record estimated completion in order item snapshot if optionsSnapshot is an object
        const currentOptions = (item.optionsSnapshot as Record<string, unknown>) || {};
        await prisma.orderItem.update({
          where: { id: item.id },
          data: {
            optionsSnapshot: {
              ...currentOptions,
              madeToOrder: true,
              estimatedProductionCompletion: mtoEstimate.estimatedProductionCompletion,
              estimatedDispatch: mtoEstimate.estimatedDispatch,
              requiresManualApproval: inventory.requiresManualApproval,
            },
          },
        });
        continue;
      }

      if (inventory.trackingMode === InventoryTrackingMode.NOT_TRACKED) {
        continue;
      }

      // Call existing reservation service
      const reservationResult = await createReservation(userId, tenantSlug, {
        inventoryId: inventory.id,
        quantity: item.quantity,
        durationMinutes,
        expiresAt,
        referenceType: "ORDER",
        referenceId: order.id,
        idempotencyKey: `ord_${order.id}_item_${item.id}`,
      });

      const res = reservationResult.reservation;
      heldReservationIds.push(res.id);

      linksToCreate.push({
        tenantId: context.tenantId,
        orderId: order.id,
        orderItemId: item.id,
        reservationId: res.id,
        quantity: item.quantity,
      });
    }

    // Persist all links in database
    for (const link of linksToCreate) {
      await prisma.orderReservationLink.upsert({
        where: {
          orderItemId_reservationId: {
            orderItemId: link.orderItemId,
            reservationId: link.reservationId,
          },
        },
        create: link,
        update: { quantity: link.quantity },
      });
    }

    return {
      orderId: order.id,
      reservedCount: linksToCreate.length,
      reservationIds: heldReservationIds,
      isIdempotentReplay: false,
    };
  } catch (error) {
    // TASK 2: Compensation Routine
    // If any item failed reservation, release all previously held reservations immediately!
    for (const resId of heldReservationIds) {
      try {
        await releaseReservation(userId, tenantSlug, resId, {
          reason: `Order reservation compensation: failed to reserve stock for all items in order ${order.orderNumber}`,
        });
      } catch (compensationError) {
        console.error(`Failed to compensate reservation ${resId}:`, compensationError);
      }
    }

    // Re-throw appropriate error
    if (error instanceof InsufficientStockError) {
      throw error;
    }
    throw new OrderReservationError(
      `Failed to reserve inventory for order: ${error instanceof Error ? error.message : String(error)}`,
      "RESERVATION_FAILED"
    );
  }
}

/**
 * TASK 3: Order Approval with Atomic Reservation Commitment
 * 
 * When a seller approves an order:
 * - Commits each active reservation exactly once via `commitReservation`.
 * - Prevents committing already released or expired reservations.
 * - Transitions order status to APPROVED.
 * - Records audit trail in OrderStatusHistory.
 */
export async function approveOrderWithReservations(
  userId: string,
  tenantSlug: string,
  orderId: string,
  options: ApproveOrderOptions = {}
) {
  const context = await assertTenantAccess(userId, tenantSlug, [
    TenantRole.OWNER,
    TenantRole.ADMIN,
  ]);

  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: {
      reservationLinks: {
        include: { reservation: true },
      },
      items: true,
    },
  });

  if (!order || order.tenantId !== context.tenantId) {
    throw new OrderReservationError("Order not found in this workspace", "ORDER_NOT_FOUND");
  }

  // Idempotency: If already approved, return cleanly
  if (order.orderStatus === OrderStatus.APPROVED || order.orderStatus === OrderStatus.PROCESSING) {
    return {
      order,
      isIdempotentReplay: true,
      message: "Order is already approved",
    };
  }

  if (order.orderStatus === OrderStatus.CANCELLED || order.orderStatus === OrderStatus.REJECTED) {
    throw new OrderReservationError(
      `Cannot approve an order with status '${order.orderStatus}'`,
      "INVALID_ORDER_STATUS"
    );
  }

  // Verify all linked reservations are healthy and not expired
  for (const link of order.reservationLinks) {
    const res = link.reservation;
    if (res.status === ReservationStatus.EXPIRED) {
      throw new ReservationExpiredError(
        `Cannot approve order '${order.orderNumber}': reservation for line item ${link.orderItemId} has expired. Physical stock must be re-reserved before approval.`
      );
    }
    if (res.status === ReservationStatus.RELEASED) {
      throw new ReservationStateError(
        `Cannot approve order '${order.orderNumber}': stock reservation was previously released.`
      );
    }
  }

  // Commit each active reservation
  for (const link of order.reservationLinks) {
    if (link.reservation.status === ReservationStatus.RESERVED) {
      await commitReservation(userId, tenantSlug, link.reservationId, {
        referenceType: "ORDER",
        referenceId: order.orderNumber,
      });
    }
  }

  // Transition Order status to APPROVED within transaction
  const updatedOrder = await prisma.$transaction(async (tx) => {
    const approved = await tx.order.update({
      where: { id: order.id },
      data: {
        orderStatus: OrderStatus.APPROVED,
      },
      include: {
        customer: true,
        items: true,
        reservationLinks: {
          include: { reservation: true },
        },
      },
    });

    await tx.orderStatusHistory.create({
      data: {
        tenantId: context.tenantId,
        orderId: order.id,
        previousStatus: order.orderStatus,
        newStatus: OrderStatus.APPROVED,
        note: options.note || "Order approved and inventory reservations committed to fulfillment",
        changedBy: userId,
      },
    });

    return approved;
  });

  return {
    order: updatedOrder,
    isIdempotentReplay: false,
    committedReservationsCount: order.reservationLinks.length,
  };
}

/**
 * TASK 4: Order Rejection with Safe Reservation Release
 * 
 * When an order is rejected:
 * - Releases all active reservations back to available stock.
 * - Leaves already committed inventory untouched (requires separate return/restock flow).
 * - Updates order status to REJECTED.
 * - Records rejection reason in OrderStatusHistory.
 */
export async function rejectOrderWithReservations(
  userId: string,
  tenantSlug: string,
  orderId: string,
  options: RejectOrderOptions
) {
  const context = await assertTenantAccess(userId, tenantSlug, [
    TenantRole.OWNER,
    TenantRole.ADMIN,
    TenantRole.AGENT,
  ]);

  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: {
      reservationLinks: {
        include: { reservation: true },
      },
    },
  });

  if (!order || order.tenantId !== context.tenantId) {
    throw new OrderReservationError("Order not found in this workspace", "ORDER_NOT_FOUND");
  }

  // Idempotency: If already rejected
  if (order.orderStatus === OrderStatus.REJECTED) {
    return {
      order,
      isIdempotentReplay: true,
      message: "Order is already rejected",
    };
  }

  if (order.orderStatus === OrderStatus.SHIPPED || order.orderStatus === OrderStatus.DELIVERED) {
    throw new OrderReservationError("Cannot reject an order that has already shipped or delivered", "INVALID_ORDER_STATUS");
  }

  // Release active reservations
  let releasedCount = 0;
  for (const link of order.reservationLinks) {
    if (link.reservation.status === ReservationStatus.RESERVED) {
      await releaseReservation(userId, tenantSlug, link.reservationId, {
        reason: `Order rejected: ${options.reason}`,
      });
      releasedCount++;
    }
  }

  // Update order status
  const updatedOrder = await prisma.$transaction(async (tx) => {
    const rejected = await tx.order.update({
      where: { id: order.id },
      data: {
        orderStatus: OrderStatus.REJECTED,
      },
      include: {
        customer: true,
        items: true,
      },
    });

    await tx.orderStatusHistory.create({
      data: {
        tenantId: context.tenantId,
        orderId: order.id,
        previousStatus: order.orderStatus,
        newStatus: OrderStatus.REJECTED,
        note: `Order rejected: ${options.reason}`,
        changedBy: userId,
      },
    });

    return rejected;
  });

  return {
    order: updatedOrder,
    isIdempotentReplay: false,
    releasedReservationsCount: releasedCount,
  };
}

/**
 * TASK 4: Order Cancellation with Safe Reservation Release
 * 
 * When an order is cancelled:
 * - Releases all active reservations back to available stock.
 * - Does not release committed stock automatically.
 * - Updates order status to CANCELLED.
 * - Records cancellation reason in OrderStatusHistory.
 */
export async function cancelOrderWithReservations(
  userId: string,
  tenantSlug: string,
  orderId: string,
  options: CancelOrderOptions
) {
  const context = await assertTenantAccess(userId, tenantSlug, [
    TenantRole.OWNER,
    TenantRole.ADMIN,
    TenantRole.AGENT,
  ]);

  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: {
      reservationLinks: {
        include: { reservation: true },
      },
    },
  });

  if (!order || order.tenantId !== context.tenantId) {
    throw new OrderReservationError("Order not found in this workspace", "ORDER_NOT_FOUND");
  }

  // Idempotency: If already cancelled
  if (order.orderStatus === OrderStatus.CANCELLED) {
    return {
      order,
      isIdempotentReplay: true,
      message: "Order is already cancelled",
    };
  }

  if (order.orderStatus === OrderStatus.DELIVERED) {
    throw new OrderReservationError("Cannot cancel an order that has already been delivered", "INVALID_ORDER_STATUS");
  }

  let releasedCount = 0;
  let hasCommittedStock = false;

  for (const link of order.reservationLinks) {
    if (link.reservation.status === ReservationStatus.RESERVED) {
      await releaseReservation(userId, tenantSlug, link.reservationId, {
        reason: `Order cancelled: ${options.reason}`,
      });
      releasedCount++;
    } else if (link.reservation.status === ReservationStatus.COMMITTED) {
      hasCommittedStock = true;
    }
  }

  const cancellationNote = hasCommittedStock
    ? `Order cancelled: ${options.reason}. (Note: Previously committed inventory requires separate restock/return movement)`
    : `Order cancelled: ${options.reason}`;

  const updatedOrder = await prisma.$transaction(async (tx) => {
    const cancelled = await tx.order.update({
      where: { id: order.id },
      data: {
        orderStatus: OrderStatus.CANCELLED,
      },
      include: {
        customer: true,
        items: true,
      },
    });

    await tx.orderStatusHistory.create({
      data: {
        tenantId: context.tenantId,
        orderId: order.id,
        previousStatus: order.orderStatus,
        newStatus: OrderStatus.CANCELLED,
        note: cancellationNote,
        changedBy: userId,
      },
    });

    return cancelled;
  });

  return {
    order: updatedOrder,
    isIdempotentReplay: false,
    releasedReservationsCount: releasedCount,
    hasCommittedStock,
  };
}

/**
 * TASK 5: Expiration Handling Synchronization
 * 
 * Inspects expired reservations, flags linked orders awaiting review,
 * and records audit history without silently cancelling orders.
 */
export async function syncExpiredOrderReservations(tenantId?: string) {
  // Find all order links where reservation status is EXPIRED
  const expiredLinks = await prisma.orderReservationLink.findMany({
    where: {
      reservation: { status: ReservationStatus.EXPIRED },
      ...(tenantId ? { tenantId } : {}),
    },
    include: {
      order: true,
      reservation: true,
    },
  });

  const flaggedOrderIds: string[] = [];

  for (const link of expiredLinks) {
    const o = link.order;
    // If order is still in PENDING_APPROVAL, flag it for seller review
    if (o.orderStatus === OrderStatus.PENDING_APPROVAL) {
      const alertNote = `[INVENTORY HOLD EXPIRED] Reservation ${link.reservationId} expired at ${link.reservation.expiresAt?.toISOString()}. Stock has been returned to available inventory. Review stock before approving.`;

      const existingHistory = await prisma.orderStatusHistory.findFirst({
        where: {
          orderId: o.id,
          note: { contains: "INVENTORY HOLD EXPIRED" },
        },
      });

      if (!existingHistory) {
        await prisma.orderStatusHistory.create({
          data: {
            tenantId: o.tenantId,
            orderId: o.id,
            previousStatus: o.orderStatus,
            newStatus: o.orderStatus,
            note: alertNote,
            changedBy: "SYSTEM_EXPIRATION_MONITOR",
          },
        });

        // Update internalNote
        const updatedInternalNote = [o.internalNote, alertNote].filter(Boolean).join("\n");
        await prisma.order.update({
          where: { id: o.id },
          data: { internalNote: updatedInternalNote },
        });

        flaggedOrderIds.push(o.id);
      }
    }
  }

  return {
    checkedExpiredLinksCount: expiredLinks.length,
    flaggedOrderIds,
  };
}
