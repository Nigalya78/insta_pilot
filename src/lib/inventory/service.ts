import { prisma } from "@/lib/prisma";
import { assertTenantAccess } from "@/lib/tenant/context";
import { TenantRole } from "@prisma/client";
import { evaluateInventoryAlert } from "./alert";
import {
  InventoryTrackingMode,
  InventoryMovementType,
  formatInventoryWithStock,
  type InventoryWithAvailableStock,
} from "./types";

export { formatInventoryWithStock };
import {
  initializeInventorySchema,
  updateInventorySettingsSchema,
  stockAdjustmentSchema,
  StockAdjustmentType,
  listInventoryQuerySchema,
  listMovementsQuerySchema,
  type InitializeInventoryInput,
  type UpdateInventorySettingsInput,
  type StockAdjustmentInput,
  type ListInventoryQuery,
  type ListMovementsQuery,
} from "./validation";

export { StockAdjustmentType };

export class InventoryNotFoundError extends Error {
  constructor(message: string = "Inventory record not found in this workspace", public statusCode: number = 404) {
    super(message);
    this.name = "InventoryNotFoundError";
  }
}

export class InventoryConflictError extends Error {
  constructor(message: string, public statusCode: number = 409) {
    super(message);
    this.name = "InventoryConflictError";
  }
}

export class InventoryValidationError extends Error {
  constructor(message: string, public statusCode: number = 400) {
    super(message);
    this.name = "InventoryValidationError";
  }
}

/**
 * 1. Initialize Inventory Record
 * Creates an inventory configuration for a product or variant.
 * Strictly verifies tenant boundaries and logs initial OPENING_STOCK movement if quantity > 0.
 */
export async function initializeInventory(
  userId: string,
  tenantSlug: string,
  input: InitializeInventoryInput
): Promise<InventoryWithAvailableStock> {
  const validated = initializeInventorySchema.parse(input);
  const context = await assertTenantAccess(userId, tenantSlug, [
    TenantRole.OWNER,
    TenantRole.ADMIN,
  ]);

  // Verify Product Ownership
  const product = await prisma.product.findUnique({
    where: { id: validated.productId },
  });

  if (!product || product.tenantId !== context.tenantId) {
    throw new InventoryNotFoundError("Product not found in this workspace", 404);
  }

  // Verify Variant Ownership (if variantId supplied)
  if (validated.variantId) {
    const variant = await prisma.productVariant.findUnique({
      where: { id: validated.variantId },
    });

    if (!variant || variant.tenantId !== context.tenantId) {
      throw new InventoryNotFoundError("Product variant not found in this workspace", 404);
    }

    if (variant.productId !== product.id) {
      throw new InventoryValidationError("Variant does not belong to the specified product", 400);
    }

    // Check for existing variant inventory record
    const existing = await prisma.inventory.findUnique({
      where: { variantId: validated.variantId },
    });

    if (existing) {
      throw new InventoryConflictError("Inventory record already exists for this variant", 409);
    }
  } else {
    // Check for existing product-level inventory record (where variantId is NULL)
    const existing = await prisma.inventory.findFirst({
      where: {
        tenantId: context.tenantId,
        productId: validated.productId,
        variantId: null,
      },
    });

    if (existing) {
      throw new InventoryConflictError("Product-level inventory record already exists for this product", 409);
    }
  }

  // Create Inventory and initial movement in database transaction
  const inventory = await prisma.$transaction(async (tx) => {
    const created = await tx.inventory.create({
      data: {
        tenantId: context.tenantId,
        productId: validated.productId,
        variantId: validated.variantId ?? null,
        trackingMode: validated.trackingMode,
        physicalQuantity: validated.physicalQuantity,
        reservedQuantity: 0,
        lowStockThreshold: validated.lowStockThreshold ?? 5,
        allowBackorders: validated.allowBackorders,
        productionDurationDays: validated.productionDurationDays ?? 3,
        preparationBufferDays: validated.preparationBufferDays ?? 0,
        weekendsCountAsWorkingDays: validated.weekendsCountAsWorkingDays ?? false,
        requiresManualApproval: validated.requiresManualApproval ?? false,
        isAcceptingOrders: validated.isAcceptingOrders ?? true,
        productionNotes: validated.productionNotes ?? null,
      },
    });

    // Record initial OPENING_STOCK movement ledger entry if physical stock is present
    if (validated.physicalQuantity > 0) {
      await tx.inventoryMovement.create({
        data: {
          tenantId: context.tenantId,
          inventoryId: created.id,
          movementType: InventoryMovementType.OPENING_STOCK,
          quantity: validated.physicalQuantity,
          previousQuantity: 0,
          newQuantity: validated.physicalQuantity,
          referenceType: "INITIALIZATION",
          referenceId: created.id,
          note: validated.openingNote ?? "Initial stock recorded upon inventory initialization",
          performedBy: userId,
        },
      });
    }

    // Evaluate stock alerts (LOW_STOCK / OUT_OF_STOCK)
    await evaluateInventoryAlert(created.id, tx);

    return created;
  });

  return formatInventoryWithStock(inventory);
}

/**
 * 2. Retrieve Inventory by Product
 * Returns all inventory records associated with a product (including all its variants).
 */
export async function getInventoryByProduct(
  userId: string,
  tenantSlug: string,
  productId: string
) {
  const context = await assertTenantAccess(userId, tenantSlug);

  const product = await prisma.product.findUnique({
    where: { id: productId },
    select: { id: true, tenantId: true, name: true, slug: true, category: true },
  });

  if (!product || product.tenantId !== context.tenantId) {
    throw new InventoryNotFoundError("Product not found in this workspace", 404);
  }

  const inventories = await prisma.inventory.findMany({
    where: {
      tenantId: context.tenantId,
      productId,
    },
    include: {
      variant: {
        select: {
          id: true,
          sku: true,
          variantName: true,
          price: true,
          isActive: true,
        },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  return {
    product: {
      id: product.id,
      name: product.name,
      slug: product.slug,
      category: product.category,
    },
    inventories: inventories.map(formatInventoryWithStock),
  };
}

/**
 * 3. Retrieve Inventory by Variant
 */
export async function getInventoryByVariant(
  userId: string,
  tenantSlug: string,
  variantId: string
) {
  const context = await assertTenantAccess(userId, tenantSlug);

  const variant = await prisma.productVariant.findUnique({
    where: { id: variantId },
    select: { id: true, tenantId: true, productId: true, sku: true, variantName: true },
  });

  if (!variant || variant.tenantId !== context.tenantId) {
    throw new InventoryNotFoundError("Product variant not found in this workspace", 404);
  }

  const inventory = await prisma.inventory.findUnique({
    where: { variantId },
    include: {
      product: {
        select: { id: true, name: true, slug: true, category: true },
      },
      variant: {
        select: { id: true, sku: true, variantName: true, price: true },
      },
    },
  });

  if (!inventory || inventory.tenantId !== context.tenantId) {
    throw new InventoryNotFoundError("No inventory configured for this variant", 404);
  }

  return formatInventoryWithStock(inventory);
}

/**
 * 4. Retrieve Inventory by ID
 */
export async function getInventoryById(
  userId: string,
  tenantSlug: string,
  inventoryId: string
) {
  const context = await assertTenantAccess(userId, tenantSlug);

  const inventory = await prisma.inventory.findUnique({
    where: { id: inventoryId },
    include: {
      product: {
        select: { id: true, name: true, slug: true, category: true },
      },
      variant: {
        select: { id: true, sku: true, variantName: true, price: true },
      },
    },
  });

  if (!inventory || inventory.tenantId !== context.tenantId) {
    throw new InventoryNotFoundError("Inventory record not found in this workspace", 404);
  }

  return formatInventoryWithStock(inventory);
}

/**
 * 5. Update Inventory Settings
 * Allows updating tracking mode, lowStockThreshold, allowBackorders, and physicalQuantity adjustment.
 */
export async function updateInventorySettings(
  userId: string,
  tenantSlug: string,
  inventoryId: string,
  input: UpdateInventorySettingsInput
) {
  const validated = updateInventorySettingsSchema.parse(input);
  const context = await assertTenantAccess(userId, tenantSlug, [
    TenantRole.OWNER,
    TenantRole.ADMIN,
  ]);

  const existing = await prisma.inventory.findUnique({
    where: { id: inventoryId },
  });

  if (!existing || existing.tenantId !== context.tenantId) {
    throw new InventoryNotFoundError("Inventory record not found in this workspace", 404);
  }

  const updated = await prisma.$transaction(async (tx) => {
    // If physicalQuantity is being explicitly adjusted
    if (
      validated.physicalQuantity !== undefined &&
      validated.physicalQuantity !== existing.physicalQuantity
    ) {
      const delta = validated.physicalQuantity - existing.physicalQuantity;

      await tx.inventoryMovement.create({
        data: {
          tenantId: context.tenantId,
          inventoryId: existing.id,
          movementType: InventoryMovementType.MANUAL_ADJUSTMENT,
          quantity: delta,
          previousQuantity: existing.physicalQuantity,
          newQuantity: validated.physicalQuantity,
          referenceType: "MANUAL_ADJUSTMENT",
          referenceId: existing.id,
          note: validated.adjustmentNote ?? `Manual quantity adjustment (${delta > 0 ? `+${delta}` : delta})`,
          performedBy: userId,
        },
      });
    }

    const updatedRecord = await tx.inventory.update({
      where: { id: inventoryId },
      data: {
        trackingMode: validated.trackingMode ?? existing.trackingMode,
        lowStockThreshold:
          validated.lowStockThreshold !== undefined
            ? validated.lowStockThreshold
            : existing.lowStockThreshold,
        allowBackorders:
          validated.allowBackorders !== undefined
            ? validated.allowBackorders
            : existing.allowBackorders,
        physicalQuantity:
          validated.physicalQuantity !== undefined
            ? validated.physicalQuantity
            : existing.physicalQuantity,
        productionDurationDays:
          validated.productionDurationDays !== undefined
            ? validated.productionDurationDays
            : existing.productionDurationDays,
        preparationBufferDays:
          validated.preparationBufferDays !== undefined
            ? validated.preparationBufferDays
            : existing.preparationBufferDays,
        weekendsCountAsWorkingDays:
          validated.weekendsCountAsWorkingDays !== undefined
            ? validated.weekendsCountAsWorkingDays
            : existing.weekendsCountAsWorkingDays,
        requiresManualApproval:
          validated.requiresManualApproval !== undefined
            ? validated.requiresManualApproval
            : existing.requiresManualApproval,
        isAcceptingOrders:
          validated.isAcceptingOrders !== undefined
            ? validated.isAcceptingOrders
            : existing.isAcceptingOrders,
        productionNotes:
          validated.productionNotes !== undefined
            ? validated.productionNotes
            : existing.productionNotes,
      },
      include: {
        product: { select: { id: true, name: true, slug: true } },
        variant: { select: { id: true, sku: true, variantName: true } },
      },
    });

    // Evaluate stock alerts based on updated settings or quantities
    await evaluateInventoryAlert(inventoryId, tx);

    return updatedRecord;
  });

  return formatInventoryWithStock(updated);
}

/**
 * 6. Quick Update Low-Stock Threshold
 */
export async function updateLowStockThreshold(
  userId: string,
  tenantSlug: string,
  inventoryId: string,
  threshold: number | null
) {
  return updateInventorySettings(userId, tenantSlug, inventoryId, {
    lowStockThreshold: threshold,
  });
}

/**
 * 7. List Workspace Inventory Records with Filtering & Search
 */
export async function listWorkspaceInventory(
  userId: string,
  tenantSlug: string,
  rawQuery?: ListInventoryQuery
) {
  const context = await assertTenantAccess(userId, tenantSlug);
  const query = listInventoryQuerySchema.parse(rawQuery ?? {});

  const where: Record<string, unknown> = {
    tenantId: context.tenantId,
  };

  if (query.trackingMode) {
    where.trackingMode = query.trackingMode;
  }

  if (query.category && query.category.trim()) {
    where.product = {
      category: { equals: query.category.trim(), mode: "insensitive" },
    };
  }

  if (query.search && query.search.trim()) {
    const s = query.search.trim();
    where.OR = [
      { product: { name: { contains: s, mode: "insensitive" } } },
      { variant: { sku: { contains: s, mode: "insensitive" } } },
      { variant: { variantName: { contains: s, mode: "insensitive" } } },
    ];
  }

  const orderBy = {
    [query.sortBy || "updatedAt"]: query.sortOrder || "desc",
  };

  const [totalCount, rawItems] = await Promise.all([
    prisma.inventory.count({ where }),
    prisma.inventory.findMany({
      where,
      skip: (query.page - 1) * query.limit,
      take: query.limit,
      orderBy,
      include: {
        product: {
          select: {
            id: true,
            name: true,
            slug: true,
            category: true,
            status: true,
            images: {
              where: { isPrimary: true },
              take: 1,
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
            isActive: true,
            images: {
              take: 1,
              select: { imageUrl: true },
            },
          },
        },
      },
    }),
  ]);

  let formatted = rawItems.map(formatInventoryWithStock);

  // In-memory filter for lowStock if requested
  if (query.lowStock === true) {
    formatted = formatted.filter(
      (item) =>
        item.trackingMode === InventoryTrackingMode.TRACK_QUANTITY &&
        item.availableQuantity <= (item.lowStockThreshold ?? 5)
    );
  } else if (query.lowStock === false) {
    formatted = formatted.filter(
      (item) =>
        item.trackingMode !== InventoryTrackingMode.TRACK_QUANTITY ||
        item.availableQuantity > (item.lowStockThreshold ?? 5)
    );
  }

  // In-memory filter for outOfStock if requested
  if (query.outOfStock === true) {
    formatted = formatted.filter(
      (item) =>
        item.trackingMode === InventoryTrackingMode.TRACK_QUANTITY &&
        item.availableQuantity <= 0
    );
  } else if (query.outOfStock === false) {
    formatted = formatted.filter(
      (item) =>
        item.trackingMode !== InventoryTrackingMode.TRACK_QUANTITY ||
        item.availableQuantity > 0
    );
  }

  return {
    items: formatted,
    pagination: {
      total: totalCount,
      page: query.page,
      limit: query.limit,
      totalPages: Math.ceil(totalCount / query.limit) || 1,
    },
  };
}

/**
 * 8. Inventory Summary & Statistics for Workspace Dashboard
 */
export async function getInventorySummary(userId: string, tenantSlug: string) {
  const context = await assertTenantAccess(userId, tenantSlug);

  const allItems = await prisma.inventory.findMany({
    where: { tenantId: context.tenantId },
    select: {
      trackingMode: true,
      physicalQuantity: true,
      reservedQuantity: true,
      lowStockThreshold: true,
    },
  });

  let totalPhysical = 0;
  let totalReserved = 0;
  let lowStockCount = 0;
  let outOfStockCount = 0;

  const byTrackingMode = {
    TRACK_QUANTITY: 0,
    MADE_TO_ORDER: 0,
    NOT_TRACKED: 0,
  };

  for (const item of allItems) {
    byTrackingMode[item.trackingMode]++;
    totalPhysical += item.physicalQuantity;
    totalReserved += item.reservedQuantity;

    if (item.trackingMode === InventoryTrackingMode.TRACK_QUANTITY) {
      const avail = Math.max(0, item.physicalQuantity - item.reservedQuantity);
      const threshold = item.lowStockThreshold ?? 5;

      if (avail <= 0) {
        outOfStockCount++;
      } else if (avail <= threshold) {
        lowStockCount++;
      }
    }
  }

  return {
    totalTrackedItems: allItems.length,
    totalPhysicalStock: totalPhysical,
    totalReservedStock: totalReserved,
    totalAvailableStock: Math.max(0, totalPhysical - totalReserved),
    lowStockCount,
    outOfStockCount,
    byTrackingMode,
  };
}

/**
 * 9. Manual Stock Adjustment
 * Executes atomic adjustments (ADD, REMOVE, CORRECTION, DAMAGED, RETURN)
 * with strict negative-stock prevention, reserved-stock protection,
 * and ledger audit trail generation.
 */
export async function adjustInventoryStock(
  userId: string,
  tenantSlug: string,
  input: StockAdjustmentInput
): Promise<{
  inventory: InventoryWithAvailableStock;
  movement: {
    id: string;
    movementType: InventoryMovementType;
    quantity: number;
    previousQuantity: number;
    newQuantity: number;
    referenceType: string | null;
    referenceId: string | null;
    note: string | null;
    performedBy: string | null;
    createdAt: Date;
  };
}> {
  const validated = stockAdjustmentSchema.parse(input);
  const context = await assertTenantAccess(userId, tenantSlug, [
    TenantRole.OWNER,
    TenantRole.ADMIN,
  ]);

  return prisma.$transaction(async (tx) => {
    // 1. Fetch existing inventory record strictly within this tenant
    const existing = await tx.inventory.findFirst({
      where: {
        id: validated.inventoryId,
        tenantId: context.tenantId,
      },
      include: {
        product: { select: { id: true, name: true, slug: true } },
        variant: { select: { id: true, sku: true, variantName: true } },
      },
    });

    if (!existing) {
      throw new InventoryNotFoundError("Inventory record not found in this workspace", 404);
    }

    if (existing.trackingMode === InventoryTrackingMode.NOT_TRACKED) {
      throw new InventoryValidationError(
        "Stock tracking is disabled for this item. Enable tracking before adjusting stock.",
        400
      );
    }

    const currentPhysical = existing.physicalQuantity;
    const reserved = existing.reservedQuantity;
    let newPhysical: number;
    let delta: number;
    let movementType: InventoryMovementType;

    // 2. Compute new physical quantity and movement type
    switch (validated.adjustmentType) {
      case StockAdjustmentType.ADD: {
        if (validated.quantity <= 0) {
          throw new InventoryValidationError("Quantity to add must be greater than zero", 400);
        }
        delta = validated.quantity;
        newPhysical = currentPhysical + delta;
        movementType = InventoryMovementType.STOCK_ADDED;
        break;
      }
      case StockAdjustmentType.REMOVE: {
        if (validated.quantity <= 0) {
          throw new InventoryValidationError("Quantity to remove must be greater than zero", 400);
        }
        delta = -validated.quantity;
        newPhysical = currentPhysical + delta;
        movementType = InventoryMovementType.STOCK_REMOVED;
        break;
      }
      case StockAdjustmentType.CORRECTION: {
        newPhysical = validated.quantity;
        delta = newPhysical - currentPhysical;
        movementType = InventoryMovementType.MANUAL_ADJUSTMENT;
        break;
      }
      case StockAdjustmentType.DAMAGED: {
        if (validated.quantity <= 0) {
          throw new InventoryValidationError("Damaged quantity must be greater than zero", 400);
        }
        delta = -validated.quantity;
        newPhysical = currentPhysical + delta;
        movementType = InventoryMovementType.DAMAGED;
        break;
      }
      case StockAdjustmentType.RETURN: {
        if (validated.quantity <= 0) {
          throw new InventoryValidationError("Returned quantity must be greater than zero", 400);
        }
        delta = validated.quantity;
        newPhysical = currentPhysical + delta;
        movementType = InventoryMovementType.RETURNED;
        break;
      }
      default: {
        throw new InventoryValidationError("Invalid adjustment type", 400);
      }
    }

    // 3. Business Rule A: Stock cannot become negative
    if (newPhysical < 0) {
      throw new InventoryValidationError(
        `Physical stock cannot become negative (Current: ${currentPhysical}, attempted reduction: ${Math.abs(delta)})`,
        400
      );
    }

    // 4. Business Rule B: Physical stock cannot be reduced below currently reserved stock
    if (newPhysical < reserved) {
      throw new InventoryValidationError(
        `Physical stock (${newPhysical}) cannot be reduced below currently reserved stock (${reserved} units reserved). Fulfill or release reservations first.`,
        400
      );
    }

    // 5. Business Rule C: Reserved stock must NEVER be modified during physical stock adjustments

    // 6. Update Inventory record
    const updated = await tx.inventory.update({
      where: { id: existing.id },
      data: {
        physicalQuantity: newPhysical,
      },
      include: {
        product: { select: { id: true, name: true, slug: true, category: true } },
        variant: { select: { id: true, sku: true, variantName: true, price: true } },
      },
    });

    // 7. Create InventoryMovement record
    const movement = await tx.inventoryMovement.create({
      data: {
        tenantId: context.tenantId,
        inventoryId: existing.id,
        movementType,
        quantity: delta,
        previousQuantity: currentPhysical,
        newQuantity: newPhysical,
        referenceType: validated.reference ? "MANUAL" : "ADJUSTMENT",
        referenceId: validated.reference ?? null,
        note: validated.reason,
        performedBy: userId,
      },
    });

    // 8. Evaluate Stock Alert (LOW_STOCK / OUT_OF_STOCK / AUTO-RESOLVE)
    await evaluateInventoryAlert(existing.id, tx);

    return {
      inventory: formatInventoryWithStock(updated),
      movement,
    };
  });
}

/**
 * 10. Retrieve Inventory Movement Ledger
 * Supports querying and filtering by product, variant, movement type, and date range.
 * Includes product/variant metadata and performer user details.
 */
export async function getInventoryMovements(
  userId: string,
  tenantSlug: string,
  inventoryId?: string,
  rawQuery?: ListMovementsQuery
) {
  const context = await assertTenantAccess(userId, tenantSlug);
  const query = listMovementsQuerySchema.parse(rawQuery ?? {});

  const effectiveInventoryId = inventoryId || query.inventoryId;

  if (effectiveInventoryId) {
    const inv = await prisma.inventory.findUnique({
      where: { id: effectiveInventoryId },
      select: { tenantId: true },
    });

    if (!inv || inv.tenantId !== context.tenantId) {
      throw new InventoryNotFoundError("Inventory record not found in this workspace", 404);
    }
  }

  const where: Record<string, unknown> = {
    tenantId: context.tenantId,
    ...(effectiveInventoryId ? { inventoryId: effectiveInventoryId } : {}),
    ...(query.movementType ? { movementType: query.movementType } : {}),
  };

  // Filter by product or variant through inventory relation
  if (query.productId || query.variantId) {
    where.inventory = {
      ...(query.productId ? { productId: query.productId } : {}),
      ...(query.variantId ? { variantId: query.variantId } : {}),
    };
  }

  // Filter by Date Range
  if (query.startDate || query.endDate) {
    const dateFilter: Record<string, Date> = {};
    if (query.startDate) {
      const d = new Date(query.startDate);
      if (!isNaN(d.getTime())) {
        dateFilter.gte = d;
      }
    }
    if (query.endDate) {
      const d = new Date(query.endDate);
      if (!isNaN(d.getTime())) {
        if (query.endDate.length === 10) {
          d.setHours(23, 59, 59, 999);
        }
        dateFilter.lte = d;
      }
    }
    if (Object.keys(dateFilter).length > 0) {
      where.createdAt = dateFilter;
    }
  }

  const [total, movements] = await Promise.all([
    prisma.inventoryMovement.count({ where }),
    prisma.inventoryMovement.findMany({
      where,
      skip: (query.page - 1) * query.limit,
      take: query.limit,
      orderBy: { createdAt: "desc" },
      include: {
        inventory: {
          select: {
            id: true,
            productId: true,
            variantId: true,
            trackingMode: true,
            product: {
              select: {
                id: true,
                name: true,
                slug: true,
                category: true,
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
        },
      },
    }),
  ]);

  // Batch resolve user names for performedBy IDs
  const userIds = Array.from(
    new Set(movements.map((m) => m.performedBy).filter(Boolean) as string[])
  );

  const users =
    userIds.length > 0
      ? await prisma.user.findMany({
          where: { id: { in: userIds } },
          select: { id: true, name: true, email: true },
        })
      : [];

  const userMap = new Map(users.map((u) => [u.id, u]));

  const enrichedMovements = movements.map((m) => ({
    ...m,
    performer: m.performedBy
      ? userMap.get(m.performedBy) || { id: m.performedBy, name: m.performedBy, email: null }
      : null,
  }));

  return {
    movements: enrichedMovements,
    pagination: {
      total,
      page: query.page,
      limit: query.limit,
      totalPages: Math.ceil(total / query.limit) || 1,
    },
  };
}
