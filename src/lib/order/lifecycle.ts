/**
 * InstaPilot Centralized Order Lifecycle Management Engine
 * 
 * Manages valid status transitions, seller actions, concurrency safety,
 * reservation integration, role-based authorization, and status audit logging.
 */

import { prisma } from "@/lib/prisma";
import { assertTenantAccess } from "@/lib/tenant/context";
import {
  OrderStatus,
  ReservationStatus,
  TenantRole,
} from "@prisma/client";
import {
  commitReservation,
  releaseReservation,
  ReservationExpiredError,
  ReservationStateError,
} from "@/lib/inventory/reservation";

/**
 * Custom Error for Invalid Status Transitions
 */
export class InvalidStatusTransitionError extends Error {
  statusCode = 400;
  constructor(
    public fromStatus: OrderStatus,
    public toStatus: OrderStatus,
    message = `Invalid status transition from '${fromStatus}' to '${toStatus}'.`
  ) {
    super(message);
    this.name = "InvalidStatusTransitionError";
  }
}

export class OrderStateError extends Error {
  statusCode = 400;
  constructor(message: string, public code = "ORDER_STATE_ERROR") {
    super(message);
    this.name = "OrderStateError";
  }
}

export class OrderConcurrencyError extends Error {
  statusCode = 409;
  constructor(message = "Concurrent order status modification detected. Please refresh and retry.") {
    super(message);
    this.name = "OrderConcurrencyError";
  }
}

/**
 * TASK 1: Complete Order Status Transition Matrix
 * 
 * Terminal States:
 * - REJECTED (cannot transition)
 * - DELIVERED (fulfillment complete, returns handled separately)
 * - CANCELLED (cannot transition)
 */
export const ORDER_STATUS_TRANSITIONS: Readonly<Record<OrderStatus, readonly OrderStatus[]>> = {
  DRAFT: [OrderStatus.PENDING_APPROVAL, OrderStatus.CANCELLED],
  PENDING_APPROVAL: [OrderStatus.APPROVED, OrderStatus.REJECTED, OrderStatus.CANCELLED],
  APPROVED: [OrderStatus.PROCESSING, OrderStatus.CANCELLED],
  PROCESSING: [OrderStatus.READY_TO_SHIP, OrderStatus.CANCELLED],
  READY_TO_SHIP: [OrderStatus.SHIPPED, OrderStatus.CANCELLED],
  SHIPPED: [OrderStatus.DELIVERED],
  DELIVERED: [], // Terminal
  REJECTED: [],  // Terminal
  CANCELLED: [], // Terminal
};

/**
 * Checks whether transition from fromStatus to toStatus is permitted by the state machine
 */
export function isTransitionAllowed(fromStatus: OrderStatus, toStatus: OrderStatus): boolean {
  const allowed = ORDER_STATUS_TRANSITIONS[fromStatus];
  return allowed ? allowed.includes(toStatus) : false;
}

/**
 * Returns the list of valid next statuses for a given order status
 */
export function getAllowedTransitions(currentStatus: OrderStatus): OrderStatus[] {
  return [...(ORDER_STATUS_TRANSITIONS[currentStatus] || [])];
}

/**
 * Helper to determine permitted roles for each transition
 */
export function getRequiredRolesForTransition(
  _fromStatus: OrderStatus,
  toStatus: OrderStatus
): TenantRole[] {
  switch (toStatus) {
    case OrderStatus.APPROVED:
      // Approval commits financial holds / stock: restricted to OWNER and ADMIN
      return [TenantRole.OWNER, TenantRole.ADMIN];
    default:
      // Operational actions: OWNER, ADMIN, AGENT permitted
      return [TenantRole.OWNER, TenantRole.ADMIN, TenantRole.AGENT];
  }
}

export interface TransitionOrderOptions {
  reason?: string;
  note?: string;
  trackingNumber?: string;
  courier?: string;
  metadata?: Record<string, unknown>;
}

/**
 * TASK 1, 3, 4, 5, 6: Centralized Order Status Transition Service
 * 
 * Guarantees:
 * 1. Strict state machine transition validation
 * 2. Role-based authorization (OWNER, ADMIN, AGENT vs VIEWER)
 * 3. Required reason for REJECTED and CANCELLED
 * 4. Concurrency protection via conditional updates
 * 5. Inventory reservation commitment on APPROVED
 * 6. Inventory reservation release on REJECTED / CANCELLED
 * 7. Delivered orders do NOT automatically modify inventory
 * 8. Comprehensive OrderStatusHistory logging
 */
export async function transitionOrderStatus(
  userId: string,
  tenantSlug: string,
  orderId: string,
  targetStatus: OrderStatus,
  options: TransitionOrderOptions = {}
) {
  // Pre-validate basic membership
  const preliminaryContext = await assertTenantAccess(userId, tenantSlug);

  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: {
      reservationLinks: {
        include: { reservation: true },
      },
      items: true,
    },
  });

  if (!order || order.tenantId !== preliminaryContext.tenantId) {
    throw new OrderStateError("Order not found in this workspace", "ORDER_NOT_FOUND");
  }

  // Idempotency: If targetStatus is already the current status
  if (order.orderStatus === targetStatus) {
    return {
      order,
      isIdempotentReplay: true,
      message: `Order is already in status '${targetStatus}'`,
    };
  }

  // 1. Validate State Machine Transition
  if (!isTransitionAllowed(order.orderStatus, targetStatus)) {
    throw new InvalidStatusTransitionError(order.orderStatus, targetStatus);
  }

  // 2. Validate Authorization
  const requiredRoles = getRequiredRolesForTransition(order.orderStatus, targetStatus);
  const context = await assertTenantAccess(userId, tenantSlug, requiredRoles);

  // 3. Reason requirement for Rejection and Cancellation
  if (targetStatus === OrderStatus.REJECTED || targetStatus === OrderStatus.CANCELLED) {
    const reason = options.reason?.trim();
    if (!reason) {
      throw new OrderStateError(
        `A specific reason is required to transition order to '${targetStatus}'.`,
        "REASON_REQUIRED"
      );
    }
  }

  // 4. Pre-flight validation (read-only, nothing is mutated yet)
  let committedNotice: string | null = null;

  if (targetStatus === OrderStatus.APPROVED) {
    for (const link of order.reservationLinks) {
      if (link.reservation.status === ReservationStatus.EXPIRED) {
        throw new ReservationExpiredError(
          `Cannot approve order '${order.orderNumber}': reservation has expired. Physical stock must be re-reserved.`
        );
      }
      if (link.reservation.status === ReservationStatus.RELEASED) {
        throw new ReservationStateError(
          `Cannot approve order '${order.orderNumber}': stock reservation was previously released.`
        );
      }
    }
  } else if (targetStatus === OrderStatus.CANCELLED) {
    if (order.reservationLinks.some((l) => l.reservation.status === ReservationStatus.COMMITTED)) {
      committedNotice =
        "Note: Previously committed inventory remains deducted; requires separate restock/return movement.";
    }
  }
  // DELIVERED never modifies inventory: stock was already committed on approval.

  const auditNote = [
    options.reason ? `Reason: ${options.reason}` : null,
    options.note ?? null,
    options.trackingNumber ? `Tracking: ${options.trackingNumber}` : null,
    options.courier ? `Courier: ${options.courier}` : null,
    committedNotice,
  ].filter(Boolean).join(" | ");

  // 5. Claim the transition atomically BEFORE touching inventory. Only one concurrent
  //    caller can win; losers fail here without having moved any stock.
  const historyId = await prisma.$transaction(async (tx) => {
    const updateResult = await tx.order.updateMany({
      where: {
        id: order.id,
        tenantId: context.tenantId,
        orderStatus: order.orderStatus, // must still be in the status we validated
      },
      data: { orderStatus: targetStatus },
    });

    if (updateResult.count === 0) {
      throw new OrderConcurrencyError(
        `Failed to transition order status: order status was modified concurrently by another user.`
      );
    }

    const history = await tx.orderStatusHistory.create({
      data: {
        tenantId: context.tenantId,
        orderId: order.id,
        previousStatus: order.orderStatus,
        newStatus: targetStatus,
        note: auditNote || `Order status transitioned to ${targetStatus}`,
        changedBy: userId,
      },
    });
    return history.id;
  });

  // 6. Inventory reservation integration. If it fails, roll the status claim back so the
  //    order never shows a status that its stock does not reflect.
  try {
    if (targetStatus === OrderStatus.APPROVED) {
      for (const link of order.reservationLinks) {
        if (link.reservation.status === ReservationStatus.RESERVED) {
          await commitReservation(userId, tenantSlug, link.reservationId, {
            referenceType: "ORDER",
            referenceId: order.orderNumber,
          });
        }
      }
    } else if (targetStatus === OrderStatus.REJECTED || targetStatus === OrderStatus.CANCELLED) {
      const label = targetStatus === OrderStatus.REJECTED ? "rejected" : "cancelled";
      for (const link of order.reservationLinks) {
        if (link.reservation.status === ReservationStatus.RESERVED) {
          await releaseReservation(userId, tenantSlug, link.reservationId, {
            reason: `Order ${label}: ${options.reason}`,
          });
        }
      }
    }
  } catch (reservationError) {
    await prisma
      .$transaction([
        prisma.order.updateMany({
          where: { id: order.id, tenantId: context.tenantId, orderStatus: targetStatus },
          data: { orderStatus: order.orderStatus },
        }),
        prisma.orderStatusHistory.deleteMany({ where: { id: historyId } }),
      ])
      .catch((rollbackError) => {
        console.error(
          `CRITICAL: failed to roll back order ${order.orderNumber} status after reservation error`,
          rollbackError
        );
      });
    throw reservationError;
  }

  const updatedOrder = await prisma.order.findUnique({
    where: { id: order.id },
    include: {
      customer: true,
      items: true,
      statusHistory: { orderBy: { createdAt: "desc" } },
      reservationLinks: { include: { reservation: true } },
    },
  });

  return {
    order: updatedOrder!,
    previousStatus: order.orderStatus,
    newStatus: targetStatus,
    isIdempotentReplay: false,
  };
}

// =========================================================================
// TASK 2: Specific Seller Action Wrappers
// =========================================================================

/**
 * Approve order (Commits active reservations; OWNER/ADMIN only)
 */
export async function approveOrder(
  userId: string,
  tenantSlug: string,
  orderId: string,
  options: { note?: string } = {}
) {
  return transitionOrderStatus(userId, tenantSlug, orderId, OrderStatus.APPROVED, {
    note: options.note || "Order approved by merchant",
  });
}

/**
 * Reject order (Releases active reservations; requires reason)
 */
export async function rejectOrder(
  userId: string,
  tenantSlug: string,
  orderId: string,
  options: { reason: string; note?: string }
) {
  return transitionOrderStatus(userId, tenantSlug, orderId, OrderStatus.REJECTED, options);
}

/**
 * Cancel order (Releases active reservations; requires reason)
 */
export async function cancelOrder(
  userId: string,
  tenantSlug: string,
  orderId: string,
  options: { reason: string; note?: string }
) {
  return transitionOrderStatus(userId, tenantSlug, orderId, OrderStatus.CANCELLED, options);
}

/**
 * Start processing order (Transitions APPROVED -> PROCESSING)
 */
export async function startProcessingOrder(
  userId: string,
  tenantSlug: string,
  orderId: string,
  options: { note?: string } = {}
) {
  return transitionOrderStatus(userId, tenantSlug, orderId, OrderStatus.PROCESSING, {
    note: options.note || "Order preparation and packaging started",
  });
}

/**
 * Mark order ready to ship (Transitions PROCESSING -> READY_TO_SHIP)
 */
export async function markOrderReadyToShip(
  userId: string,
  tenantSlug: string,
  orderId: string,
  options: { note?: string } = {}
) {
  return transitionOrderStatus(userId, tenantSlug, orderId, OrderStatus.READY_TO_SHIP, {
    note: options.note || "Order packaged and awaiting courier pickup",
  });
}

/**
 * Mark order shipped (Transitions READY_TO_SHIP -> SHIPPED)
 */
export async function markOrderShipped(
  userId: string,
  tenantSlug: string,
  orderId: string,
  options: { trackingNumber?: string; courier?: string; note?: string } = {}
) {
  return transitionOrderStatus(userId, tenantSlug, orderId, OrderStatus.SHIPPED, {
    trackingNumber: options.trackingNumber,
    courier: options.courier,
    note: options.note || "Order dispatched with courier",
  });
}

/**
 * Mark order delivered (Transitions SHIPPED -> DELIVERED)
 */
export async function markOrderDelivered(
  userId: string,
  tenantSlug: string,
  orderId: string,
  options: { note?: string } = {}
) {
  return transitionOrderStatus(userId, tenantSlug, orderId, OrderStatus.DELIVERED, {
    note: options.note || "Order delivered to recipient",
  });
}

