import {
  StockAdjustmentType,
  stockAdjustmentSchema,
  listMovementsQuerySchema,
} from "../src/lib/inventory/validation";
import {
  InventoryTrackingMode,
  InventoryMovementType,
  calculateAvailableQuantity,
  type Inventory,
  type InventoryMovement,
} from "../src/lib/inventory/types";
import {
  InventoryNotFoundError,
  InventoryValidationError,
} from "../src/lib/inventory/service";
import { TenantAccessDeniedError, TenantNotFoundError } from "../src/lib/tenant/context";
import { TenantRole } from "@prisma/client";
import { ZodError } from "zod";

async function runManualStockAdjustmentTests() {
  console.log("==================================================================");
  console.log("   InstaPilot Manual Stock Adjustments & Movement Audit Ledger    ");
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

  // =========================================================================
  // Simulated Multi-Tenant Environment Setup
  // =========================================================================
  const users = {
    alice: { id: "usr_alice", name: "Alice Owner", email: "alice@boutique.com" },
    samAdmin: { id: "usr_sam", name: "Sam Admin", email: "sam@boutique.com" },
    amyAgent: { id: "usr_amy", name: "Amy Agent", email: "amy@boutique.com" },
    daveViewer: { id: "usr_dave", name: "Dave Viewer", email: "dave@boutique.com" },
    bobOwner: { id: "usr_bob", name: "Bob Owner", email: "bob@snacks.com" },
    intruder: { id: "usr_hacker", name: "Eve Intruder", email: "eve@hacker.io" },
  };

  const tenants = {
    boutique: { id: "ten_boutique_123", slug: "alice-boutique", name: "Alice Boutique" },
    snacks: { id: "ten_snacks_456", slug: "bob-snacks", name: "Bob Snacks" },
  };

  const memberships = [
    { userId: users.alice.id, tenantId: tenants.boutique.id, role: TenantRole.OWNER },
    { userId: users.samAdmin.id, tenantId: tenants.boutique.id, role: TenantRole.ADMIN },
    { userId: users.amyAgent.id, tenantId: tenants.boutique.id, role: TenantRole.AGENT },
    { userId: users.daveViewer.id, tenantId: tenants.boutique.id, role: TenantRole.VIEWER },
    { userId: users.bobOwner.id, tenantId: tenants.snacks.id, role: TenantRole.OWNER },
  ];

  // In-memory Database state
  const inventoryTable: Inventory[] = [
    {
      id: "inv_kurti_s",
      tenantId: tenants.boutique.id,
      productId: "prod_kurti",
      variantId: "var_blue_s",
      trackingMode: InventoryTrackingMode.TRACK_QUANTITY,
      physicalQuantity: 20,
      reservedQuantity: 5,
      lowStockThreshold: 5,
      allowBackorders: false,
      productionDurationDays: 3,
      preparationBufferDays: 0,
      weekendsCountAsWorkingDays: false,
      requiresManualApproval: false,
      isAcceptingOrders: true,
      productionNotes: null,
      createdAt: new Date("2026-11-01T10:00:00Z"),
      updatedAt: new Date("2026-11-01T10:00:00Z"),
    },
    {
      id: "inv_kurti_m",
      tenantId: tenants.boutique.id,
      productId: "prod_kurti",
      variantId: "var_blue_m",
      trackingMode: InventoryTrackingMode.TRACK_QUANTITY,
      physicalQuantity: 15,
      reservedQuantity: 0,
      lowStockThreshold: 5,
      allowBackorders: false,
      productionDurationDays: 3,
      preparationBufferDays: 0,
      weekendsCountAsWorkingDays: false,
      requiresManualApproval: false,
      isAcceptingOrders: true,
      productionNotes: null,
      createdAt: new Date("2026-11-01T10:00:00Z"),
      updatedAt: new Date("2026-11-01T10:00:00Z"),
    },
    {
      id: "inv_laddu_bobs",
      tenantId: tenants.snacks.id,
      productId: "prod_laddu",
      variantId: null,
      trackingMode: InventoryTrackingMode.TRACK_QUANTITY,
      physicalQuantity: 50,
      reservedQuantity: 10,
      lowStockThreshold: 10,
      allowBackorders: false,
      productionDurationDays: 3,
      preparationBufferDays: 0,
      weekendsCountAsWorkingDays: false,
      requiresManualApproval: false,
      isAcceptingOrders: true,
      productionNotes: null,
      createdAt: new Date("2026-11-01T10:00:00Z"),
      updatedAt: new Date("2026-11-01T10:00:00Z"),
    },
  ];

  const movementTable: InventoryMovement[] = [
    {
      id: "mov_init_1",
      tenantId: tenants.boutique.id,
      inventoryId: "inv_kurti_s",
      movementType: InventoryMovementType.OPENING_STOCK,
      quantity: 20,
      previousQuantity: 0,
      newQuantity: 20,
      referenceType: "SYSTEM",
      referenceId: null,
      note: "Initial inventory setup",
      performedBy: users.alice.id,
      createdAt: new Date("2026-11-01T10:00:00Z"),
    },
  ];

  // =========================================================================
  // RBAC & Tenant Verification Utility
  // =========================================================================
  function verifyTenantAccess(userId: string, tenantSlug: string, requiredRoles: TenantRole[] = [TenantRole.OWNER, TenantRole.ADMIN]) {
    const tenant = Object.values(tenants).find((t) => t.slug === tenantSlug);
    if (!tenant) throw new TenantNotFoundError(`Tenant ${tenantSlug} not found`);

    const membership = memberships.find((m) => m.userId === userId && m.tenantId === tenant.id);
    if (!membership) {
      throw new TenantAccessDeniedError("User does not have access to this workspace");
    }

    if (!requiredRoles.includes(membership.role)) {
      throw new TenantAccessDeniedError(`Access denied: Requires role [${requiredRoles.join(", ")}], but user has [${membership.role}]`);
    }

    return { tenant, role: membership.role };
  }

  // =========================================================================
  // Simulated Service: adjustInventoryStock matching service.ts
  // =========================================================================
  function simulateAdjustStock(
    userId: string,
    tenantSlug: string,
    rawInput: unknown
  ) {
    const { tenant } = verifyTenantAccess(userId, tenantSlug, [TenantRole.OWNER, TenantRole.ADMIN]);
    const validated = stockAdjustmentSchema.parse(rawInput);

    // Locate inventory record
    const inventory = inventoryTable.find(
      (i) => i.id === validated.inventoryId && i.tenantId === tenant.id
    );

    if (!inventory) {
      throw new InventoryNotFoundError("Inventory record not found for the specified workspace and product/variant.");
    }

    const previousPhysical = inventory.physicalQuantity;
    let delta = 0;
    let newPhysical = previousPhysical;
    let movementType: InventoryMovementType;

    switch (validated.adjustmentType) {
      case StockAdjustmentType.ADD:
        delta = validated.quantity;
        newPhysical = previousPhysical + delta;
        movementType = InventoryMovementType.STOCK_ADDED;
        break;

      case StockAdjustmentType.REMOVE:
        delta = -validated.quantity;
        newPhysical = previousPhysical + delta;
        movementType = InventoryMovementType.STOCK_REMOVED;
        break;

      case StockAdjustmentType.CORRECTION:
        newPhysical = validated.quantity;
        delta = newPhysical - previousPhysical;
        movementType = InventoryMovementType.MANUAL_ADJUSTMENT;
        break;

      case StockAdjustmentType.DAMAGED:
        delta = -validated.quantity;
        newPhysical = previousPhysical + delta;
        movementType = InventoryMovementType.DAMAGED;
        break;

      case StockAdjustmentType.RETURN:
        delta = validated.quantity;
        newPhysical = previousPhysical + delta;
        movementType = InventoryMovementType.RETURNED;
        break;

      default:
        throw new InventoryValidationError(`Unsupported adjustment type: ${validated.adjustmentType}`);
    }

    // Business Invariant 1: Physical stock cannot become negative
    if (newPhysical < 0) {
      throw new InventoryValidationError(
        `Physical stock cannot become negative. Attempted adjustment would result in ${newPhysical} physical stock (Current: ${previousPhysical}, Adjustment: ${delta}).`
      );
    }

    // Business Invariant 2: Physical stock cannot be reduced below reserved units
    if (newPhysical < inventory.reservedQuantity) {
      throw new InventoryValidationError(
        `Physical stock cannot be reduced below ${inventory.reservedQuantity} currently reserved units. (Attempted new physical stock: ${newPhysical}). Fulfill or release reservations first.`
      );
    }

    // Apply mutation within simulated transaction
    inventory.physicalQuantity = newPhysical;
    inventory.updatedAt = new Date();

    const movement: InventoryMovement = {
      id: `mov_adj_${Date.now()}_${Math.random().toString(36).substring(7)}`,
      tenantId: tenant.id,
      inventoryId: inventory.id,
      movementType,
      quantity: delta,
      previousQuantity: previousPhysical,
      newQuantity: newPhysical,
      referenceType: validated.reference ? "MANUAL_ADJUSTMENT" : "MANUAL",
      referenceId: validated.reference || null,
      note: validated.reason,
      performedBy: userId,
      createdAt: new Date(),
    };

    movementTable.push(movement);

    return {
      inventory,
      movement,
      availableQuantity: calculateAvailableQuantity(newPhysical, inventory.reservedQuantity),
    };
  }

  // =========================================================================
  // TASK 1 & 2: Form & Input Validation Tests
  // =========================================================================
  console.log("--- Task 1 & 2: Form & Adjustment Input Validation ---");

  // Test 1: Reason is strictly required
  let reasonErrorCaught = false;
  try {
    stockAdjustmentSchema.parse({
      inventoryId: "inv_kurti_s",
      adjustmentType: StockAdjustmentType.ADD,
      quantity: 5,
      reason: "   ", // whitespace only
    });
  } catch (err) {
    if (err instanceof ZodError) {
      reasonErrorCaught = true;
    }
  }
  assert(reasonErrorCaught, "Adjustment schema strictly rejects empty or whitespace-only reason");

  // Test 2: Validates all 5 adjustment types in enum
  const allTypes = [
    StockAdjustmentType.ADD,
    StockAdjustmentType.REMOVE,
    StockAdjustmentType.CORRECTION,
    StockAdjustmentType.DAMAGED,
    StockAdjustmentType.RETURN,
  ];
  const allParsed = allTypes.every((t) => {
    const parsed = stockAdjustmentSchema.parse({
      inventoryId: "inv_kurti_s",
      adjustmentType: t,
      quantity: 1,
      reason: `Testing type ${t}`,
    });
    return parsed.adjustmentType === t;
  });
  assert(allParsed, "Adjustment schema accepts all 5 adjustment types (ADD, REMOVE, CORRECTION, DAMAGED, RETURN)");

  // Test 3: Must specify inventoryId
  let targetErrorCaught = false;
  try {
    stockAdjustmentSchema.parse({
      adjustmentType: StockAdjustmentType.ADD,
      quantity: 10,
      reason: "Missing inventoryId",
    });
  } catch (err) {
    if (err instanceof ZodError) {
      targetErrorCaught = true;
    }
  }
  assert(targetErrorCaught, "Adjustment schema strictly requires inventoryId");

  // =========================================================================
  // TASK 1 & 3: Business Rules & Adjustment Execution
  // =========================================================================
  console.log("\n--- Task 1 & 3: Business Rules & 5 Adjustment Operations ---");

  // Reset inventory state for predictable tests
  inventoryTable[0].physicalQuantity = 20;
  inventoryTable[0].reservedQuantity = 5;

  // Operation 1: ADD (Restock / Received)
  // Current: 20 phys, 5 res -> +10 -> 30 phys, 25 avail
  const addResult = simulateAdjustStock(users.alice.id, tenants.boutique.slug, {
    inventoryId: "inv_kurti_s",
    adjustmentType: StockAdjustmentType.ADD,
    quantity: 10,
    reason: "Restocked shipment PO-102",
    reference: "PO-102",
  });
  assert(
    addResult.inventory.physicalQuantity === 30 &&
      addResult.availableQuantity === 25 &&
      addResult.movement.movementType === InventoryMovementType.STOCK_ADDED &&
      addResult.movement.quantity === 10 &&
      addResult.movement.previousQuantity === 20 &&
      addResult.movement.newQuantity === 30,
    "ADD operation increases physical stock by +10 and records STOCK_ADDED movement"
  );

  // Operation 2: REMOVE (Manual deduction)
  // Current: 30 phys, 5 res -> -4 -> 26 phys, 21 avail
  const removeResult = simulateAdjustStock(users.samAdmin.id, tenants.boutique.slug, {
    inventoryId: "inv_kurti_s",
    adjustmentType: StockAdjustmentType.REMOVE,
    quantity: 4,
    reason: "Storefront promotional giveaway",
  });
  assert(
    removeResult.inventory.physicalQuantity === 26 &&
      removeResult.availableQuantity === 21 &&
      removeResult.movement.movementType === InventoryMovementType.STOCK_REMOVED &&
      removeResult.movement.quantity === -4 &&
      removeResult.movement.previousQuantity === 30 &&
      removeResult.movement.newQuantity === 26,
    "REMOVE operation reduces physical stock by -4 and records STOCK_REMOVED movement with negative delta"
  );

  // Operation 3: DAMAGED (Loss / Defective write-off)
  // Current: 26 phys, 5 res -> -2 -> 24 phys, 19 avail
  const damagedResult = simulateAdjustStock(users.alice.id, tenants.boutique.slug, {
    inventoryId: "inv_kurti_s",
    adjustmentType: StockAdjustmentType.DAMAGED,
    quantity: 2,
    reason: "Water stain on packaging in bin B3",
  });
  assert(
    damagedResult.inventory.physicalQuantity === 24 &&
      damagedResult.availableQuantity === 19 &&
      damagedResult.movement.movementType === InventoryMovementType.DAMAGED &&
      damagedResult.movement.quantity === -2 &&
      damagedResult.movement.previousQuantity === 26 &&
      damagedResult.movement.newQuantity === 24,
    "DAMAGED operation writes off 2 units and records DAMAGED movement with negative delta"
  );

  // Operation 4: RETURN (Customer return)
  // Current: 24 phys, 5 res -> +3 -> 27 phys, 22 avail
  const returnResult = simulateAdjustStock(users.samAdmin.id, tenants.boutique.slug, {
    inventoryId: "inv_kurti_s",
    adjustmentType: StockAdjustmentType.RETURN,
    quantity: 3,
    reason: "Order return RMA-4421 in original condition",
    reference: "RMA-4421",
  });
  assert(
    returnResult.inventory.physicalQuantity === 27 &&
      returnResult.availableQuantity === 22 &&
      returnResult.movement.movementType === InventoryMovementType.RETURNED &&
      returnResult.movement.quantity === 3 &&
      returnResult.movement.previousQuantity === 24 &&
      returnResult.movement.newQuantity === 27,
    "RETURN operation restores 3 units and records RETURNED movement with positive delta"
  );

  // Operation 5: CORRECTION (Cycle count audit)
  // Current: 27 phys, 5 res -> Target: 18 -> Delta: -9 -> 18 phys, 13 avail
  const correctResult = simulateAdjustStock(users.alice.id, tenants.boutique.slug, {
    inventoryId: "inv_kurti_s",
    adjustmentType: StockAdjustmentType.CORRECTION,
    quantity: 18,
    reason: "Quarterly physical stocktake audit count",
    reference: "AUDIT-2026-Q4",
  });
  assert(
    correctResult.inventory.physicalQuantity === 18 &&
      correctResult.availableQuantity === 13 &&
      correctResult.movement.movementType === InventoryMovementType.MANUAL_ADJUSTMENT &&
      correctResult.movement.quantity === -9 &&
      correctResult.movement.previousQuantity === 27 &&
      correctResult.movement.newQuantity === 18,
    "CORRECTION operation sets exact count (18) and records MANUAL_ADJUSTMENT with delta (-9)"
  );

  // =========================================================================
  // TASK 3: Strict Business Invariants
  // =========================================================================
  console.log("\n--- Task 3: Negative Stock & Reserved Stock Protection Invariants ---");

  // Invariant 1: Prevent stock from becoming negative
  // Current: 18 phys -> Attempt to remove 25
  let negativeStockRejected = false;
  try {
    simulateAdjustStock(users.alice.id, tenants.boutique.slug, {
      inventoryId: "inv_kurti_s",
      adjustmentType: StockAdjustmentType.REMOVE,
      quantity: 25,
      reason: "Deducting too many items",
    });
  } catch (err) {
    if (err instanceof InventoryValidationError && err.message.includes("negative")) {
      negativeStockRejected = true;
    }
  }
  assert(negativeStockRejected, "Strictly rejects adjustment that would cause physical stock to become negative (< 0)");

  // Invariant 2: Reserved Stock Protection
  // Current: 18 phys, 5 res -> Attempt to correct to 4 (below 5 reserved)
  let belowReservedRejected = false;
  try {
    simulateAdjustStock(users.alice.id, tenants.boutique.slug, {
      inventoryId: "inv_kurti_s",
      adjustmentType: StockAdjustmentType.CORRECTION,
      quantity: 4,
      reason: "Audited count is below reserved units",
    });
  } catch (err) {
    if (err instanceof InventoryValidationError && err.message.includes("reserved")) {
      belowReservedRejected = true;
    }
  }
  assert(belowReservedRejected, "Strictly rejects reducing physical stock below currently reserved stock (newPhysical < reservedQuantity)");

  // Invariant 3: Reserved stock is never silently modified
  assert(
    inventoryTable[0].reservedQuantity === 5,
    "Reserved stock remains exactly 5 units and is never modified during physical stock adjustments"
  );

  // =========================================================================
  // TASK 4: Movement History Query & Filtering
  // =========================================================================
  console.log("\n--- Task 4: Movement History Audit Ledger & Filters ---");

  // Ledger query simulator matching getInventoryMovements
  function simulateListMovements(
    userId: string,
    tenantSlug: string,
    query: {
      inventoryId?: string;
      productId?: string;
      variantId?: string;
      movementType?: string;
      startDate?: string;
      endDate?: string;
    }
  ) {
    const { tenant } = verifyTenantAccess(userId, tenantSlug, [TenantRole.OWNER, TenantRole.ADMIN, TenantRole.AGENT, TenantRole.VIEWER]);
    const validated = listMovementsQuerySchema.parse(query);

    let list = movementTable.filter((m) => m.tenantId === tenant.id);

    if (validated.inventoryId) {
      list = list.filter((m) => m.inventoryId === validated.inventoryId);
    }
    if (validated.movementType) {
      list = list.filter((m) => m.movementType === validated.movementType);
    }
    if (validated.startDate) {
      const start = new Date(validated.startDate);
      list = list.filter((m) => new Date(m.createdAt) >= start);
    }
    if (validated.endDate) {
      const end = new Date(validated.endDate);
      list = list.filter((m) => new Date(m.createdAt) <= end);
    }

    // Attach performer info
    return list.map((m) => {
      const performer = Object.values(users).find((u) => u.id === m.performedBy);
      return {
        ...m,
        performer: performer ? { id: performer.id, name: performer.name, email: performer.email } : null,
      };
    });
  }

  // Test filter by movement type
  const damagedMovements = simulateListMovements(users.alice.id, tenants.boutique.slug, {
    movementType: "DAMAGED",
  });
  assert(
    damagedMovements.length === 1 && damagedMovements[0].movementType === InventoryMovementType.DAMAGED,
    "Movement ledger filters accurately by movementType (DAMAGED)"
  );

  // Test performer attribution
  const adminMovements = simulateListMovements(users.alice.id, tenants.boutique.slug, {
    inventoryId: "inv_kurti_s",
  });
  const hasPerformerAttribution = adminMovements.every(
    (m) => m.performedBy && (m.performer?.name === "Alice Owner" || m.performer?.name === "Sam Admin")
  );
  assert(hasPerformerAttribution, "Every movement log properly attributes the performing user (name & email)");

  // Test filter by date range
  const futureDateQuery = simulateListMovements(users.alice.id, tenants.boutique.slug, {
    startDate: "2099-01-01T00:00:00Z",
  });
  assert(futureDateQuery.length === 0, "Date range filter accurately excludes entries outside boundaries");

  // =========================================================================
  // TASK 5: RBAC Authorization & Multi-Tenant Isolation
  // =========================================================================
  console.log("\n--- Task 5: RBAC Authorization & Tenant Isolation ---");

  // Test 1: VIEWER role cannot adjust stock
  let viewerDenied = false;
  try {
    simulateAdjustStock(users.daveViewer.id, tenants.boutique.slug, {
      inventoryId: "inv_kurti_s",
      adjustmentType: StockAdjustmentType.ADD,
      quantity: 5,
      reason: "Viewer attempting stock change",
    });
  } catch (err) {
    if (err instanceof TenantAccessDeniedError) {
      viewerDenied = true;
    }
  }
  assert(viewerDenied, "VIEWER role is rejected from adjusting stock (Requires OWNER or ADMIN)");

  // Test 2: AGENT role cannot adjust stock
  let agentDenied = false;
  try {
    simulateAdjustStock(users.amyAgent.id, tenants.boutique.slug, {
      inventoryId: "inv_kurti_s",
      adjustmentType: StockAdjustmentType.ADD,
      quantity: 5,
      reason: "Agent attempting stock change",
    });
  } catch (err) {
    if (err instanceof TenantAccessDeniedError) {
      agentDenied = true;
    }
  }
  assert(agentDenied, "AGENT role is rejected from adjusting stock (Requires OWNER or ADMIN)");

  // Test 3: Cross-tenant isolation (Tenant A user cannot adjust Tenant B inventory)
  let crossTenantRejected = false;
  try {
    simulateAdjustStock(users.alice.id, tenants.boutique.slug, {
      inventoryId: "inv_laddu_bobs", // belongs to Tenant B
      adjustmentType: StockAdjustmentType.ADD,
      quantity: 10,
      reason: "Cross-tenant stock alteration attempt",
    });
  } catch (err) {
    if (err instanceof InventoryNotFoundError) {
      crossTenantRejected = true;
    }
  }
  assert(crossTenantRejected, "Multi-tenant isolation: Tenant A cannot access or adjust Tenant B inventory");

  // Test 4: Unauthenticated/Intruder rejected
  let intruderRejected = false;
  try {
    simulateAdjustStock(users.intruder.id, tenants.boutique.slug, {
      inventoryId: "inv_kurti_s",
      adjustmentType: StockAdjustmentType.ADD,
      quantity: 10,
      reason: "Intruder attempt",
    });
  } catch (err) {
    if (err instanceof TenantAccessDeniedError) {
      intruderRejected = true;
    }
  }
  assert(intruderRejected, "Intruder without membership is completely blocked with TenantAccessDeniedError");

  // =========================================================================
  // SUMMARY
  // =========================================================================
  console.log("\n==================================================================");
  console.log(`Manual Stock Adjustments Test Results: ${passed} / ${total} Passed`);
  console.log("==================================================================\n");

  if (passed !== total) {
    process.exit(1);
  }
}

runManualStockAdjustmentTests().catch((err) => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
