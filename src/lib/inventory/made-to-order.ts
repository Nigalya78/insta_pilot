import { z } from "zod";
import { prisma } from "@/lib/prisma";

/**
 * Made-to-Order Validation Schema
 */
export const madeToOrderConfigSchema = z.object({
  productionDurationDays: z
    .number()
    .int("Production duration must be an integer number of days")
    .min(1, "Production duration must be at least 1 day")
    .max(365, "Production duration cannot exceed 365 days")
    .default(3),
  preparationBufferDays: z
    .number()
    .int("Preparation buffer must be an integer number of days")
    .min(0, "Preparation buffer cannot be negative")
    .max(180, "Preparation buffer cannot exceed 180 days")
    .default(0),
  weekendsCountAsWorkingDays: z.boolean().default(false),
  requiresManualApproval: z.boolean().default(false),
  isAcceptingOrders: z.boolean().default(true),
  productionNotes: z.string().trim().max(2000, "Production notes cannot exceed 2000 characters").optional().nullable(),
});

export type MadeToOrderConfigInput = z.infer<typeof madeToOrderConfigSchema>;

export interface MadeToOrderConfig {
  productionDurationDays: number;
  preparationBufferDays: number;
  weekendsCountAsWorkingDays: boolean;
  requiresManualApproval: boolean;
  isAcceptingOrders: boolean;
  productionNotes: string | null;
}

export const DEFAULT_MADE_TO_ORDER_CONFIG: MadeToOrderConfig = {
  productionDurationDays: 3,
  preparationBufferDays: 0,
  weekendsCountAsWorkingDays: false,
  requiresManualApproval: false,
  isAcceptingOrders: true,
  productionNotes: null,
};

/**
 * Structured Estimate Calculation Result
 */
export interface MadeToOrderEstimate {
  startDate: string; // ISO string
  timezone: string;
  isAcceptingOrders: boolean;
  requiresManualApproval: boolean;
  productionDurationDays: number;
  preparationBufferDays: number;
  weekendsCountAsWorkingDays: boolean;

  /**
   * Estimated date when manufacturing/preparation completes
   */
  estimatedProductionCompletion: string; // ISO string

  /**
   * Estimated date when the product is packaged, inspected, and ready for dispatch/pickup
   */
  estimatedDispatch: string; // ISO string

  /**
   * Explicitly null for V1: Delivery estimates require courier transit configuration
   */
  estimatedCustomerDelivery: null;

  /**
   * Transparent disclaimer explaining delivery estimate separation
   */
  deliveryDisclaimer: string;

  /**
   * Human-readable summary
   */
  summary: string;

  /**
   * Total calendar days from start to dispatch
   */
  totalCalendarDays: number;
}

/**
 * Custom Errors
 */
export class MadeToOrderValidationError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = "MadeToOrderValidationError";
    this.statusCode = statusCode;
  }
}

export class MadeToOrderOrderBlockedError extends Error {
  statusCode: number;
  constructor(message = "This made-to-order product is currently not accepting new orders.", statusCode = 400) {
    super(message);
    this.name = "MadeToOrderOrderBlockedError";
    this.statusCode = statusCode;
  }
}

/**
 * Checks whether a given Date falls on a Saturday or Sunday in the specified timezone
 */
export function isWeekendInTimezone(date: Date, timezone = "Asia/Kolkata"): boolean {
  try {
    const formatter = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      weekday: "short",
    });
    const weekday = formatter.format(date);
    return weekday === "Sat" || weekday === "Sun";
  } catch {
    const day = date.getUTCDay();
    return day === 0 || day === 6;
  }
}

/**
 * Formats a Date in a specific timezone for summary strings
 */
export function formatDateInTimezone(date: Date, timezone = "Asia/Kolkata"): string {
  try {
    return new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      weekday: "short",
      month: "short",
      day: "numeric",
      year: "numeric",
    }).format(date);
  } catch {
    return date.toDateString();
  }
}

/**
 * Adds working or calendar days starting from a given date in a specific timezone.
 * When includeWeekends is false, Saturdays and Sundays are skipped.
 */
export function addWorkingDays(
  startDate: Date,
  daysCount: number,
  timezone: string,
  includeWeekends: boolean
): Date {
  if (daysCount <= 0) {
    return new Date(startDate.getTime());
  }

  let current = new Date(startDate.getTime());
  let daysAdded = 0;

  while (daysAdded < daysCount) {
    // Advance by 1 calendar day (24 hours in ms)
    current = new Date(current.getTime() + 24 * 60 * 60 * 1000);
    if (includeWeekends || !isWeekendInTimezone(current, timezone)) {
      daysAdded++;
    }
  }

  return current;
}

/**
 * Calculates estimated completion and dispatch dates for a made-to-order item.
 * Strictly distinguishes production completion from dispatch and separates customer delivery.
 */
export function calculateEstimatedDates(params: {
  startDate?: Date | string | number;
  productionDurationDays: number;
  preparationBufferDays?: number;
  weekendsCountAsWorkingDays?: boolean;
  requiresManualApproval?: boolean;
  isAcceptingOrders?: boolean;
  timezone?: string;
}): MadeToOrderEstimate {
  const {
    productionDurationDays,
    preparationBufferDays = 0,
    weekendsCountAsWorkingDays = false,
    requiresManualApproval = false,
    isAcceptingOrders = true,
    timezone = "Asia/Kolkata",
  } = params;

  if (productionDurationDays < 1 || !Number.isInteger(productionDurationDays)) {
    throw new MadeToOrderValidationError(
      `Invalid production duration: ${productionDurationDays}. Production duration must be an integer >= 1 day.`
    );
  }

  if (preparationBufferDays < 0 || !Number.isInteger(preparationBufferDays)) {
    throw new MadeToOrderValidationError(
      `Invalid preparation buffer: ${preparationBufferDays}. Preparation buffer cannot be negative.`
    );
  }

  const start = params.startDate ? new Date(params.startDate) : new Date();
  if (isNaN(start.getTime())) {
    throw new MadeToOrderValidationError("Invalid start date provided.");
  }

  // 1. Calculate Estimated Production Completion
  const productionCompletion = addWorkingDays(
    start,
    productionDurationDays,
    timezone,
    weekendsCountAsWorkingDays
  );

  // 2. Calculate Estimated Dispatch (Production Completion + Preparation Buffer)
  const estimatedDispatch =
    preparationBufferDays > 0
      ? addWorkingDays(
          productionCompletion,
          preparationBufferDays,
          timezone,
          weekendsCountAsWorkingDays
        )
      : new Date(productionCompletion.getTime());

  // 3. Compute total calendar days
  const msDiff = estimatedDispatch.getTime() - start.getTime();
  const totalCalendarDays = Math.max(1, Math.round(msDiff / (24 * 60 * 60 * 1000)));

  // 4. Build clear human summary
  const prodDateStr = formatDateInTimezone(productionCompletion, timezone);
  const dispatchDateStr = formatDateInTimezone(estimatedDispatch, timezone);

  let summary = `Production estimated complete on ${prodDateStr}. Ready for dispatch on ${dispatchDateStr}.`;
  if (requiresManualApproval) {
    summary += " (Requires seller approval before production commences).";
  }
  if (!isAcceptingOrders) {
    summary = `[PAUSED] Item is currently not accepting new orders. (${summary})`;
  }

  return {
    startDate: start.toISOString(),
    timezone,
    isAcceptingOrders,
    requiresManualApproval,
    productionDurationDays,
    preparationBufferDays,
    weekendsCountAsWorkingDays,
    estimatedProductionCompletion: productionCompletion.toISOString(),
    estimatedDispatch: estimatedDispatch.toISOString(),
    estimatedCustomerDelivery: null,
    deliveryDisclaimer:
      "Estimated customer delivery requires courier transit configuration and is not estimated by InstaPilot V1.",
    summary,
    totalCalendarDays,
  };
}

/**
 * Validates whether an incoming order can be accepted for a Made-to-Order item.
 * Enforces business rules for inactive products and flags items requiring approval.
 */
export function validateMadeToOrderForNewOrder(item: {
  trackingMode?: string;
  isAcceptingOrders?: boolean | null;
  requiresManualApproval?: boolean | null;
}): {
  canAcceptOrder: boolean;
  requiresApproval: boolean;
  reason?: string;
} {
  if (item.trackingMode === "MADE_TO_ORDER") {
    if (item.isAcceptingOrders === false) {
      return {
        canAcceptOrder: false,
        requiresApproval: false,
        reason: "This made-to-order item is temporarily not accepting new orders.",
      };
    }
  }

  return {
    canAcceptOrder: true,
    requiresApproval: Boolean(item.requiresManualApproval),
  };
}

/**
 * Retrieves the business profile timezone for a tenant from database.
 * Defaults to 'Asia/Kolkata' if profile is absent.
 */
export async function getTenantBusinessTimezone(tenantId: string): Promise<string> {
  const profile = await prisma.businessProfile.findUnique({
    where: { tenantId },
    select: { timezone: true },
  });
  return profile?.timezone || "Asia/Kolkata";
}

/**
 * Retrieves an inventory record and computes its live Made-to-Order estimate.
 */
export async function getInventoryMadeToOrderEstimate(
  inventoryId: string,
  tenantId: string,
  orderDate?: Date
): Promise<MadeToOrderEstimate> {
  const [inv, timezone] = await Promise.all([
    prisma.inventory.findUnique({
      where: { id: inventoryId },
      include: {
        product: { select: { id: true, name: true } },
        variant: { select: { id: true, variantName: true, sku: true } },
      },
    }),
    getTenantBusinessTimezone(tenantId),
  ]);

  if (!inv || inv.tenantId !== tenantId) {
    throw new MadeToOrderValidationError("Inventory record not found in this workspace", 404);
  }

  return calculateEstimatedDates({
    startDate: orderDate || new Date(),
    productionDurationDays: inv.productionDurationDays ?? 3,
    preparationBufferDays: inv.preparationBufferDays ?? 0,
    weekendsCountAsWorkingDays: inv.weekendsCountAsWorkingDays ?? false,
    requiresManualApproval: inv.requiresManualApproval ?? false,
    isAcceptingOrders: inv.isAcceptingOrders ?? true,
    timezone,
  });
}

