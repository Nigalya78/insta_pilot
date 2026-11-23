import { z } from "zod";
import { InventoryTrackingMode, InventoryMovementType } from "./types";

/**
 * Schema for initializing an inventory record
 */
export const initializeInventorySchema = z.object({
  productId: z.string().trim().min(1, "Product ID is required"),
  variantId: z.string().trim().min(1).optional().nullable(),
  trackingMode: z
    .nativeEnum(InventoryTrackingMode)
    .default(InventoryTrackingMode.TRACK_QUANTITY),
  physicalQuantity: z
    .number()
    .int("Physical quantity must be an integer")
    .min(0, "Physical quantity cannot be negative")
    .default(0),
  lowStockThreshold: z
    .number()
    .int("Low stock threshold must be an integer")
    .min(0, "Low stock threshold cannot be negative")
    .optional()
    .nullable()
    .default(5),
  allowBackorders: z.boolean().default(false),
  openingNote: z.string().trim().max(1000).optional().nullable(),

  // Made-to-Order Configuration (V1)
  productionDurationDays: z
    .number()
    .int("Production duration must be an integer")
    .min(1, "Production duration must be at least 1 day")
    .max(365, "Production duration cannot exceed 365 days")
    .optional()
    .nullable()
    .default(3),
  preparationBufferDays: z
    .number()
    .int("Preparation buffer must be an integer")
    .min(0, "Preparation buffer cannot be negative")
    .max(180, "Preparation buffer cannot exceed 180 days")
    .optional()
    .nullable()
    .default(0),
  weekendsCountAsWorkingDays: z.boolean().optional().default(false),
  requiresManualApproval: z.boolean().optional().default(false),
  isAcceptingOrders: z.boolean().optional().default(true),
  productionNotes: z.string().trim().max(2000).optional().nullable(),
});

export type InitializeInventoryInput = z.infer<typeof initializeInventorySchema>;

/**
 * Schema for updating inventory configuration and settings
 */
export const updateInventorySettingsSchema = z.object({
  trackingMode: z.nativeEnum(InventoryTrackingMode).optional(),
  lowStockThreshold: z
    .number()
    .int("Low stock threshold must be an integer")
    .min(0, "Low stock threshold cannot be negative")
    .optional()
    .nullable(),
  allowBackorders: z.boolean().optional(),
  physicalQuantity: z
    .number()
    .int("Physical quantity must be an integer")
    .min(0, "Physical quantity cannot be negative")
    .optional(),
  adjustmentNote: z.string().trim().max(1000).optional().nullable(),

  // Made-to-Order Configuration updates (V1)
  productionDurationDays: z
    .number()
    .int("Production duration must be an integer")
    .min(1, "Production duration must be at least 1 day")
    .max(365, "Production duration cannot exceed 365 days")
    .optional()
    .nullable(),
  preparationBufferDays: z
    .number()
    .int("Preparation buffer must be an integer")
    .min(0, "Preparation buffer cannot be negative")
    .max(180, "Preparation buffer cannot exceed 180 days")
    .optional()
    .nullable(),
  weekendsCountAsWorkingDays: z.boolean().optional(),
  requiresManualApproval: z.boolean().optional(),
  isAcceptingOrders: z.boolean().optional(),
  productionNotes: z.string().trim().max(2000).optional().nullable(),
});

export type UpdateInventorySettingsInput = z.infer<typeof updateInventorySettingsSchema>;

/**
 * Supported Manual Stock Adjustment Types
 */
export enum StockAdjustmentType {
  ADD = "ADD",
  REMOVE = "REMOVE",
  CORRECTION = "CORRECTION",
  DAMAGED = "DAMAGED",
  RETURN = "RETURN",
}

/**
 * Schema for manual stock adjustments
 * Requires a non-empty reason for audit trail integrity.
 */
export const stockAdjustmentSchema = z.object({
  inventoryId: z.string().trim().min(1, "Inventory ID is required"),
  adjustmentType: z.nativeEnum(StockAdjustmentType),
  quantity: z
    .number()
    .int("Quantity must be an integer")
    .min(0, "Quantity must be non-negative"),
  reason: z
    .string()
    .trim()
    .min(1, "Reason is required for manual stock adjustments")
    .max(1000, "Reason cannot exceed 1000 characters"),
  reference: z.string().trim().max(255).optional().nullable(),
});

export type StockAdjustmentInput = z.infer<typeof stockAdjustmentSchema>;

/**
 * Schema for querying and filtering inventory records
 */
export const listInventoryQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().optional(),
  category: z.string().trim().optional(),
  trackingMode: z.nativeEnum(InventoryTrackingMode).optional(),
  lowStock: z
    .union([z.boolean(), z.enum(["true", "false"])])
    .optional()
    .transform((val) => (val === true || val === "true" ? true : val === false || val === "false" ? false : undefined)),
  outOfStock: z
    .union([z.boolean(), z.enum(["true", "false"])])
    .optional()
    .transform((val) => (val === true || val === "true" ? true : val === false || val === "false" ? false : undefined)),
  sortBy: z.enum(["physicalQuantity", "reservedQuantity", "updatedAt", "createdAt"]).optional().default("updatedAt"),
  sortOrder: z.enum(["asc", "desc"]).optional().default("desc"),
});

export type ListInventoryQuery = z.infer<typeof listInventoryQuerySchema>;

/**
 * Schema for querying movement ledger history
 */
export const listMovementsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  inventoryId: z.string().trim().optional(),
  productId: z.string().trim().optional(),
  variantId: z.string().trim().optional(),
  movementType: z.nativeEnum(InventoryMovementType).optional(),
  startDate: z.string().trim().optional(),
  endDate: z.string().trim().optional(),
});

export type ListMovementsQuery = z.infer<typeof listMovementsQuerySchema>;

