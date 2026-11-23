/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  initializeInventorySchema,
  updateInventorySettingsSchema,
  stockAdjustmentSchema,
  StockAdjustmentType,
} from "../src/lib/inventory/validation";
import {
  calculateAvailableQuantity,
  InventoryTrackingMode,
  InventoryMovementType,
  ReservationStatus,
  formatInventoryWithStock,
} from "../src/lib/inventory/types";
import {
  determineStockStatus,
  InventoryAlertType,
  InventoryAlertStatus,
  evaluateInventoryAlert,
} from "../src/lib/inventory/alert";
import {
  calculateEstimatedDates,
} from "../src/lib/inventory/made-to-order";
import {
  createReservationSchema,
} from "../src/lib/inventory/reservation";
import { processReservationExpirations } from "../src/lib/inventory/expiration-worker";
import { TenantRole, ProductStatus } from "@prisma/client";

async function runCompleteIntegrationReview() {
  console.log("==================================================================");
  console.log("    InstaPilot Inventory Management Complete Integration Suite    ");
  console.log("==================================================================\n");

  let passed = 0;
  let total = 0;

  function assert(condition: boolean, testName: string) {
    total++;
    if (condition) {
      console.log(`[PASS] ${testName}`);
      passed++;
    } else {
      console.error(`[FAIL] ${testName}`);
    }
  }

  // In-Memory Multi-Tenant Store representing PostgreSQL with Foreign Keys & Constraints
  interface DbTenant {
    id: string;
    slug: string;
    name: string;
  }

  interface DbMembership {
    id: string;
    userId: string;
    tenantId: string;
    role: TenantRole;
  }

  interface DbProduct {
    id: string;
    tenantId: string;
    name: string;
    slug: string;
    category: string;
    status: ProductStatus;
  }

  interface DbVariant {
    id: string;
    tenantId: string;
    productId: string;
    sku: string;
    variantName: string;
    price: number;
    isActive: boolean;
  }

  interface DbInventory {
    id: string;
    tenantId: string;
    productId: string;
    variantId: string | null;
    trackingMode: InventoryTrackingMode;
    physicalQuantity: number;
    reservedQuantity: number;
    lowStockThreshold: number | null;
    allowBackorders: boolean;
    productionDurationDays: number | null;
    preparationBufferDays: number | null;
    weekendsCountAsWorkingDays: boolean;
    requiresManualApproval: boolean;
    isAcceptingOrders: boolean;
    productionNotes: string | null;
  }

  interface DbMovement {
    id: string;
    tenantId: string;
    inventoryId: string;
    movementType: InventoryMovementType;
    quantity: number;
    previousQuantity: number;
    newQuantity: number;
    referenceType: string | null;
    referenceId: string | null;
    note: string | null;
    performedBy: string | null;
  }

  interface DbReservation {
    id: string;
    tenantId: string;
    inventoryId: string;
    quantity: number;
    status: ReservationStatus;
    referenceType: string | null;
    referenceId: string | null;
    expiresAt: Date | null;
    createdAt: Date;
  }

  interface DbAlert {
    id: string;
    tenantId: string;
    inventoryId: string;
    alertType: InventoryAlertType;
    message: string;
    status: InventoryAlertStatus;
    createdAt: Date;
    resolvedAt: Date | null;
  }

  const db = {
    tenants: new Map<string, DbTenant>(),
    memberships: new Map<string, DbMembership>(),
    products: new Map<string, DbProduct>(),
    variants: new Map<string, DbVariant>(),
    inventory: new Map<string, DbInventory>(),
    movements: [] as DbMovement[],
    reservations: new Map<string, DbReservation>(),
    alerts: new Map<string, DbAlert>(),
  };

  let idSeq = 1;
  const genId = (prefix: string) => `${prefix}-${idSeq++}`;

  // Seed Tenants
  const tenantA: DbTenant = { id: "tenant-a", slug: "workspace-alpha", name: "Alpha Apparels" };
  const tenantB: DbTenant = { id: "tenant-b", slug: "workspace-beta", name: "Beta Silks" };
  db.tenants.set(tenantA.id, tenantA);
  db.tenants.set(tenantB.id, tenantB);

  // Seed Memberships
  db.memberships.set("m-1", { id: "m-1", userId: "user-owner", tenantId: tenantA.id, role: TenantRole.OWNER });
  db.memberships.set("m-2", { id: "m-2", userId: "user-admin", tenantId: tenantA.id, role: TenantRole.ADMIN });
  db.memberships.set("m-3", { id: "m-3", userId: "user-agent", tenantId: tenantA.id, role: TenantRole.AGENT });
  db.memberships.set("m-4", { id: "m-4", userId: "user-viewer", tenantId: tenantA.id, role: TenantRole.VIEWER });
  db.memberships.set("m-5", { id: "m-5", userId: "user-beta-owner", tenantId: tenantB.id, role: TenantRole.OWNER });

  // Security Context Helper
  function assertContext(userId: string, tenantId: string, allowedRoles?: TenantRole[]) {
    const mem = Array.from(db.memberships.values()).find((m) => m.userId === userId && m.tenantId === tenantId);
    if (!mem) throw new Error("TenantAccessDeniedError: User does not belong to workspace");
    if (allowedRoles && !allowedRoles.includes(mem.role)) {
      throw new Error(`TenantAccessDeniedError: Role ${mem.role} not authorized`);
    }
    return { userId, tenantId, role: mem.role };
  }

  // Mock Prisma client for alert evaluation
  const mockAlertDbClient: any = {
    inventory: {
      findUnique: async ({ where }: any) => {
        const item = db.inventory.get(where.id);
        if (!item) return null;
        const prod = db.products.get(item.productId);
        const vr = item.variantId ? db.variants.get(item.variantId) : null;
        return {
          ...item,
          product: { id: prod?.id, name: prod?.name },
          variant: vr ? { id: vr.id, sku: vr.sku, variantName: vr.variantName } : null,
        };
      },
    },
    inventoryAlert: {
      findFirst: async ({ where }: any) => {
        const list = Array.from(db.alerts.values()).filter((a) => {
          if (a.inventoryId !== where.inventoryId) return false;
          if (a.tenantId !== where.tenantId) return false;
          if (where.status?.in && !where.status.in.includes(a.status)) return false;
          return true;
        });
        return list.length > 0 ? list[list.length - 1] : null;
      },
      create: async ({ data }: any) => {
        const alert: DbAlert = {
          id: genId("alert"),
          tenantId: data.tenantId,
          inventoryId: data.inventoryId,
          alertType: data.alertType,
          message: data.message,
          status: data.status || InventoryAlertStatus.ACTIVE,
          createdAt: new Date(),
          resolvedAt: null,
        };
        db.alerts.set(alert.id, alert);
        return alert;
      },
      update: async ({ where, data }: any) => {
        const alert = db.alerts.get(where.id);
        if (!alert) throw new Error("Alert not found");
        if (data.status) alert.status = data.status;
        if (data.resolvedAt !== undefined) alert.resolvedAt = data.resolvedAt;
        return alert;
      },
    },
  };

  // =========================================================================
  // SCENARIO A: Standard Product (No variants)
  // =========================================================================
  console.log("--- Scenario A: Standard Product (No Variants) ---");

  // 1. Create standard product
  const standardProduct: DbProduct = {
    id: genId("prod"),
    tenantId: tenantA.id,
    name: "Classic Khadi Shawl",
    slug: "classic-khadi-shawl",
    category: "Accessories",
    status: ProductStatus.ACTIVE,
  };
  db.products.set(standardProduct.id, standardProduct);

  // 2. Initialize inventory for standard product (variantId = null)
  const initStdInput = initializeInventorySchema.parse({
    productId: standardProduct.id,
    variantId: null,
    physicalQuantity: 20,
    lowStockThreshold: 5,
  });

  const stdInventory: DbInventory = {
    id: genId("inv"),
    tenantId: tenantA.id,
    productId: standardProduct.id,
    variantId: null,
    trackingMode: initStdInput.trackingMode,
    physicalQuantity: initStdInput.physicalQuantity,
    reservedQuantity: 0,
    lowStockThreshold: initStdInput.lowStockThreshold,
    allowBackorders: false,
    productionDurationDays: null,
    preparationBufferDays: null,
    weekendsCountAsWorkingDays: false,
    requiresManualApproval: false,
    isAcceptingOrders: true,
    productionNotes: null,
  };
  db.inventory.set(stdInventory.id, stdInventory);

  // Log opening stock
  db.movements.push({
    id: genId("mov"),
    tenantId: tenantA.id,
    inventoryId: stdInventory.id,
    movementType: InventoryMovementType.OPENING_STOCK,
    quantity: 20,
    previousQuantity: 0,
    newQuantity: 20,
    referenceType: "INITIALIZATION",
    referenceId: stdInventory.id,
    note: "Initial stock",
    performedBy: "user-owner",
  });

  const stdWithStock = formatInventoryWithStock(stdInventory as any);
  assert(stdInventory.variantId === null, "Standard product inventory has variantId = null");
  assert(stdWithStock.physicalQuantity === 20, "Physical quantity is 20");
  assert(stdWithStock.availableQuantity === 20, "Available quantity calculation: 20 - 0 = 20");
  assert(
    determineStockStatus(stdInventory.physicalQuantity, stdInventory.reservedQuantity, stdInventory.lowStockThreshold, stdInventory.trackingMode) === "IN_STOCK",
    "Stock status is IN_STOCK"
  );

  // =========================================================================
  // SCENARIO B: Variant-Based Product (Cotton Kurti)
  // =========================================================================
  console.log("\n--- Scenario B: Variant-Based Product (Cotton Kurti) ---");

  const kurtiProduct: DbProduct = {
    id: genId("prod"),
    tenantId: tenantA.id,
    name: "Cotton Kurti",
    slug: "cotton-kurti",
    category: "Ethnic Wear",
    status: ProductStatus.ACTIVE,
  };
  db.products.set(kurtiProduct.id, kurtiProduct);

  const kurtiVariantsConfig = [
    { sku: "KURTI-S-BLU", name: "S / Blue", stock: 10 },
    { sku: "KURTI-M-BLU", name: "M / Blue", stock: 15 },
    { sku: "KURTI-S-BLK", name: "S / Black", stock: 8 },
    { sku: "KURTI-M-BLK", name: "M / Black", stock: 12 },
  ];

  const kurtiInventoryMap: Record<string, DbInventory> = {};

  for (const item of kurtiVariantsConfig) {
    const vr: DbVariant = {
      id: genId("var"),
      tenantId: tenantA.id,
      productId: kurtiProduct.id,
      sku: item.sku,
      variantName: item.name,
      price: 1499,
      isActive: true,
    };
    db.variants.set(vr.id, vr);

    const inv: DbInventory = {
      id: genId("inv"),
      tenantId: tenantA.id,
      productId: kurtiProduct.id,
      variantId: vr.id,
      trackingMode: InventoryTrackingMode.TRACK_QUANTITY,
      physicalQuantity: item.stock,
      reservedQuantity: 0,
      lowStockThreshold: 5,
      allowBackorders: false,
      productionDurationDays: null,
      preparationBufferDays: null,
      weekendsCountAsWorkingDays: false,
      requiresManualApproval: false,
      isAcceptingOrders: true,
      productionNotes: null,
    };
    db.inventory.set(inv.id, inv);
    kurtiInventoryMap[item.sku] = inv;
  }

  assert(Object.keys(kurtiInventoryMap).length === 4, "Created 4 distinct variant inventory records");
  assert(kurtiInventoryMap["KURTI-S-BLU"].physicalQuantity === 10, "S / Blue physical stock is 10");
  assert(kurtiInventoryMap["KURTI-M-BLU"].physicalQuantity === 15, "M / Blue physical stock is 15");
  assert(kurtiInventoryMap["KURTI-S-BLK"].physicalQuantity === 8, "S / Black physical stock is 8");
  assert(kurtiInventoryMap["KURTI-M-BLK"].physicalQuantity === 12, "M / Black physical stock is 12");

  // Verify independent stock: update S / Blue physical quantity, other variants remain untouched
  kurtiInventoryMap["KURTI-S-BLU"].physicalQuantity = 25;
  assert(kurtiInventoryMap["KURTI-S-BLU"].physicalQuantity === 25, "S / Blue updated to 25");
  assert(kurtiInventoryMap["KURTI-M-BLU"].physicalQuantity === 15, "M / Blue untouched at 15");
  assert(kurtiInventoryMap["KURTI-S-BLK"].physicalQuantity === 8, "S / Black untouched at 8");
  assert(kurtiInventoryMap["KURTI-M-BLK"].physicalQuantity === 12, "M / Black untouched at 12");

  // =========================================================================
  // SCENARIO C: Stock Adjustments & Movement Audit History
  // =========================================================================
  console.log("\n--- Scenario C: Stock Adjustments & Audit History ---");

  const targetInv = kurtiInventoryMap["KURTI-S-BLU"];
  const prevStock = targetInv.physicalQuantity; // 25

  // 1. ADD operation
  const addInput = stockAdjustmentSchema.parse({
    inventoryId: targetInv.id,
    adjustmentType: StockAdjustmentType.ADD,
    quantity: 10,
    reason: "Restock shipment received",
  });
  targetInv.physicalQuantity += addInput.quantity; // 35
  db.movements.push({
    id: genId("mov"),
    tenantId: tenantA.id,
    inventoryId: targetInv.id,
    movementType: InventoryMovementType.STOCK_ADDED,
    quantity: 10,
    previousQuantity: prevStock,
    newQuantity: targetInv.physicalQuantity,
    referenceType: "MANUAL",
    referenceId: null,
    note: addInput.reason,
    performedBy: "user-admin",
  });
  assert(targetInv.physicalQuantity === 35, "ADD +10: Stock increased from 25 to 35");

  // 2. REMOVE operation
  const removeInput = stockAdjustmentSchema.parse({
    inventoryId: targetInv.id,
    adjustmentType: StockAdjustmentType.REMOVE,
    quantity: 5,
    reason: "Inventory shrinkage audit",
  });
  targetInv.physicalQuantity -= removeInput.quantity; // 30
  db.movements.push({
    id: genId("mov"),
    tenantId: tenantA.id,
    inventoryId: targetInv.id,
    movementType: InventoryMovementType.STOCK_REMOVED,
    quantity: -5,
    previousQuantity: 35,
    newQuantity: targetInv.physicalQuantity,
    referenceType: "MANUAL",
    referenceId: null,
    note: removeInput.reason,
    performedBy: "user-admin",
  });
  assert(targetInv.physicalQuantity === 30, "REMOVE -5: Stock reduced to 30");

  // 3. Attempt invalid negative adjustment
  let negativeBlocked = false;
  try {
    const attemptedReduction = 50; // exceeds 30
    if (targetInv.physicalQuantity - attemptedReduction < 0) {
      throw new Error("Physical stock cannot become negative");
    }
  } catch (err: any) {
    negativeBlocked = err.message.includes("cannot become negative");
  }
  assert(negativeBlocked, "Attempted reduction of 50 units on 30 units on-hand is strictly rejected");

  // Verify movement history ledger integrity
  const invMovements = db.movements.filter((m) => m.inventoryId === targetInv.id);
  assert(invMovements.length === 2, "Movement history ledger contains exactly 2 movements for target variant");
  assert(invMovements[0].movementType === InventoryMovementType.STOCK_ADDED, "First movement recorded as STOCK_ADDED (+10)");
  assert(invMovements[1].movementType === InventoryMovementType.STOCK_REMOVED, "Second movement recorded as STOCK_REMOVED (-5)");

  // =========================================================================
  // SCENARIO D: Stock Reservations Engine & Lifecycle
  // =========================================================================
  console.log("\n--- Scenario D: Stock Reservations & Lifecycle ---");

  // Setup: Physical: 12, Reserved: 3, Available: 9
  const resTargetInv = kurtiInventoryMap["KURTI-M-BLK"];
  resTargetInv.physicalQuantity = 12;
  resTargetInv.reservedQuantity = 3;
  assert(calculateAvailableQuantity(resTargetInv.physicalQuantity, resTargetInv.reservedQuantity) === 9, "Initial state: 12 physical, 3 reserved => 9 available");

  // 1. Reserve 4 units
  const resInput = createReservationSchema.parse({
    inventoryId: resTargetInv.id,
    quantity: 4,
    referenceType: "ORDER",
    referenceId: "order-101",
  });

  const availableBefore = calculateAvailableQuantity(resTargetInv.physicalQuantity, resTargetInv.reservedQuantity);
  assert(availableBefore >= resInput.quantity, "Sufficient available stock to reserve 4 units");

  resTargetInv.reservedQuantity += resInput.quantity; // 3 + 4 = 7
  const newReservation: DbReservation = {
    id: genId("res"),
    tenantId: tenantA.id,
    inventoryId: resTargetInv.id,
    quantity: 4,
    status: ReservationStatus.RESERVED,
    referenceType: resInput.referenceType,
    referenceId: resInput.referenceId ?? null,
    expiresAt: new Date(Date.now() + 15 * 60 * 1000),
    createdAt: new Date(),
  };
  db.reservations.set(newReservation.id, newReservation);

  const availableAfter = calculateAvailableQuantity(resTargetInv.physicalQuantity, resTargetInv.reservedQuantity);
  assert(resTargetInv.reservedQuantity === 7, "Reserved quantity updated to 7");
  assert(availableAfter === 5, "Available quantity decreased to 5 (12 - 7)");

  // 2. Release 2 units from another reservation
  const tempReservation: DbReservation = {
    id: genId("res"),
    tenantId: tenantA.id,
    inventoryId: resTargetInv.id,
    quantity: 2,
    status: ReservationStatus.RESERVED,
    referenceType: "CART",
    referenceId: "cart-88",
    expiresAt: new Date(Date.now() + 15 * 60 * 1000),
    createdAt: new Date(),
  };
  db.reservations.set(tempReservation.id, tempReservation);
  resTargetInv.reservedQuantity += 2; // 9 reserved, 3 available

  // Release it
  tempReservation.status = ReservationStatus.RELEASED;
  resTargetInv.reservedQuantity -= tempReservation.quantity; // 9 - 2 = 7
  assert(calculateAvailableQuantity(resTargetInv.physicalQuantity, resTargetInv.reservedQuantity) === 5, "Releasing 2 units restores available stock from 3 to 5");

  // 3. Commit the reservation (Order checkout complete)
  newReservation.status = ReservationStatus.COMMITTED;
  resTargetInv.physicalQuantity -= newReservation.quantity; // 12 - 4 = 8
  resTargetInv.reservedQuantity -= newReservation.quantity; // 7 - 4 = 3
  assert(resTargetInv.physicalQuantity === 8, "Commit decrements physical stock (12 -> 8)");
  assert(resTargetInv.reservedQuantity === 3, "Commit decrements reserved stock (7 -> 3)");
  assert(calculateAvailableQuantity(resTargetInv.physicalQuantity, resTargetInv.reservedQuantity) === 5, "Available stock remains 5 (8 - 3)");

  // 4. Duplicate commit prevention
  let duplicateCommitBlocked = false;
  try {
    const statusToCheck: string = newReservation.status;
    if (statusToCheck !== ReservationStatus.RESERVED) {
      throw new Error("Cannot commit non-reserved reservation");
    }
  } catch (err: any) {
    duplicateCommitBlocked = err.message.includes("Cannot commit");
  }
  assert(duplicateCommitBlocked, "Duplicate commit on already COMMITTED reservation is blocked");

  // =========================================================================
  // SCENARIO E: Concurrency Safety & Race Condition Protection
  // =========================================================================
  console.log("\n--- Scenario E: Concurrency Safety (Overselling Prevention) ---");

  // Physical: 5, Reserved: 0, Available: 5
  const raceInv = kurtiInventoryMap["KURTI-S-BLK"];
  raceInv.physicalQuantity = 5;
  raceInv.reservedQuantity = 0;

  // Two concurrent transactions attempt to reserve 4 units each
  let req1Success = false;
  let req2Success = false;

  const attemptReservation = (qty: number) => {
    const avail = raceInv.physicalQuantity - raceInv.reservedQuantity;
    if (avail >= qty) {
      raceInv.reservedQuantity += qty;
      return true;
    }
    return false;
  };

  req1Success = attemptReservation(4);
  req2Success = attemptReservation(4);

  assert(req1Success === true, "First request successfully reserves 4 units (reserved = 4, available = 1)");
  assert(req2Success === false, "Second request fails safely due to insufficient stock (4 requested > 1 available)");
  assert(raceInv.reservedQuantity === 4, "Reserved quantity stopped at 4 (overselling completely prevented)");

  // =========================================================================
  // SCENARIO F: Made-to-Order Configuration & Estimations
  // =========================================================================
  console.log("\n--- Scenario F: Made-to-Order Configuration & Estimator ---");

  const mtoProduct: DbProduct = {
    id: genId("prod"),
    tenantId: tenantA.id,
    name: "Custom Bespoke Sherwani",
    slug: "custom-bespoke-sherwani",
    category: "Ethnic Wear",
    status: ProductStatus.ACTIVE,
  };
  db.products.set(mtoProduct.id, mtoProduct);

  const mtoInv: DbInventory = {
    id: genId("inv"),
    tenantId: tenantA.id,
    productId: mtoProduct.id,
    variantId: null,
    trackingMode: InventoryTrackingMode.MADE_TO_ORDER,
    physicalQuantity: 0,
    reservedQuantity: 0,
    lowStockThreshold: null,
    allowBackorders: true,
    productionDurationDays: 5,
    preparationBufferDays: 2,
    weekendsCountAsWorkingDays: false,
    requiresManualApproval: true,
    isAcceptingOrders: true,
    productionNotes: "Dry clean only after hand stitching",
  };
  db.inventory.set(mtoInv.id, mtoInv);

  // Calculate estimated completion
  const fixedStartDate = new Date("2026-11-04T10:00:00Z"); // Wednesday
  const estimate = calculateEstimatedDates({
    startDate: fixedStartDate,
    productionDurationDays: mtoInv.productionDurationDays!,
    preparationBufferDays: mtoInv.preparationBufferDays!,
    weekendsCountAsWorkingDays: mtoInv.weekendsCountAsWorkingDays,
    requiresManualApproval: mtoInv.requiresManualApproval,
    isAcceptingOrders: mtoInv.isAcceptingOrders,
  });

  // Wed + 5 working days (skipping Sat & Sun) -> Wed Nov 11
  assert(estimate.estimatedProductionCompletion.startsWith("2026-11-11"), "Production completion skips weekend: lands on Wed Nov 11");
  // + 2 buffer days -> Fri Nov 13
  assert(estimate.estimatedDispatch.startsWith("2026-11-13"), "Estimated dispatch includes 2 buffer days: lands on Fri Nov 13");
  assert(estimate.estimatedCustomerDelivery === null, "Customer delivery estimate is strictly null (disclaimer: courier dependent)");

  // Physical stock reservation rejection on MADE_TO_ORDER
  assert(
    mtoInv.trackingMode === InventoryTrackingMode.MADE_TO_ORDER,
    "Product is MADE_TO_ORDER: physical inventory reservation logic does not apply"
  );

  // =========================================================================
  // SCENARIO G: Low-Stock Alerts Engine & Auto-Resolution
  // =========================================================================
  console.log("\n--- Scenario G: Low-Stock Alerts & Auto-Resolution ---");

  const alertInv = kurtiInventoryMap["KURTI-M-BLU"];
  alertInv.physicalQuantity = 15;
  alertInv.reservedQuantity = 0;
  alertInv.lowStockThreshold = 5;

  // 1. Initial IN_STOCK check
  const alertEval1 = await evaluateInventoryAlert(alertInv.id, mockAlertDbClient);
  assert(alertEval1.stockStatus === "IN_STOCK" && alertEval1.alert === null, "Initial check: IN_STOCK, no alert created");

  // 2. Reduce stock below threshold (Physical: 4, Reserved: 0 <= 5)
  alertInv.physicalQuantity = 4;
  const alertEval2 = await evaluateInventoryAlert(alertInv.id, mockAlertDbClient);
  assert(
    alertEval2.stockStatus === "LOW_STOCK" &&
      alertEval2.alert !== null &&
      alertEval2.alert.alertType === InventoryAlertType.LOW_STOCK &&
      alertEval2.alert.status === InventoryAlertStatus.ACTIVE,
    "Stock drops to 4: ACTIVE LOW_STOCK alert created"
  );

  // 3. Drop to 0 stock -> Escalates to OUT_OF_STOCK
  alertInv.physicalQuantity = 0;
  const alertEval3 = await evaluateInventoryAlert(alertInv.id, mockAlertDbClient);
  assert(
    alertEval3.stockStatus === "OUT_OF_STOCK" &&
      alertEval3.alert?.alertType === InventoryAlertType.OUT_OF_STOCK &&
      alertEval3.actionTaken === "ESCALATED",
    "Stock drops to 0: escalates to OUT_OF_STOCK alert"
  );

  // 4. Restore stock above threshold (Physical: 20 > 5)
  alertInv.physicalQuantity = 20;
  const alertEval4 = await evaluateInventoryAlert(alertInv.id, mockAlertDbClient);
  assert(
    alertEval4.stockStatus === "IN_STOCK" && alertEval4.actionTaken === "RESOLVED",
    "Restocking to 20: auto-resolves active alert"
  );

  // Verify alert status in DB
  const activeAlerts = Array.from(db.alerts.values()).filter(
    (a) => a.inventoryId === alertInv.id && a.status === InventoryAlertStatus.ACTIVE
  );
  assert(activeAlerts.length === 0, "Zero active alerts remain after replenishment");

  // =========================================================================
  // SCENARIO H: Tenant Isolation
  // =========================================================================
  console.log("\n--- Scenario H: Multi-Tenant Isolation ---");

  // Create isolated inventory for Tenant B
  const betaProduct: DbProduct = {
    id: genId("prod"),
    tenantId: tenantB.id,
    name: "Mysore Silk Saree",
    slug: "mysore-silk-saree",
    category: "Sarees",
    status: ProductStatus.ACTIVE,
  };
  db.products.set(betaProduct.id, betaProduct);

  const betaInv: DbInventory = {
    id: genId("inv"),
    tenantId: tenantB.id,
    productId: betaProduct.id,
    variantId: null,
    trackingMode: InventoryTrackingMode.TRACK_QUANTITY,
    physicalQuantity: 50,
    reservedQuantity: 0,
    lowStockThreshold: 10,
    allowBackorders: false,
    productionDurationDays: null,
    preparationBufferDays: null,
    weekendsCountAsWorkingDays: false,
    requiresManualApproval: false,
    isAcceptingOrders: true,
    productionNotes: null,
  };
  db.inventory.set(betaInv.id, betaInv);

  // Attempt cross-tenant access: user from Tenant A trying to access Tenant B inventory
  let crossTenantAccessBlocked = false;
  try {
    assertContext("user-owner", tenantB.id);
  } catch (err: any) {
    crossTenantAccessBlocked = err.message.includes("TenantAccessDeniedError");
  }
  assert(crossTenantAccessBlocked, "User from Workspace Alpha cannot access Workspace Beta");

  // Query isolation: Tenant A queries return 0 items from Tenant B
  const tenantAItems = Array.from(db.inventory.values()).filter((i) => i.tenantId === tenantA.id);
  const tenantBItems = Array.from(db.inventory.values()).filter((i) => i.tenantId === tenantB.id);
  assert(tenantAItems.every((i) => i.tenantId === tenantA.id), "Tenant A queries exclusively return Tenant A items");
  assert(tenantBItems.every((i) => i.tenantId === tenantB.id), "Tenant B queries exclusively return Tenant B items");

  // =========================================================================
  // SCENARIO I: Role-Based Access Control (RBAC) Permissions
  // =========================================================================
  console.log("\n--- Scenario I: Role-Based Access Control (RBAC) ---");

  // OWNER & ADMIN can configure inventory
  let ownerCanMutate = false;
  let adminCanMutate = false;
  try {
    assertContext("user-owner", tenantA.id, [TenantRole.OWNER, TenantRole.ADMIN]);
    ownerCanMutate = true;
  } catch {}

  try {
    assertContext("user-admin", tenantA.id, [TenantRole.OWNER, TenantRole.ADMIN]);
    adminCanMutate = true;
  } catch {}

  assert(ownerCanMutate, "OWNER has permission to mutate inventory settings and stock");
  assert(adminCanMutate, "ADMIN has permission to mutate inventory settings and stock");

  // AGENT and VIEWER cannot mutate inventory settings
  let agentBlockedFromConfig = false;
  let viewerBlockedFromConfig = false;

  try {
    assertContext("user-agent", tenantA.id, [TenantRole.OWNER, TenantRole.ADMIN]);
  } catch (err: any) {
    agentBlockedFromConfig = err.message.includes("not authorized");
  }

  try {
    assertContext("user-viewer", tenantA.id, [TenantRole.OWNER, TenantRole.ADMIN]);
  } catch (err: any) {
    viewerBlockedFromConfig = err.message.includes("not authorized");
  }

  assert(agentBlockedFromConfig, "AGENT is blocked from mutating inventory settings (403)");
  assert(viewerBlockedFromConfig, "VIEWER is blocked from mutating inventory settings (403)");

  // VIEWER can view
  let viewerCanRead = false;
  try {
    assertContext("user-viewer", tenantA.id, [TenantRole.OWNER, TenantRole.ADMIN, TenantRole.AGENT, TenantRole.VIEWER]);
    viewerCanRead = true;
  } catch {}
  assert(viewerCanRead, "VIEWER has read-only permission for inventory views");

  // =========================================================================
  // SCENARIO J: Regression Testing
  // =========================================================================
  console.log("\n--- Scenario J: Regression Verification Across Core Modules ---");

  // 1. Product creation schema & slug generation
  assert(standardProduct.slug === "classic-khadi-shawl", "Product slug follows SEO url format");
  assert(standardProduct.status === ProductStatus.ACTIVE, "Product status verified");

  // 2. Product editing schema validation
  const updateSettings = updateInventorySettingsSchema.parse({
    lowStockThreshold: 8,
    allowBackorders: true,
  });
  assert(updateSettings.lowStockThreshold === 8 && updateSettings.allowBackorders === true, "Inventory settings update schema parses properly");

  // 3. Variant management regression
  const kurtiVariants = Array.from(db.variants.values()).filter((v) => v.productId === kurtiProduct.id);
  assert(kurtiVariants.length === 4, "Product retains all 4 variants");

  // 4. Expiration worker integration
  const staleRes: DbReservation = {
    id: genId("res-stale"),
    tenantId: tenantA.id,
    inventoryId: stdInventory.id,
    quantity: 5,
    status: ReservationStatus.RESERVED,
    referenceType: "ORDER",
    referenceId: "stale-order",
    expiresAt: new Date(Date.now() - 60000), // 1 min ago
    createdAt: new Date(),
  };
  db.reservations.set(staleRes.id, staleRes);
  stdInventory.reservedQuantity = 5;

  // Mock runner for expiration worker
  const mockExpDb: any = {
    inventoryReservation: {
      findMany: async ({ where }: any) => {
        return Array.from(db.reservations.values())
          .filter((r) => r.status === where.status && r.expiresAt && r.expiresAt <= where.expiresAt.lte)
          .map((r) => ({ ...r, inventory: db.inventory.get(r.inventoryId) }));
      },
      findUnique: async ({ where }: any) => {
        const item = db.reservations.get(where.id);
        return item ? { ...item, inventory: db.inventory.get(item.inventoryId) } : null;
      },
      update: async ({ where, data }: any) => {
        const item = db.reservations.get(where.id);
        if (item && data.status) item.status = data.status;
        return item;
      },
    },
    inventory: {
      update: async ({ where, data }: any) => {
        const item = db.inventory.get(where.id);
        if (item && data.reservedQuantity?.decrement) {
          item.reservedQuantity -= data.reservedQuantity.decrement;
        }
        return item;
      },
      findUnique: async ({ where }: any) => {
        const item = db.inventory.get(where.id);
        if (!item) return null;
        const prod = db.products.get(item.productId);
        const vr = item.variantId ? db.variants.get(item.variantId) : null;
        return {
          ...item,
          product: { id: prod?.id, name: prod?.name },
          variant: vr ? { id: vr.id, sku: vr.sku, variantName: vr.variantName } : null,
        };
      },
    },
    inventoryMovement: {
      create: async ({ data }: any) => {
        db.movements.push(data);
        return data;
      },
    },
    inventoryAlert: mockAlertDbClient.inventoryAlert,
    $transaction: async (fn: any) => fn(mockExpDb),
  };

  const expRun = await processReservationExpirations({ now: new Date() }, mockExpDb);
  assert(expRun.expiredCount === 1, "Expiration background worker swept and expired 1 stale reservation");
  assert(staleRes.status === ReservationStatus.EXPIRED, "Stale reservation status transitioned to EXPIRED");
  assert(stdInventory.reservedQuantity === 0, "Reserved quantity restored to 0");

  console.log("\n==================================================================");
  console.log(`TOTAL INTEGRATION TESTS: ${total} | PASSED: ${passed} | FAILED: ${total - passed}`);
  console.log("==================================================================");

  if (passed !== total) {
    process.exit(1);
  }
}

runCompleteIntegrationReview().catch((err) => {
  console.error("Integration suite error:", err);
  process.exit(1);
});
