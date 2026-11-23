import { prisma } from "@/lib/prisma";
import { assertTenantAccess } from "@/lib/tenant/context";
import {
  InventoryTrackingMode,
  InventoryAlertType,
  InventoryAlertStatus,
  TenantRole,
  type InventoryAlert,
  type Prisma,
} from "@prisma/client";

export { InventoryAlertType, InventoryAlertStatus };

export type StockStatus =
  | "IN_STOCK"
  | "LOW_STOCK"
  | "OUT_OF_STOCK"
  | "MADE_TO_ORDER"
  | "NOT_TRACKED";

export interface AlertEvaluationResult {
  inventoryId: string;
  stockStatus: StockStatus;
  availableQuantity: number;
  alert: InventoryAlert | null;
  actionTaken: "CREATED" | "RESOLVED" | "UNCHANGED" | "ESCALATED" | "DE-ESCALATED" | "IGNORED";
}

export class AlertNotFoundError extends Error {
  constructor(message: string = "Inventory alert not found in this workspace", public statusCode: number = 404) {
    super(message);
    this.name = "AlertNotFoundError";
  }
}

/**
 * Pure function to determine stock status according to business requirements:
 * Available = Physical - Reserved
 * - OUT_OF_STOCK: Available <= 0
 * - LOW_STOCK: Available > 0 and <= threshold (threshold defaults to 5 if null/undefined)
 * - IN_STOCK: Available > threshold
 *
 * MADE_TO_ORDER and NOT_TRACKED products are exempted from physical stock evaluation.
 */
export function determineStockStatus(
  physicalQuantity: number,
  reservedQuantity: number,
  lowStockThreshold: number | null | undefined,
  trackingMode: InventoryTrackingMode
): StockStatus {
  if (trackingMode === InventoryTrackingMode.MADE_TO_ORDER) {
    return "MADE_TO_ORDER";
  }
  if (trackingMode === InventoryTrackingMode.NOT_TRACKED) {
    return "NOT_TRACKED";
  }

  const available = physicalQuantity - reservedQuantity;
  const threshold = lowStockThreshold ?? 5;

  if (available <= 0) {
    return "OUT_OF_STOCK";
  }
  if (available <= threshold) {
    return "LOW_STOCK";
  }
  return "IN_STOCK";
}

type DatabaseClient = Prisma.TransactionClient | typeof prisma;

/**
 * Evaluates an individual inventory record for low stock / out of stock conditions.
 * Guarantees idempotency:
 * - At most 1 active alert per inventory item.
 * - If status is IN_STOCK, any active alerts are auto-resolved.
 * - If status transitioned between LOW_STOCK and OUT_OF_STOCK, existing active alerts are resolved and replaced.
 * - MADE_TO_ORDER / NOT_TRACKED items have active alerts resolved and no new alerts generated.
 */
export async function evaluateInventoryAlert(
  inventoryId: string,
  client: DatabaseClient = prisma
): Promise<AlertEvaluationResult> {
  const inventory = await client.inventory.findUnique({
    where: { id: inventoryId },
    include: {
      product: {
        select: {
          id: true,
          name: true,
        },
      },
      variant: {
        select: {
          id: true,
          sku: true,
          variantName: true,
        },
      },
    },
  });

  if (!inventory) {
    throw new AlertNotFoundError("Inventory record not found", 404);
  }

  const stockStatus = determineStockStatus(
    inventory.physicalQuantity,
    inventory.reservedQuantity,
    inventory.lowStockThreshold,
    inventory.trackingMode
  );

  const available = inventory.physicalQuantity - inventory.reservedQuantity;
  const threshold = inventory.lowStockThreshold ?? 5;

  // Find any current active or acknowledged alerts for this inventory item
  const existingActiveAlert = await client.inventoryAlert.findFirst({
    where: {
      inventoryId: inventory.id,
      tenantId: inventory.tenantId,
      status: { in: [InventoryAlertStatus.ACTIVE, InventoryAlertStatus.ACKNOWLEDGED] },
    },
    orderBy: { createdAt: "desc" },
  });

  const itemName = inventory.variant
    ? `${inventory.product.name} (${inventory.variant.variantName || inventory.variant.sku})`
    : inventory.product.name;

  // Case 1: Product is MADE_TO_ORDER, NOT_TRACKED, or IN_STOCK -> auto-resolve any active alerts
  if (
    inventory.trackingMode !== InventoryTrackingMode.TRACK_QUANTITY ||
    stockStatus === "IN_STOCK"
  ) {
    if (existingActiveAlert) {
      const resolved = await client.inventoryAlert.update({
        where: { id: existingActiveAlert.id },
        data: {
          status: InventoryAlertStatus.RESOLVED,
          resolvedAt: new Date(),
        },
      });
      return {
        inventoryId: inventory.id,
        stockStatus,
        availableQuantity: available,
        alert: resolved,
        actionTaken: "RESOLVED",
      };
    }
    return {
      inventoryId: inventory.id,
      stockStatus,
      availableQuantity: available,
      alert: null,
      actionTaken: "UNCHANGED",
    };
  }

  // Case 2: Product is OUT_OF_STOCK
  if (stockStatus === "OUT_OF_STOCK") {
    // If active alert already OUT_OF_STOCK, keep it unchanged (prevent duplicates)
    if (existingActiveAlert) {
      if (existingActiveAlert.alertType === InventoryAlertType.OUT_OF_STOCK) {
        return {
          inventoryId: inventory.id,
          stockStatus,
          availableQuantity: available,
          alert: existingActiveAlert,
          actionTaken: "UNCHANGED",
        };
      }

      // If active alert was LOW_STOCK, escalate to OUT_OF_STOCK
      await client.inventoryAlert.update({
        where: { id: existingActiveAlert.id },
        data: {
          status: InventoryAlertStatus.RESOLVED,
          resolvedAt: new Date(),
        },
      });
    }

    const newAlert = await client.inventoryAlert.create({
      data: {
        tenantId: inventory.tenantId,
        inventoryId: inventory.id,
        alertType: InventoryAlertType.OUT_OF_STOCK,
        message: `Out of stock: "${itemName}" has ${available <= 0 ? 0 : available} available units.`,
        status: InventoryAlertStatus.ACTIVE,
      },
    });

    return {
      inventoryId: inventory.id,
      stockStatus,
      availableQuantity: available,
      alert: newAlert,
      actionTaken: existingActiveAlert ? "ESCALATED" : "CREATED",
    };
  }

  // Case 3: Product is LOW_STOCK (available > 0 && available <= threshold)
  if (stockStatus === "LOW_STOCK") {
    // If active alert already LOW_STOCK, keep it unchanged (prevent duplicates)
    if (existingActiveAlert) {
      if (existingActiveAlert.alertType === InventoryAlertType.LOW_STOCK) {
        return {
          inventoryId: inventory.id,
          stockStatus,
          availableQuantity: available,
          alert: existingActiveAlert,
          actionTaken: "UNCHANGED",
        };
      }

      // If active alert was OUT_OF_STOCK (e.g. partial replenishment but still below threshold), de-escalate
      await client.inventoryAlert.update({
        where: { id: existingActiveAlert.id },
        data: {
          status: InventoryAlertStatus.RESOLVED,
          resolvedAt: new Date(),
        },
      });
    }

    const newAlert = await client.inventoryAlert.create({
      data: {
        tenantId: inventory.tenantId,
        inventoryId: inventory.id,
        alertType: InventoryAlertType.LOW_STOCK,
        message: `Low stock warning: "${itemName}" has ${available} available units remaining (threshold: ${threshold}).`,
        status: InventoryAlertStatus.ACTIVE,
      },
    });

    return {
      inventoryId: inventory.id,
      stockStatus,
      availableQuantity: available,
      alert: newAlert,
      actionTaken: existingActiveAlert ? "DE-ESCALATED" : "CREATED",
    };
  }

  return {
    inventoryId: inventory.id,
    stockStatus,
    availableQuantity: available,
    alert: null,
    actionTaken: "UNCHANGED",
  };
}

/**
 * Workspace-wide alert sweep evaluation.
 * Evaluates all inventory records for the given tenant and updates alerts accordingly.
 */
export async function evaluateWorkspaceAlerts(
  tenantId: string,
  client: DatabaseClient = prisma
) {
  const items = await client.inventory.findMany({
    where: { tenantId },
    select: { id: true },
  });

  const results: AlertEvaluationResult[] = [];
  for (const item of items) {
    const res = await evaluateInventoryAlert(item.id, client);
    results.push(res);
  }

  const createdCount = results.filter((r) => r.actionTaken === "CREATED").length;
  const resolvedCount = results.filter((r) => r.actionTaken === "RESOLVED").length;
  const activeAlertsCount = results.filter((r) => r.alert?.status === InventoryAlertStatus.ACTIVE).length;

  return {
    totalEvaluated: items.length,
    createdCount,
    resolvedCount,
    activeAlertsCount,
    results,
  };
}

export interface ListAlertsQuery {
  status?: InventoryAlertStatus;
  alertType?: InventoryAlertType;
  inventoryId?: string;
  page?: number;
  limit?: number;
}

/**
 * Retrieves alerts for a workspace with role-based access control and tenant isolation.
 */
export async function getWorkspaceAlerts(
  userId: string,
  tenantSlug: string,
  rawQuery?: ListAlertsQuery
) {
  const context = await assertTenantAccess(userId, tenantSlug, [
    TenantRole.OWNER,
    TenantRole.ADMIN,
    TenantRole.AGENT,
    TenantRole.VIEWER,
  ]);

  const page = Math.max(1, rawQuery?.page ?? 1);
  const limit = Math.min(100, Math.max(1, rawQuery?.limit ?? 20));
  const skip = (page - 1) * limit;

  const where: Prisma.InventoryAlertWhereInput = {
    tenantId: context.tenantId,
    ...(rawQuery?.status ? { status: rawQuery.status } : {}),
    ...(rawQuery?.alertType ? { alertType: rawQuery.alertType } : {}),
    ...(rawQuery?.inventoryId ? { inventoryId: rawQuery.inventoryId } : {}),
  };

  const [total, alerts, activeCount, lowStockActiveCount, outOfStockActiveCount] = await Promise.all([
    prisma.inventoryAlert.count({ where }),
    prisma.inventoryAlert.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: "desc" },
      include: {
        inventory: {
          include: {
            product: {
              select: {
                id: true,
                name: true,
                slug: true,
                category: true,
                images: {
                  take: 1,
                  orderBy: { displayOrder: "asc" },
                  select: { imageUrl: true },
                },
              },
            },
            variant: {
              select: {
                id: true,
                sku: true,
                variantName: true,
                price: true,
              },
            },
          },
        },
      },
    }),
    prisma.inventoryAlert.count({
      where: {
        tenantId: context.tenantId,
        status: InventoryAlertStatus.ACTIVE,
      },
    }),
    prisma.inventoryAlert.count({
      where: {
        tenantId: context.tenantId,
        status: InventoryAlertStatus.ACTIVE,
        alertType: InventoryAlertType.LOW_STOCK,
      },
    }),
    prisma.inventoryAlert.count({
      where: {
        tenantId: context.tenantId,
        status: InventoryAlertStatus.ACTIVE,
        alertType: InventoryAlertType.OUT_OF_STOCK,
      },
    }),
  ]);

  const items = alerts.map((alert) => {
    const inv = alert.inventory;
    const availableQuantity = Math.max(0, inv.physicalQuantity - inv.reservedQuantity);
    return {
      id: alert.id,
      tenantId: alert.tenantId,
      inventoryId: alert.inventoryId,
      alertType: alert.alertType,
      message: alert.message,
      status: alert.status,
      createdAt: alert.createdAt.toISOString(),
      resolvedAt: alert.resolvedAt ? alert.resolvedAt.toISOString() : null,
      inventory: {
        id: inv.id,
        trackingMode: inv.trackingMode,
        physicalQuantity: inv.physicalQuantity,
        reservedQuantity: inv.reservedQuantity,
        availableQuantity,
        lowStockThreshold: inv.lowStockThreshold,
        product: {
          id: inv.product.id,
          name: inv.product.name,
          slug: inv.product.slug,
          category: inv.product.category,
          imageUrl: inv.product.images[0]?.imageUrl || null,
        },
        variant: inv.variant
          ? {
              id: inv.variant.id,
              sku: inv.variant.sku,
              variantName: inv.variant.variantName,
              price: Number(inv.variant.price),
            }
          : null,
      },
    };
  });

  return {
    items,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    },
    counts: {
      totalActive: activeCount,
      lowStockActive: lowStockActiveCount,
      outOfStockActive: outOfStockActiveCount,
    },
  };
}

/**
 * Acknowledges an active alert.
 */
export async function acknowledgeAlert(
  userId: string,
  tenantSlug: string,
  alertId: string
) {
  const context = await assertTenantAccess(userId, tenantSlug, [
    TenantRole.OWNER,
    TenantRole.ADMIN,
    TenantRole.AGENT,
  ]);

  const alert = await prisma.inventoryAlert.findUnique({
    where: { id: alertId },
  });

  if (!alert || alert.tenantId !== context.tenantId) {
    throw new AlertNotFoundError("Inventory alert not found in this workspace", 404);
  }

  return await prisma.inventoryAlert.update({
    where: { id: alertId },
    data: { status: InventoryAlertStatus.ACKNOWLEDGED },
  });
}

/**
 * Manually marks an alert as RESOLVED.
 */
export async function resolveAlert(
  userId: string,
  tenantSlug: string,
  alertId: string
) {
  const context = await assertTenantAccess(userId, tenantSlug, [
    TenantRole.OWNER,
    TenantRole.ADMIN,
    TenantRole.AGENT,
  ]);

  const alert = await prisma.inventoryAlert.findUnique({
    where: { id: alertId },
  });

  if (!alert || alert.tenantId !== context.tenantId) {
    throw new AlertNotFoundError("Inventory alert not found in this workspace", 404);
  }

  return await prisma.inventoryAlert.update({
    where: { id: alertId },
    data: {
      status: InventoryAlertStatus.RESOLVED,
      resolvedAt: new Date(),
    },
  });
}

