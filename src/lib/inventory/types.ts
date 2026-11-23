import {
  InventoryTrackingMode,
  InventoryMovementType,
  ReservationStatus,
  type Inventory,
  type InventoryMovement,
  type InventoryReservation,
} from "@prisma/client";

export {
  InventoryTrackingMode,
  InventoryMovementType,
  ReservationStatus,
  type Inventory,
  type InventoryMovement,
  type InventoryReservation,
};

/**
 * Calculates available stock for sale.
 * Formula: availableQuantity = physicalQuantity - reservedQuantity
 * Stock cannot be negative for available calculation.
 */
export function calculateAvailableQuantity(
  physicalQuantity: number,
  reservedQuantity: number
): number {
  return Math.max(0, physicalQuantity - reservedQuantity);
}

/**
 * Validates non-negative quantity constraints
 */
export function validateNonNegativeQuantities(
  physicalQuantity: number,
  reservedQuantity: number
): { isValid: boolean; error?: string } {
  if (physicalQuantity < 0) {
    return { isValid: false, error: "Physical quantity cannot be negative" };
  }
  if (reservedQuantity < 0) {
    return { isValid: false, error: "Reserved quantity cannot be negative" };
  }
  return { isValid: true };
}

/**
 * Extended Inventory representation with computed availableQuantity
 */
export interface InventoryWithAvailableStock extends Inventory {
  availableQuantity: number;
}

/**
 * Helper to attach computed availableQuantity to an inventory record
 */
export function formatInventoryWithStock<T extends Inventory>(inv: T): T & { availableQuantity: number } {
  return {
    ...inv,
    availableQuantity: calculateAvailableQuantity(inv.physicalQuantity, inv.reservedQuantity),
  };
}

