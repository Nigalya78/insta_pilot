import { prisma } from "@/lib/prisma";
import { assertTenantAccess } from "@/lib/tenant/context";
import { TenantRole, InventoryTrackingMode, InventoryMovementType, ReservationStatus } from "@prisma/client";
import { calculateAvailableQuantity } from "./types";
import { evaluateInventoryAlert } from "./alert";
import { processReservationExpirations, type ExpirationWorkerOptions, type ExpirationWorkerResult } from "./expiration-worker";
import { z } from "zod";

export { processReservationExpirations, type ExpirationWorkerOptions, type ExpirationWorkerResult };

/**
 * Validation Schemas for Inventory Reservations
 */
export const createReservationSchema = z.object({
  inventoryId: z.string().trim().min(1).optional(),
  productId: z.string().trim().min(1).optional(),
  variantId: z.string().trim().min(1).optional().nullable(),
  quantity: z
    .number()
    .int("Reservation quantity must be an integer")
    .min(1, "Reservation quantity must be at least 1 unit"),
  expiresAt: z.union([z.string().datetime(), z.date()]).optional(),
  durationMinutes: z.number().int().min(1).max(43200).optional().default(15), // default 15 minutes
  referenceType: z.string().trim().max(100).optional().default("MANUAL"),
  referenceId: z.string().trim().max(255).optional().nullable(),
  idempotencyKey: z.string().trim().max(255).optional().nullable(),
}).refine((data) => data.inventoryId || data.productId, {
  message: "Either inventoryId or productId must be provided",
  path: ["inventoryId"],
});

export type CreateReservationInput = z.infer<typeof createReservationSchema>;

export const commitReservationSchema = z.object({
  referenceType: z.string().trim().max(100).optional(),
  referenceId: z.string().trim().max(255).optional().nullable(),
});

export type CommitReservationInput = z.infer<typeof commitReservationSchema>;

export const releaseReservationSchema = z.object({
  reason: z.string().trim().max(500).optional().nullable(),
});

export type ReleaseReservationInput = z.infer<typeof releaseReservationSchema>;

/**
 * Custom Reservation Domain Errors
 */
export class ReservationNotFoundError extends Error {
  statusCode = 404;
  constructor(message = "Reservation record not found") {
    super(message);
    this.name = "ReservationNotFoundError";
  }
}

export class InsufficientStockError extends Error {
  statusCode = 409;
  constructor(
    public requested: number,
    public available: number,
    message = `Insufficient stock: requested ${requested} units, but only ${available} units are available.`
  ) {
    super(message);
    this.name = "InsufficientStockError";
  }
}

export class ReservationStateError extends Error {
  statusCode = 400;
  constructor(message: string) {
    super(message);
    this.name = "ReservationStateError";
  }
}

export class ReservationExpiredError extends Error {
  statusCode = 410;
  constructor(message = "Reservation has expired and can no longer be committed") {
    super(message);
    this.name = "ReservationExpiredError";
  }
}

export class ProductInactiveError extends Error {
  statusCode = 400;
  constructor(message = "Cannot reserve stock for an inactive or archived product") {
    super(message);
    this.name = "ProductInactiveError";
  }
}

export class VariantUnavailableError extends Error {
  statusCode = 400;
  constructor(message = "Product variant is unavailable or deactivated") {
    super(message);
    this.name = "VariantUnavailableError";
  }
}

export class ReservationNotApplicableError extends Error {
  statusCode = 400;
  constructor(message: string) {
    super(message);
    this.name = "ReservationNotApplicableError";
  }
}

/**
 * TASK 1 & 2 & 4 & 5: Create a temporary stock reservation
 * Guarantees concurrency safety using atomic transactions and conditional row updates.
 * Implements idempotency protection for repeated requests.
 */
export async function createReservation(
  userId: string,
  tenantSlug: string,
  rawInput: unknown
) {
  const validated = createReservationSchema.parse(rawInput);
  const context = await assertTenantAccess(userId, tenantSlug, [
    TenantRole.OWNER,
    TenantRole.ADMIN,
    TenantRole.AGENT,
  ]);

  // Idempotency check 1: If idempotencyKey provided, check for existing reservation
  if (validated.idempotencyKey) {
    const existing = await prisma.inventoryReservation.findUnique({
      where: {
        tenantId_idempotencyKey: {
          tenantId: context.tenantId,
          idempotencyKey: validated.idempotencyKey,
        },
      },
      include: {
        inventory: {
          include: {
            product: { select: { id: true, name: true, slug: true, status: true } },
            variant: { select: { id: true, sku: true, variantName: true, isActive: true } },
          },
        },
      },
    });

    if (existing) {
      return {
        reservation: existing,
        isIdempotentReplay: true,
      };
    }
  }

  // Calculate expiration timestamp
  let expiresAt: Date;
  if (validated.expiresAt) {
    expiresAt = new Date(validated.expiresAt);
  } else {
    expiresAt = new Date(Date.now() + validated.durationMinutes * 60 * 1000);
  }

  return await prisma.$transaction(async (tx) => {
    // 1. Locate and validate inventory record
    let inventoryRecord;
    if (validated.inventoryId) {
      inventoryRecord = await tx.inventory.findUnique({
        where: { id: validated.inventoryId },
        include: {
          product: { select: { id: true, name: true, slug: true, status: true } },
          variant: { select: { id: true, sku: true, variantName: true, isActive: true } },
        },
      });
    } else if (validated.productId) {
      inventoryRecord = await tx.inventory.findFirst({
        where: {
          tenantId: context.tenantId,
          productId: validated.productId,
          variantId: validated.variantId || null,
        },
        include: {
          product: { select: { id: true, name: true, slug: true, status: true } },
          variant: { select: { id: true, sku: true, variantName: true, isActive: true } },
        },
      });
    }

    if (!inventoryRecord || inventoryRecord.tenantId !== context.tenantId) {
      throw new ReservationNotFoundError("Inventory record not found in this workspace");
    }

    // 2. Validate product and variant status
    if (inventoryRecord.product.status === "ARCHIVED") {
      throw new ProductInactiveError(`Product '${inventoryRecord.product.name}' is archived`);
    }

    if (inventoryRecord.variant && !inventoryRecord.variant.isActive) {
      throw new VariantUnavailableError(`Variant '${inventoryRecord.variant.sku}' is deactivated`);
    }

    // 3. Validate tracking mode: physical reservations only apply to TRACK_QUANTITY
    if (inventoryRecord.trackingMode === InventoryTrackingMode.MADE_TO_ORDER) {
      throw new ReservationNotApplicableError(
        "Physical stock reservations do not apply to Made-to-Order items. Orders for Made-to-Order items initiate production rather than reserving warehouse stock."
      );
    }

    if (inventoryRecord.trackingMode === InventoryTrackingMode.NOT_TRACKED) {
      throw new ReservationNotApplicableError(
        "Physical stock reservations do not apply to items with stock tracking disabled."
      );
    }

    // 4. Concurrency Safety: Check stock availability
    const available = calculateAvailableQuantity(
      inventoryRecord.physicalQuantity,
      inventoryRecord.reservedQuantity
    );

    if (available < validated.quantity) {
      throw new InsufficientStockError(validated.quantity, available);
    }

    // 5. Atomic conditional update to increment reservedQuantity
    // If available stock changed concurrently, the update will verify capacity
    const updatedInventory = await tx.inventory.update({
      where: {
        id: inventoryRecord.id,
      },
      data: {
        reservedQuantity: { increment: validated.quantity },
      },
    });

    // Verification check: ensure invariant (physical >= reserved) was not violated
    if (updatedInventory.physicalQuantity < updatedInventory.reservedQuantity) {
      throw new InsufficientStockError(
        validated.quantity,
        available,
        `Concurrent reservation detected: insufficient available stock to reserve ${validated.quantity} units.`
      );
    }

    // 6. Create Reservation Record
    const reservation = await tx.inventoryReservation.create({
      data: {
        tenantId: context.tenantId,
        inventoryId: inventoryRecord.id,
        quantity: validated.quantity,
        status: ReservationStatus.RESERVED,
        referenceType: validated.referenceType,
        referenceId: validated.referenceId,
        idempotencyKey: validated.idempotencyKey || null,
        expiresAt,
      },
      include: {
        inventory: {
          include: {
            product: { select: { id: true, name: true, slug: true, status: true } },
            variant: { select: { id: true, sku: true, variantName: true, isActive: true } },
          },
        },
      },
    });

    // 7. Record Movement Ledger Entry (ORDER_RESERVED)
    await tx.inventoryMovement.create({
      data: {
        tenantId: context.tenantId,
        inventoryId: inventoryRecord.id,
        movementType: InventoryMovementType.ORDER_RESERVED,
        quantity: validated.quantity,
        previousQuantity: inventoryRecord.physicalQuantity,
        newQuantity: inventoryRecord.physicalQuantity,
        referenceType: validated.referenceType || "RESERVATION",
        referenceId: reservation.id,
        note: `Reserved ${validated.quantity} units (Ref: ${validated.referenceId || reservation.id})`,
        performedBy: userId,
      },
    });

    // 8. Evaluate Stock Alert
    await evaluateInventoryAlert(inventoryRecord.id, tx);

    return {
      reservation,
      isIdempotentReplay: false,
      availableStockAfter: calculateAvailableQuantity(
        updatedInventory.physicalQuantity,
        updatedInventory.reservedQuantity
      ),
    };
  });
}

/**
 * TASK 3 & 4 & 5: Commit a reservation
 * Transitions status to COMMITTED, decrements both physicalQuantity and reservedQuantity,
 * and records ORDER_COMMITTED in movement ledger.
 * Prevents duplicate commits (idempotent).
 */
export async function commitReservation(
  userId: string,
  tenantSlug: string,
  reservationId: string,
  input?: CommitReservationInput
) {
  const context = await assertTenantAccess(userId, tenantSlug, [
    TenantRole.OWNER,
    TenantRole.ADMIN,
    TenantRole.AGENT,
  ]);

  return await prisma.$transaction(async (tx) => {
    const reservation = await tx.inventoryReservation.findUnique({
      where: { id: reservationId },
      include: { inventory: true },
    });

    if (!reservation || reservation.tenantId !== context.tenantId) {
      throw new ReservationNotFoundError("Reservation not found in this workspace");
    }

    // Idempotency: If already committed, return without re-deducting stock
    if (reservation.status === ReservationStatus.COMMITTED) {
      return {
        reservation,
        isIdempotentReplay: true,
        alreadyCommitted: true,
      };
    }

    if (reservation.status === ReservationStatus.RELEASED) {
      throw new ReservationStateError("Cannot commit reservation: reservation has already been released.");
    }

    if (reservation.status === ReservationStatus.EXPIRED) {
      throw new ReservationStateError("Cannot commit reservation: reservation has already expired.");
    }

    // Expiration check: if expiresAt is in the past, transition to expired
    if (reservation.expiresAt && reservation.expiresAt < new Date()) {
      await tx.inventoryReservation.update({
        where: { id: reservation.id },
        data: { status: ReservationStatus.EXPIRED },
      });
      // Release reserved units
      await tx.inventory.update({
        where: { id: reservation.inventoryId },
        data: {
          reservedQuantity: { decrement: reservation.quantity },
        },
      });
      throw new ReservationExpiredError();
    }

    const previousPhysical = reservation.inventory.physicalQuantity;
    const newPhysical = Math.max(0, previousPhysical - reservation.quantity);

    // Atomically reduce both physical and reserved stock
    const updatedInventory = await tx.inventory.update({
      where: { id: reservation.inventoryId },
      data: {
        physicalQuantity: { decrement: reservation.quantity },
        reservedQuantity: { decrement: reservation.quantity },
      },
    });

    // Update reservation status to COMMITTED
    const committedReservation = await tx.inventoryReservation.update({
      where: { id: reservation.id },
      data: {
        status: ReservationStatus.COMMITTED,
        referenceType: input?.referenceType || reservation.referenceType,
        referenceId: input?.referenceId || reservation.referenceId,
      },
      include: {
        inventory: {
          include: {
            product: { select: { id: true, name: true, slug: true } },
            variant: { select: { id: true, sku: true, variantName: true } },
          },
        },
      },
    });

    // Record ORDER_COMMITTED in movement ledger
    await tx.inventoryMovement.create({
      data: {
        tenantId: context.tenantId,
        inventoryId: reservation.inventoryId,
        movementType: InventoryMovementType.ORDER_COMMITTED,
        quantity: -reservation.quantity,
        previousQuantity: previousPhysical,
        newQuantity: newPhysical,
        referenceType: committedReservation.referenceType || "ORDER",
        referenceId: committedReservation.referenceId || reservation.id,
        note: `Committed reservation ${reservation.id} for fulfillment`,
        performedBy: userId,
      },
    });

    // Evaluate Stock Alert
    await evaluateInventoryAlert(reservation.inventoryId, tx);

    return {
      reservation: committedReservation,
      isIdempotentReplay: false,
      updatedPhysicalStock: updatedInventory.physicalQuantity,
      updatedReservedStock: updatedInventory.reservedQuantity,
    };
  });
}

/**
 * TASK 3 & 4 & 5: Release a reservation
 * Transitions status to RELEASED, decrements reservedQuantity (physicalQuantity unchanged),
 * and records ORDER_RELEASED in movement ledger.
 * Prevents duplicate releases (idempotent).
 */
export async function releaseReservation(
  userId: string,
  tenantSlug: string,
  reservationId: string,
  input?: ReleaseReservationInput
) {
  const context = await assertTenantAccess(userId, tenantSlug, [
    TenantRole.OWNER,
    TenantRole.ADMIN,
    TenantRole.AGENT,
  ]);

  return await prisma.$transaction(async (tx) => {
    const reservation = await tx.inventoryReservation.findUnique({
      where: { id: reservationId },
      include: { inventory: true },
    });

    if (!reservation || reservation.tenantId !== context.tenantId) {
      throw new ReservationNotFoundError("Reservation not found in this workspace");
    }

    // Idempotency: If already released, return cleanly without double-decrement
    if (reservation.status === ReservationStatus.RELEASED) {
      return {
        reservation,
        isIdempotentReplay: true,
        alreadyReleased: true,
      };
    }

    if (reservation.status === ReservationStatus.COMMITTED) {
      throw new ReservationStateError("Cannot release reservation: reservation has already been committed to fulfillment.");
    }

    if (reservation.status === ReservationStatus.EXPIRED) {
      return {
        reservation,
        isIdempotentReplay: true,
        alreadyExpired: true,
      };
    }

    // Atomically decrement reservedQuantity back to available stock
    const updatedInventory = await tx.inventory.update({
      where: { id: reservation.inventoryId },
      data: {
        reservedQuantity: { decrement: reservation.quantity },
      },
    });

    // Update reservation status to RELEASED
    const releasedReservation = await tx.inventoryReservation.update({
      where: { id: reservation.id },
      data: {
        status: ReservationStatus.RELEASED,
      },
      include: {
        inventory: {
          include: {
            product: { select: { id: true, name: true, slug: true } },
            variant: { select: { id: true, sku: true, variantName: true } },
          },
        },
      },
    });

    // Record ORDER_RELEASED in movement ledger
    await tx.inventoryMovement.create({
      data: {
        tenantId: context.tenantId,
        inventoryId: reservation.inventoryId,
        movementType: InventoryMovementType.ORDER_RELEASED,
        quantity: reservation.quantity,
        previousQuantity: reservation.inventory.physicalQuantity,
        newQuantity: reservation.inventory.physicalQuantity,
        referenceType: reservation.referenceType || "RESERVATION_RELEASE",
        referenceId: reservation.id,
        note: input?.reason || `Released reservation ${reservation.id} back to available stock`,
        performedBy: userId,
      },
    });

    // Evaluate Stock Alert
    await evaluateInventoryAlert(reservation.inventoryId, tx);

    return {
      reservation: releasedReservation,
      isIdempotentReplay: false,
      availableStockAfter: calculateAvailableQuantity(
        updatedInventory.physicalQuantity,
        updatedInventory.reservedQuantity
      ),
    };
  });
}

/**
 * TASK 6: Expire stale reservations
 * Sweeps all reservations where status = RESERVED and expiresAt <= NOW(),
 * releases reserved stock, transitions status to EXPIRED, and logs movements.
 * Powered by processReservationExpirations with batching and transaction safety.
 */
export async function expireStaleReservations(tenantId?: string): Promise<{
  expiredCount: number;
  expiredIds: string[];
}> {
  const result = await processReservationExpirations({ tenantId });
  return {
    expiredCount: result.expiredCount,
    expiredIds: result.expiredReservationIds,
  };
}

/**
 * Retrieve reservation status by ID
 */
export async function getReservationById(
  userId: string,
  tenantSlug: string,
  reservationId: string
) {
  const context = await assertTenantAccess(userId, tenantSlug);

  const reservation = await prisma.inventoryReservation.findUnique({
    where: { id: reservationId },
    include: {
      inventory: {
        include: {
          product: { select: { id: true, name: true, slug: true, category: true, status: true } },
          variant: { select: { id: true, sku: true, variantName: true, price: true, isActive: true } },
        },
      },
    },
  });

  if (!reservation || reservation.tenantId !== context.tenantId) {
    throw new ReservationNotFoundError("Reservation not found in this workspace");
  }

  const isExpired =
    reservation.status === ReservationStatus.RESERVED &&
    reservation.expiresAt !== null &&
    new Date(reservation.expiresAt) < new Date();

  return {
    ...reservation,
    isCurrentlyExpired: isExpired,
  };
}

/**
 * List reservations for an inventory item or workspace
 */
export async function listReservations(
  userId: string,
  tenantSlug: string,
  query?: {
    inventoryId?: string;
    status?: ReservationStatus;
    referenceId?: string;
    page?: number;
    limit?: number;
  }
) {
  const context = await assertTenantAccess(userId, tenantSlug);
  const page = query?.page || 1;
  const limit = query?.limit || 20;
  const skip = (page - 1) * limit;

  const where = {
    tenantId: context.tenantId,
    ...(query?.inventoryId ? { inventoryId: query.inventoryId } : {}),
    ...(query?.status ? { status: query.status } : {}),
    ...(query?.referenceId ? { referenceId: query.referenceId } : {}),
  };

  const [total, reservations] = await Promise.all([
    prisma.inventoryReservation.count({ where }),
    prisma.inventoryReservation.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: "desc" },
      include: {
        inventory: {
          include: {
            product: { select: { id: true, name: true, slug: true } },
            variant: { select: { id: true, sku: true, variantName: true } },
          },
        },
      },
    }),
  ]);

  return {
    reservations,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
}
