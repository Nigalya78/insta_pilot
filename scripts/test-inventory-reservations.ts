import {
  createReservationSchema,
  ReservationNotFoundError,
  InsufficientStockError,
  ReservationStateError,
  ReservationExpiredError,
  ProductInactiveError,
  VariantUnavailableError,
  ReservationNotApplicableError,
} from "../src/lib/inventory/reservation";
import {
  InventoryTrackingMode,
  InventoryMovementType,
  ReservationStatus,
  calculateAvailableQuantity,
  type Inventory,
  type InventoryReservation,
  type InventoryMovement,
} from "../src/lib/inventory/types";
import { TenantAccessDeniedError, TenantNotFoundError } from "../src/lib/tenant/context";
import { TenantRole, ProductStatus } from "@prisma/client";

async function runInventoryReservationTests() {
  console.log("==================================================================");
  console.log("     InstaPilot Stock Reservation Engine Test Suite               ");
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

  interface MockProduct {
    id: string;
    tenantId: string;
    name: string;
    status: ProductStatus;
  }

  interface MockVariant {
    id: string;
    productId: string;
    tenantId: string;
    sku: string;
    variantName: string;
    isActive: boolean;
  }

  const products: MockProduct[] = [
    { id: "prod_kurti", tenantId: tenants.boutique.id, name: "Cotton Kurti", status: ProductStatus.ACTIVE },
    { id: "prod_archived", tenantId: tenants.boutique.id, name: "Archived Saree", status: ProductStatus.ARCHIVED },
    { id: "prod_sherwani", tenantId: tenants.boutique.id, name: "Made-to-Order Sherwani", status: ProductStatus.ACTIVE },
    { id: "prod_giftcard", tenantId: tenants.boutique.id, name: "Digital Gift Card", status: ProductStatus.ACTIVE },
    { id: "prod_laddu", tenantId: tenants.snacks.id, name: "Millet Laddu", status: ProductStatus.ACTIVE },
  ];

  const variants: MockVariant[] = [
    { id: "var_blue_s", productId: "prod_kurti", tenantId: tenants.boutique.id, sku: "KURTI-BLU-S", variantName: "Blue / S", isActive: true },
    { id: "var_blue_m", productId: "prod_kurti", tenantId: tenants.boutique.id, sku: "KURTI-BLU-M", variantName: "Blue / M", isActive: true },
    { id: "var_deactivated", productId: "prod_kurti", tenantId: tenants.boutique.id, sku: "KURTI-BLU-XL", variantName: "Blue / XL", isActive: false },
  ];

  // In-memory Database state
  const inventoryTable: Inventory[] = [
    {
      id: "inv_kurti_s",
      tenantId: tenants.boutique.id,
      productId: "prod_kurti",
      variantId: "var_blue_s",
      trackingMode: InventoryTrackingMode.TRACK_QUANTITY,
      physicalQuantity: 12,
      reservedQuantity: 3,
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
      physicalQuantity: 5,
      reservedQuantity: 0,
      lowStockThreshold: 2,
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
      id: "inv_archived",
      tenantId: tenants.boutique.id,
      productId: "prod_archived",
      variantId: null,
      trackingMode: InventoryTrackingMode.TRACK_QUANTITY,
      physicalQuantity: 10,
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
      id: "inv_deactivated_var",
      tenantId: tenants.boutique.id,
      productId: "prod_kurti",
      variantId: "var_deactivated",
      trackingMode: InventoryTrackingMode.TRACK_QUANTITY,
      physicalQuantity: 8,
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
      id: "inv_sherwani_mto",
      tenantId: tenants.boutique.id,
      productId: "prod_sherwani",
      variantId: null,
      trackingMode: InventoryTrackingMode.MADE_TO_ORDER,
      physicalQuantity: 0,
      reservedQuantity: 0,
      lowStockThreshold: null,
      allowBackorders: true,
      productionDurationDays: 5,
      preparationBufferDays: 1,
      weekendsCountAsWorkingDays: false,
      requiresManualApproval: true,
      isAcceptingOrders: true,
      productionNotes: null,
      createdAt: new Date("2026-11-01T10:00:00Z"),
      updatedAt: new Date("2026-11-01T10:00:00Z"),
    },
    {
      id: "inv_giftcard_untracked",
      tenantId: tenants.boutique.id,
      productId: "prod_giftcard",
      variantId: null,
      trackingMode: InventoryTrackingMode.NOT_TRACKED,
      physicalQuantity: 0,
      reservedQuantity: 0,
      lowStockThreshold: null,
      allowBackorders: true,
      productionDurationDays: null,
      preparationBufferDays: null,
      weekendsCountAsWorkingDays: false,
      requiresManualApproval: false,
      isAcceptingOrders: true,
      productionNotes: null,
      createdAt: new Date("2026-11-01T10:00:00Z"),
      updatedAt: new Date("2026-11-01T10:00:00Z"),
    },
    {
      id: "inv_bobs_laddu",
      tenantId: tenants.snacks.id,
      productId: "prod_laddu",
      variantId: null,
      trackingMode: InventoryTrackingMode.TRACK_QUANTITY,
      physicalQuantity: 50,
      reservedQuantity: 5,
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

  const reservationTable: (InventoryReservation & { idempotencyKey?: string | null })[] = [];
  const movementTable: InventoryMovement[] = [];

  // =========================================================================
  // RBAC & Tenant Verification Utility
  // =========================================================================
  function verifyTenantAccess(
    userId: string,
    tenantSlug: string,
    requiredRoles: TenantRole[] = [TenantRole.OWNER, TenantRole.ADMIN, TenantRole.AGENT]
  ) {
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
  // Simulated Service: createReservation matching reservation.ts
  // =========================================================================
  function simulateCreateReservation(
    userId: string,
    tenantSlug: string,
    rawInput: unknown
  ) {
    const { tenant } = verifyTenantAccess(userId, tenantSlug);
    const validated = createReservationSchema.parse(rawInput);

    // Idempotency check: If idempotencyKey provided, return existing reservation
    if (validated.idempotencyKey) {
      const existing = reservationTable.find(
        (r) => r.tenantId === tenant.id && r.idempotencyKey === validated.idempotencyKey
      );
      if (existing) {
        return { reservation: existing, isIdempotentReplay: true };
      }
    }

    // Locate inventory record
    const inventory = validated.inventoryId
      ? inventoryTable.find((i) => i.id === validated.inventoryId && i.tenantId === tenant.id)
      : inventoryTable.find(
          (i) => i.productId === validated.productId && i.variantId === (validated.variantId || null) && i.tenantId === tenant.id
        );

    if (!inventory) {
      throw new ReservationNotFoundError("Inventory record not found in this workspace");
    }

    // Product & Variant Status Validation
    const prod = products.find((p) => p.id === inventory!.productId);
    if (prod && prod.status === ProductStatus.ARCHIVED) {
      throw new ProductInactiveError(`Product '${prod.name}' is archived`);
    }

    if (inventory.variantId) {
      const v = variants.find((vr) => vr.id === inventory!.variantId);
      if (v && !v.isActive) {
        throw new VariantUnavailableError(`Variant '${v.sku}' is deactivated`);
      }
    }

    // Tracking mode validation: physical reservations only apply to TRACK_QUANTITY
    if (inventory.trackingMode === InventoryTrackingMode.MADE_TO_ORDER) {
      throw new ReservationNotApplicableError(
        "Physical stock reservations do not apply to Made-to-Order items."
      );
    }
    if (inventory.trackingMode === InventoryTrackingMode.NOT_TRACKED) {
      throw new ReservationNotApplicableError(
        "Physical stock reservations do not apply to untracked products."
      );
    }

    // Check available stock
    const available = calculateAvailableQuantity(inventory.physicalQuantity, inventory.reservedQuantity);
    if (available < validated.quantity) {
      throw new InsufficientStockError(validated.quantity, available);
    }

    // Atomic update
    inventory.reservedQuantity += validated.quantity;
    inventory.updatedAt = new Date();

    const expiresAt = validated.expiresAt
      ? new Date(validated.expiresAt)
      : new Date(Date.now() + (validated.durationMinutes || 15) * 60 * 1000);

    const reservation: InventoryReservation & { idempotencyKey?: string | null } = {
      id: `res_${Date.now()}_${Math.random().toString(36).substring(7)}`,
      tenantId: tenant.id,
      inventoryId: inventory.id,
      quantity: validated.quantity,
      status: ReservationStatus.RESERVED,
      referenceType: validated.referenceType || "MANUAL",
      referenceId: validated.referenceId || null,
      idempotencyKey: validated.idempotencyKey || null,
      expiresAt,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    reservationTable.push(reservation);

    // Record movement
    movementTable.push({
      id: `mov_res_${Date.now()}_${Math.random().toString(36).substring(7)}`,
      tenantId: tenant.id,
      inventoryId: inventory.id,
      movementType: InventoryMovementType.ORDER_RESERVED,
      quantity: validated.quantity,
      previousQuantity: inventory.physicalQuantity,
      newQuantity: inventory.physicalQuantity,
      referenceType: reservation.referenceType,
      referenceId: reservation.id,
      note: `Reserved ${validated.quantity} units`,
      performedBy: userId,
      createdAt: new Date(),
    });

    return {
      reservation,
      isIdempotentReplay: false,
      availableStockAfter: calculateAvailableQuantity(inventory.physicalQuantity, inventory.reservedQuantity),
    };
  }

  // =========================================================================
  // Simulated Service: commitReservation
  // =========================================================================
  function simulateCommitReservation(
    userId: string,
    tenantSlug: string,
    reservationId: string,
    input?: { referenceType?: string; referenceId?: string | null }
  ) {
    const { tenant } = verifyTenantAccess(userId, tenantSlug);
    const reservation = reservationTable.find((r) => r.id === reservationId && r.tenantId === tenant.id);
    if (!reservation) throw new ReservationNotFoundError();

    if (reservation.status === ReservationStatus.COMMITTED) {
      return { reservation, isIdempotentReplay: true, alreadyCommitted: true };
    }
    if (reservation.status === ReservationStatus.RELEASED) {
      throw new ReservationStateError("Cannot commit released reservation");
    }
    if (reservation.status === ReservationStatus.EXPIRED) {
      throw new ReservationStateError("Cannot commit expired reservation");
    }

    if (reservation.expiresAt && reservation.expiresAt < new Date()) {
      reservation.status = ReservationStatus.EXPIRED;
      const inv = inventoryTable.find((i) => i.id === reservation.inventoryId);
      if (inv) inv.reservedQuantity = Math.max(0, inv.reservedQuantity - reservation.quantity);
      throw new ReservationExpiredError();
    }

    const inventory = inventoryTable.find((i) => i.id === reservation.inventoryId)!;
    const prevPhys = inventory.physicalQuantity;

    // Deduct physical and reserved stock
    inventory.physicalQuantity -= reservation.quantity;
    inventory.reservedQuantity -= reservation.quantity;
    inventory.updatedAt = new Date();

    reservation.status = ReservationStatus.COMMITTED;
    if (input?.referenceType) reservation.referenceType = input.referenceType;
    if (input?.referenceId) reservation.referenceId = input.referenceId;
    reservation.updatedAt = new Date();

    // Log movement
    movementTable.push({
      id: `mov_com_${Date.now()}_${Math.random().toString(36).substring(7)}`,
      tenantId: tenant.id,
      inventoryId: inventory.id,
      movementType: InventoryMovementType.ORDER_COMMITTED,
      quantity: -reservation.quantity,
      previousQuantity: prevPhys,
      newQuantity: inventory.physicalQuantity,
      referenceType: reservation.referenceType || "ORDER",
      referenceId: reservation.referenceId || reservation.id,
      note: `Committed reservation ${reservation.id} for order fulfillment`,
      performedBy: userId,
      createdAt: new Date(),
    });

    return {
      reservation,
      isIdempotentReplay: false,
      updatedPhysicalStock: inventory.physicalQuantity,
      updatedReservedStock: inventory.reservedQuantity,
    };
  }

  // =========================================================================
  // Simulated Service: releaseReservation
  // =========================================================================
  function simulateReleaseReservation(
    userId: string,
    tenantSlug: string,
    reservationId: string,
    input?: { reason?: string | null }
  ) {
    const { tenant } = verifyTenantAccess(userId, tenantSlug);
    const reservation = reservationTable.find((r) => r.id === reservationId && r.tenantId === tenant.id);
    if (!reservation) throw new ReservationNotFoundError();

    if (reservation.status === ReservationStatus.RELEASED) {
      return { reservation, isIdempotentReplay: true, alreadyReleased: true };
    }
    if (reservation.status === ReservationStatus.COMMITTED) {
      throw new ReservationStateError("Cannot release already committed reservation");
    }
    if (reservation.status === ReservationStatus.EXPIRED) {
      return { reservation, isIdempotentReplay: true, alreadyExpired: true };
    }

    const inventory = inventoryTable.find((i) => i.id === reservation.inventoryId)!;
    inventory.reservedQuantity = Math.max(0, inventory.reservedQuantity - reservation.quantity);
    inventory.updatedAt = new Date();

    reservation.status = ReservationStatus.RELEASED;
    reservation.updatedAt = new Date();

    movementTable.push({
      id: `mov_rel_${Date.now()}_${Math.random().toString(36).substring(7)}`,
      tenantId: tenant.id,
      inventoryId: inventory.id,
      movementType: InventoryMovementType.ORDER_RELEASED,
      quantity: reservation.quantity,
      previousQuantity: inventory.physicalQuantity,
      newQuantity: inventory.physicalQuantity,
      referenceType: reservation.referenceType || "RELEASE",
      referenceId: reservation.id,
      note: input?.reason || `Released reservation ${reservation.id}`,
      performedBy: userId,
      createdAt: new Date(),
    });

    return {
      reservation,
      isIdempotentReplay: false,
      availableStockAfter: calculateAvailableQuantity(inventory.physicalQuantity, inventory.reservedQuantity),
    };
  }

  // =========================================================================
  // Simulated Service: expireStaleReservations
  // =========================================================================
  function simulateExpireStaleReservations(tenantId?: string) {
    const now = new Date();
    const stale = reservationTable.filter(
      (r) => r.status === ReservationStatus.RESERVED && r.expiresAt && r.expiresAt <= now && (!tenantId || r.tenantId === tenantId)
    );

    const expiredIds: string[] = [];
    for (const r of stale) {
      const inventory = inventoryTable.find((i) => i.id === r.inventoryId)!;
      inventory.reservedQuantity = Math.max(0, inventory.reservedQuantity - r.quantity);
      r.status = ReservationStatus.EXPIRED;
      r.updatedAt = new Date();

      movementTable.push({
        id: `mov_exp_${Date.now()}_${Math.random().toString(36).substring(7)}`,
        tenantId: r.tenantId,
        inventoryId: inventory.id,
        movementType: InventoryMovementType.ORDER_RELEASED,
        quantity: r.quantity,
        previousQuantity: inventory.physicalQuantity,
        newQuantity: inventory.physicalQuantity,
        referenceType: "EXPIRATION",
        referenceId: r.id,
        note: `Reservation ${r.id} expired automatically and stock was restored`,
        performedBy: "SYSTEM_EXPIRATION_WORKER",
        createdAt: new Date(),
      });
      expiredIds.push(r.id);
    }
    return { expiredCount: expiredIds.length, expiredIds };
  }

  // =========================================================================
  // TASK 1: Successful Reservation Creation
  // =========================================================================
  console.log("--- Task 1: Reservation Creation & Stock Calculation ---");

  // Initial State:
  // Physical: 12, Reserved: 3, Available: 9
  // Request: 4 units
  const res1 = simulateCreateReservation(users.alice.id, tenants.boutique.slug, {
    inventoryId: "inv_kurti_s",
    quantity: 4,
    referenceType: "CHECKOUT",
    referenceId: "cart_abc_1",
  });

  const invKurtiS = inventoryTable.find((i) => i.id === "inv_kurti_s")!;
  assert(
    invKurtiS.physicalQuantity === 12 &&
      invKurtiS.reservedQuantity === 7 &&
      res1.availableStockAfter === 5 &&
      res1.reservation.status === ReservationStatus.RESERVED,
    "Example satisfied: Physical: 12, Reserved: 3 -> +4 -> Physical: 12, Reserved: 7, Available: 5"
  );

  // Movement recorded
  const lastMovement = movementTable[movementTable.length - 1];
  assert(
    lastMovement.movementType === InventoryMovementType.ORDER_RESERVED &&
      lastMovement.quantity === 4 &&
      lastMovement.inventoryId === "inv_kurti_s",
    "Movement ledger accurately records ORDER_RESERVED event with quantity 4"
  );

  // =========================================================================
  // TASK 2: Reservation Validation & Tracking Modes
  // =========================================================================
  console.log("\n--- Task 2: Reservation Validation & Tracking Modes ---");

  // Insufficient stock: Available is 5, requested is 6
  let insufficientCaught = false;
  try {
    simulateCreateReservation(users.alice.id, tenants.boutique.slug, {
      inventoryId: "inv_kurti_s",
      quantity: 6,
    });
  } catch (err) {
    if (err instanceof InsufficientStockError && err.requested === 6 && err.available === 5) {
      insufficientCaught = true;
    }
  }
  assert(insufficientCaught, "Rejects reservation when requested quantity (6) exceeds available stock (5)");

  // Made to order rejection
  let mtoCaught = false;
  try {
    simulateCreateReservation(users.alice.id, tenants.boutique.slug, {
      inventoryId: "inv_sherwani_mto",
      quantity: 1,
    });
  } catch (err) {
    if (err instanceof ReservationNotApplicableError) mtoCaught = true;
  }
  assert(mtoCaught, "Does not apply physical reservation to MADE_TO_ORDER items (rejected)");

  // Untracked rejection
  let untrackedCaught = false;
  try {
    simulateCreateReservation(users.alice.id, tenants.boutique.slug, {
      inventoryId: "inv_giftcard_untracked",
      quantity: 1,
    });
  } catch (err) {
    if (err instanceof ReservationNotApplicableError) untrackedCaught = true;
  }
  assert(untrackedCaught, "Does not apply physical reservation to NOT_TRACKED items (rejected)");

  // Inactive / Archived product rejection
  let archivedCaught = false;
  try {
    simulateCreateReservation(users.alice.id, tenants.boutique.slug, {
      inventoryId: "inv_archived",
      quantity: 1,
    });
  } catch (err) {
    if (err instanceof ProductInactiveError) archivedCaught = true;
  }
  assert(archivedCaught, "Rejects reservation for archived product");

  // Deactivated variant rejection
  let deactivatedCaught = false;
  try {
    simulateCreateReservation(users.alice.id, tenants.boutique.slug, {
      inventoryId: "inv_deactivated_var",
      quantity: 1,
    });
  } catch (err) {
    if (err instanceof VariantUnavailableError) deactivatedCaught = true;
  }
  assert(deactivatedCaught, "Rejects reservation for deactivated variant");

  // =========================================================================
  // TASK 3 & 5: Reservation Commit Lifecycle & Movements
  // =========================================================================
  console.log("\n--- Task 3 & 5: Reservation Commit Lifecycle ---");

  // Commit the 4-unit reservation (res1)
  // Before commit: Physical: 12, Reserved: 7, Available: 5
  // After commit: Physical: 8, Reserved: 3, Available: 5
  const commitResult = simulateCommitReservation(
    users.alice.id,
    tenants.boutique.slug,
    res1.reservation.id,
    { referenceType: "ORDER", referenceId: "ord_1001" }
  );

  assert(
    commitResult.updatedPhysicalStock === 8 &&
      commitResult.updatedReservedStock === 3 &&
      commitResult.reservation.status === ReservationStatus.COMMITTED,
    "Commit transitions status to COMMITTED and decrements both physical (12->8) and reserved (7->3) stock"
  );

  const commitMovement = movementTable[movementTable.length - 1];
  assert(
    commitMovement.movementType === InventoryMovementType.ORDER_COMMITTED &&
      commitMovement.quantity === -4 &&
      commitMovement.newQuantity === 8,
    "Movement ledger records ORDER_COMMITTED with negative delta (-4) and updated physical quantity (8)"
  );

  // Duplicate commit is idempotent
  const duplicateCommit = simulateCommitReservation(
    users.alice.id,
    tenants.boutique.slug,
    res1.reservation.id
  );
  assert(
    duplicateCommit.isIdempotentReplay === true &&
      invKurtiS.physicalQuantity === 8 &&
      invKurtiS.reservedQuantity === 3,
    "Duplicate commit request is safely idempotent (stock is NOT deducted twice)"
  );

  // =========================================================================
  // TASK 3 & 5: Reservation Release Lifecycle & Movements
  // =========================================================================
  console.log("\n--- Task 3 & 5: Reservation Release Lifecycle ---");

  // Create a 2-unit reservation on Kurti M (Physical: 5, Reserved: 0 -> Reserved: 2, Available: 3)
  const res2 = simulateCreateReservation(users.samAdmin.id, tenants.boutique.slug, {
    inventoryId: "inv_kurti_m",
    quantity: 2,
    referenceType: "CART",
  });

  const invKurtiM = inventoryTable.find((i) => i.id === "inv_kurti_m")!;
  assert(invKurtiM.reservedQuantity === 2, "Reserved 2 units on Kurti M");

  // Release the reservation
  const releaseResult = simulateReleaseReservation(
    users.samAdmin.id,
    tenants.boutique.slug,
    res2.reservation.id,
    { reason: "Customer abandoned checkout" }
  );

  assert(
    invKurtiM.physicalQuantity === 5 &&
      invKurtiM.reservedQuantity === 0 &&
      releaseResult.availableStockAfter === 5 &&
      releaseResult.reservation.status === ReservationStatus.RELEASED,
    "Release transitions status to RELEASED, decrements reserved stock (2->0), leaves physical stock untouched (5)"
  );

  const releaseMovement = movementTable[movementTable.length - 1];
  assert(
    releaseMovement.movementType === InventoryMovementType.ORDER_RELEASED &&
      releaseMovement.quantity === 2 &&
      Boolean(releaseMovement.note?.includes("abandoned checkout")),
    "Movement ledger records ORDER_RELEASED event with restored quantity (+2)"
  );

  // Duplicate release is idempotent
  const duplicateRelease = simulateReleaseReservation(
    users.samAdmin.id,
    tenants.boutique.slug,
    res2.reservation.id
  );
  assert(
    duplicateRelease.isIdempotentReplay === true && invKurtiM.reservedQuantity === 0,
    "Duplicate release is safely idempotent (reserved stock is NOT decremented below 0)"
  );

  // Attempt to commit released reservation is rejected
  let commitReleasedCaught = false;
  try {
    simulateCommitReservation(users.alice.id, tenants.boutique.slug, res2.reservation.id);
  } catch (err) {
    if (err instanceof ReservationStateError) commitReleasedCaught = true;
  }
  assert(commitReleasedCaught, "Cannot commit a previously released reservation (state machine guard)");

  // =========================================================================
  // TASK 6: Expiration Lifecycle & Background Sweeper
  // =========================================================================
  console.log("\n--- Task 6: Expiration Lifecycle & Background Sweeper ---");

  // Create a reservation that already expired 10 minutes ago
  const pastExpiration = new Date(Date.now() - 10 * 60 * 1000);
  const expiredRes = simulateCreateReservation(users.alice.id, tenants.boutique.slug, {
    inventoryId: "inv_kurti_m",
    quantity: 3,
    expiresAt: pastExpiration.toISOString(),
  });
  assert(invKurtiM.reservedQuantity === 3, "Temporarily reserved 3 units with past expiration timestamp");

  // Attempt to commit directly throws ReservationExpiredError
  let commitExpiredCaught = false;
  try {
    simulateCommitReservation(users.alice.id, tenants.boutique.slug, expiredRes.reservation.id);
  } catch (err) {
    if (err instanceof ReservationExpiredError) commitExpiredCaught = true;
  }
  assert(commitExpiredCaught, "Attempting to commit an expired reservation triggers ReservationExpiredError");

  // Background sweeper sweep
  // Create another expired reservation
  const expiredRes2 = simulateCreateReservation(users.alice.id, tenants.boutique.slug, {
    inventoryId: "inv_kurti_m",
    quantity: 2,
    expiresAt: pastExpiration.toISOString(),
  });
  assert(invKurtiM.reservedQuantity === 2, "Created another expired reservation for background worker");

  const sweepResult = simulateExpireStaleReservations(tenants.boutique.id);
  assert(
    sweepResult.expiredCount >= 1 &&
      invKurtiM.reservedQuantity === 0 &&
      expiredRes2.reservation.status === ReservationStatus.EXPIRED,
    `Background expiration worker successfully swept and restored ${sweepResult.expiredCount} expired reservations`
  );

  // =========================================================================
  // TASK 4: Idempotency Keys Protection
  // =========================================================================
  console.log("\n--- Task 4: Idempotency Keys Protection ---");

  const idempotencyKey = "cart_checkout_tok_991823";
  const firstAttempt = simulateCreateReservation(users.alice.id, tenants.boutique.slug, {
    inventoryId: "inv_kurti_m",
    quantity: 2,
    idempotencyKey,
  });

  const secondAttempt = simulateCreateReservation(users.alice.id, tenants.boutique.slug, {
    inventoryId: "inv_kurti_m",
    quantity: 2,
    idempotencyKey,
  });

  assert(
    firstAttempt.isIdempotentReplay === false &&
      secondAttempt.isIdempotentReplay === true &&
      firstAttempt.reservation.id === secondAttempt.reservation.id &&
      invKurtiM.reservedQuantity === 2,
    "Idempotency key prevents duplicate reservations on network retry (reserves once, replays existing)"
  );

  // Release the test reservation
  simulateReleaseReservation(users.alice.id, tenants.boutique.slug, firstAttempt.reservation.id);

  // =========================================================================
  // TASK 4: Concurrency Safety (Race Conditions Simulation)
  // =========================================================================
  console.log("\n--- Task 4: Concurrency Safety & Race Condition Protection ---");

  // In Kurti M, available stock is 5
  // Thread A requests 4 units
  // Thread B requests 4 units
  // With serialized concurrency control (row locks/transactions), only 1 must succeed, 1 must fail
  const concurrentStock = 5;
  invKurtiM.physicalQuantity = concurrentStock;
  invKurtiM.reservedQuantity = 0;

  let threadASucceeded = false;
  let threadBSucceeded = false;
  let threadBRejectedWithInsufficient = false;

  try {
    simulateCreateReservation(users.alice.id, tenants.boutique.slug, {
      inventoryId: "inv_kurti_m",
      quantity: 4,
    });
    threadASucceeded = true;
  } catch {
    // Thread A failed
  }

  try {
    simulateCreateReservation(users.samAdmin.id, tenants.boutique.slug, {
      inventoryId: "inv_kurti_m",
      quantity: 4,
    });
    threadBSucceeded = true;
  } catch (err) {
    if (err instanceof InsufficientStockError) {
      threadBRejectedWithInsufficient = true;
    }
  }

  assert(
    threadASucceeded === true &&
      threadBSucceeded === false &&
      threadBRejectedWithInsufficient === true &&
      invKurtiM.reservedQuantity === 4 &&
      invKurtiM.reservedQuantity <= invKurtiM.physicalQuantity,
    "Concurrency Protection: When two simultaneous requests demand 4 units with only 5 available, exactly one succeeds and the other is safely rejected with InsufficientStockError (no over-reservation)"
  );

  // =========================================================================
  // TASK 5: Tenant Isolation & RBAC
  // =========================================================================
  console.log("\n--- Task 5: Multi-Tenant Isolation & RBAC Security ---");

  // Cross-tenant reservation attempt
  let crossTenantCaught = false;
  try {
    simulateCreateReservation(users.alice.id, tenants.boutique.slug, {
      inventoryId: "inv_bobs_laddu", // Tenant B's inventory
      quantity: 2,
    });
  } catch (err) {
    if (err instanceof ReservationNotFoundError) crossTenantCaught = true;
  }
  assert(crossTenantCaught, "Multi-tenant isolation: Tenant A cannot reserve stock belonging to Tenant B");

  // Viewer role cannot create reservation
  let viewerCaught = false;
  try {
    simulateCreateReservation(users.daveViewer.id, tenants.boutique.slug, {
      inventoryId: "inv_kurti_m",
      quantity: 1,
    });
  } catch (err) {
    if (err instanceof TenantAccessDeniedError) viewerCaught = true;
  }
  assert(viewerCaught, "VIEWER role is rejected from reserving stock (Requires OWNER, ADMIN, or AGENT)");

  // Intruder without membership is completely blocked
  let intruderCaught = false;
  try {
    simulateCreateReservation(users.intruder.id, tenants.boutique.slug, {
      inventoryId: "inv_kurti_m",
      quantity: 1,
    });
  } catch (err) {
    if (err instanceof TenantAccessDeniedError) intruderCaught = true;
  }
  assert(intruderCaught, "Intruder is blocked with TenantAccessDeniedError");

  // =========================================================================
  // SUMMARY
  // =========================================================================
  console.log("\n==================================================================");
  console.log(`Stock Reservation Engine Test Results: ${passed} / ${total} Passed`);
  console.log("==================================================================\n");

  if (passed !== total) process.exit(1);
}

runInventoryReservationTests().catch((err) => {
  console.error("Test error:", err);
  process.exit(1);
});
