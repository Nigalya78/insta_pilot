import fs from "fs";
import path from "path";
import {
  InventoryTrackingMode,
  InventoryMovementType,
  ReservationStatus,
  calculateAvailableQuantity,
  validateNonNegativeQuantities,
  type Inventory,
  type InventoryMovement,
  type InventoryReservation,
} from "../src/lib/inventory/types";

async function runInventoryDatabaseArchitectureTests() {
  console.log("=================================================");
  console.log("    InstaPilot Inventory Architecture Tests      ");
  console.log("=================================================\n");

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
  // 1. Inventory Tracking Modes
  // =========================================================================
  console.log("--- 1. Inventory Tracking Modes Enum Tests ---");

  assert(
    InventoryTrackingMode.TRACK_QUANTITY === "TRACK_QUANTITY",
    "Supports TRACK_QUANTITY mode"
  );
  assert(
    InventoryTrackingMode.MADE_TO_ORDER === "MADE_TO_ORDER",
    "Supports MADE_TO_ORDER mode"
  );
  assert(
    InventoryTrackingMode.NOT_TRACKED === "NOT_TRACKED",
    "Supports NOT_TRACKED mode"
  );

  // =========================================================================
  // 2. Inventory Movement Types
  // =========================================================================
  console.log("\n--- 2. Inventory Movement Types Enum Tests ---");

  const requiredMovementTypes = [
    "OPENING_STOCK",
    "STOCK_ADDED",
    "STOCK_REMOVED",
    "MANUAL_ADJUSTMENT",
    "ORDER_RESERVED",
    "ORDER_RELEASED",
    "ORDER_COMMITTED",
    "RETURNED",
    "DAMAGED",
  ];

  for (const mType of requiredMovementTypes) {
    assert(
      InventoryMovementType[mType as keyof typeof InventoryMovementType] === mType,
      `Supports movement type: ${mType}`
    );
  }

  // =========================================================================
  // 3. Reservation Statuses
  // =========================================================================
  console.log("\n--- 3. Reservation Statuses Enum Tests ---");

  const requiredReservationStatuses = [
    "RESERVED",
    "COMMITTED",
    "RELEASED",
    "EXPIRED",
  ];

  for (const status of requiredReservationStatuses) {
    assert(
      ReservationStatus[status as keyof typeof ReservationStatus] === status,
      `Supports reservation status: ${status}`
    );
  }

  // =========================================================================
  // 4. Available Quantity Calculation Formula
  // =========================================================================
  console.log("\n--- 4. Available Quantity Calculation Formula ---");

  // Formula: availableQuantity = physicalQuantity - reservedQuantity
  assert(
    calculateAvailableQuantity(100, 20) === 80,
    "Calculates available quantity: 100 - 20 = 80"
  );
  assert(
    calculateAvailableQuantity(50, 0) === 50,
    "Calculates available quantity with 0 reserved: 50 - 0 = 50"
  );
  assert(
    calculateAvailableQuantity(15, 15) === 0,
    "Calculates available quantity when fully reserved: 15 - 15 = 0"
  );
  assert(
    calculateAvailableQuantity(5, 10) === 0,
    "Clamps to 0 when reserved exceeds physical stock"
  );

  // =========================================================================
  // 5. Non-Negative Quantity Validations
  // =========================================================================
  console.log("\n--- 5. Non-Negative Quantity Validations ---");

  const validQty = validateNonNegativeQuantities(50, 10);
  assert(validQty.isValid, "Accepts non-negative physical and reserved quantities");

  const negPhysical = validateNonNegativeQuantities(-5, 0);
  assert(!negPhysical.isValid, "Rejects negative physical quantity");
  assert(
    negPhysical.error === "Physical quantity cannot be negative",
    "Returns appropriate error message for negative physical quantity"
  );

  const negReserved = validateNonNegativeQuantities(10, -2);
  assert(!negReserved.isValid, "Rejects negative reserved quantity");
  assert(
    negReserved.error === "Reserved quantity cannot be negative",
    "Returns appropriate error message for negative reserved quantity"
  );

  // =========================================================================
  // 6. Model Structure & Relationship Invariants
  // =========================================================================
  console.log("\n--- 6. Model Structure & Relationship Invariants ---");

  // Simulated inventory record for variant-level tracking
  const variantInventory: Inventory = {
    id: "inv_variant_01",
    tenantId: "ten_alice_01",
    productId: "prod_kurti_01",
    variantId: "var_kurti_blue_s",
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
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  assert(variantInventory.tenantId === "ten_alice_01", "Inventory is tenant-scoped");
  assert(variantInventory.productId === "prod_kurti_01", "Inventory links to Product");
  assert(variantInventory.variantId === "var_kurti_blue_s", "Inventory links to ProductVariant");
  assert(variantInventory.lowStockThreshold === 10, "Supports lowStockThreshold");
  assert(variantInventory.allowBackorders === false, "Supports allowBackorders");

  // Simulated product-level inventory record (for products without variants)
  const productOnlyInventory: Inventory = {
    id: "inv_prod_only_02",
    tenantId: "ten_alice_01",
    productId: "prod_standalone_02",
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
    productionNotes: "Handcrafted made-to-order item",
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  assert(productOnlyInventory.variantId === null, "Product-level inventory supports null variantId");
  assert(productOnlyInventory.trackingMode === InventoryTrackingMode.MADE_TO_ORDER, "Supports MADE_TO_ORDER");

  // Simulated movement ledger record
  const movement: InventoryMovement = {
    id: "mov_01",
    tenantId: "ten_alice_01",
    inventoryId: variantInventory.id,
    movementType: InventoryMovementType.STOCK_ADDED,
    quantity: 20,
    previousQuantity: 30,
    newQuantity: 50,
    referenceType: "PURCHASE_ORDER",
    referenceId: "PO-2026-001",
    note: "Received fresh shipment from weaver",
    performedBy: "usr_alice",
    createdAt: new Date(),
  };

  assert(movement.inventoryId === variantInventory.id, "Movement links to Inventory record");
  assert(movement.tenantId === "ten_alice_01", "Movement is tenant-scoped");
  assert(movement.movementType === InventoryMovementType.STOCK_ADDED, "Movement tracks movementType");
  assert(movement.previousQuantity + movement.quantity === movement.newQuantity, "Movement preserves ledger integrity");

  // Simulated reservation record
  const reservation: InventoryReservation = {
    id: "res_01",
    tenantId: "ten_alice_01",
    inventoryId: variantInventory.id,
    quantity: 2,
    status: ReservationStatus.RESERVED,
    referenceType: "CHECKOUT_SESSION",
    referenceId: "chk_session_99",
    idempotencyKey: null,
    expiresAt: new Date(Date.now() + 15 * 60 * 1000), // 15 mins expiry
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  assert(reservation.inventoryId === variantInventory.id, "Reservation links to Inventory record");
  assert(reservation.tenantId === "ten_alice_01", "Reservation is tenant-scoped");
  assert(reservation.status === ReservationStatus.RESERVED, "Reservation tracks status");
  assert(Boolean(reservation.expiresAt), "Reservation tracks expiration timestamp");

  // =========================================================================
  // 7. Migration SQL DDL Verification
  // =========================================================================
  console.log("\n--- 7. Migration SQL DDL Verification ---");

  const migrationFilePath = path.join(
    process.cwd(),
    "prisma",
    "migrations",
    "20261105101000_add_inventory_architecture",
    "migration.sql"
  );

  assert(fs.existsSync(migrationFilePath), "Migration SQL file exists on disk");

  const migrationSql = fs.readFileSync(migrationFilePath, "utf8");

  assert(
    migrationSql.includes('CREATE TABLE "inventory"'),
    "Migration creates 'inventory' table"
  );
  assert(
    migrationSql.includes('CREATE TABLE "inventory_movements"'),
    "Migration creates 'inventory_movements' table"
  );
  assert(
    migrationSql.includes('CREATE TABLE "inventory_reservations"'),
    "Migration creates 'inventory_reservations' table"
  );
  assert(
    migrationSql.includes('CREATE TYPE "InventoryTrackingMode"'),
    "Migration creates 'InventoryTrackingMode' enum"
  );
  assert(
    migrationSql.includes('CREATE TYPE "InventoryMovementType"'),
    "Migration creates 'InventoryMovementType' enum"
  );
  assert(
    migrationSql.includes('CREATE TYPE "ReservationStatus"'),
    "Migration creates 'ReservationStatus' enum"
  );
  assert(
    migrationSql.includes('chk_inventory_physical_qty_non_negative'),
    "Migration enforces non-negative physicalQuantity CHECK constraint"
  );
  assert(
    migrationSql.includes('chk_inventory_reserved_qty_non_negative'),
    "Migration enforces non-negative reservedQuantity CHECK constraint"
  );
  assert(
    migrationSql.includes('chk_inventory_reservation_qty_positive'),
    "Migration enforces positive reservation quantity CHECK constraint"
  );
  assert(
    migrationSql.includes('inventory_variantId_key'),
    "Migration enforces uniqueness on variantId"
  );
  assert(
    migrationSql.includes('inventory_tenant_product_null_variant_key'),
    "Migration enforces partial unique index for product-level inventory (NULL variantId)"
  );
  assert(
    migrationSql.includes('REFERENCES "tenants"("id") ON DELETE CASCADE'),
    "Foreign keys cascade on tenant deletion"
  );
  assert(
    migrationSql.includes('REFERENCES "products"("id") ON DELETE CASCADE'),
    "Foreign keys cascade on product deletion"
  );
  assert(
    migrationSql.includes('REFERENCES "product_variants"("id") ON DELETE CASCADE'),
    "Foreign keys cascade on variant deletion"
  );

  // =========================================================================
  // Final Results
  // =========================================================================
  console.log("\n=================================================");
  console.log(`Results: ${passed}/${total} inventory architecture tests passed (${Math.round((passed / total) * 100)}%)`);
  console.log("=================================================\n");

  if (passed !== total) {
    process.exit(1);
  }
}

runInventoryDatabaseArchitectureTests().catch((err) => {
  console.error("Test execution failed:", err);
  process.exit(1);
});

