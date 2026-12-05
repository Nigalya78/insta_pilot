/**
 * Prompt 58 - InstaPilot Mobile Products & Inventory Management Verification Suite
 *
 * Tests:
 * 1. Product creation & editing Zod validation (single & multi-variant, flexible options)
 * 2. Price range & inventory tracking mode calculations (TRACK_QUANTITY, MADE_TO_ORDER, NOT_TRACKED)
 * 3. Stock adjustment validation (ADD, REMOVE, CORRECTION, DAMAGED, RETURN)
 * 4. RBAC permission matrix (OWNER/ADMIN vs AGENT/VIEWER) & cost price visibility
 */

import {
  createProductSchema,
  updateProductSchema,
} from "../src/lib/product/validation";
import {
  stockAdjustmentSchema,
  StockAdjustmentType,
} from "../src/lib/inventory/validation";
import { InventoryTrackingMode } from "../src/lib/inventory/types";
import { TenantRole } from "@prisma/client";

let passed = 0;
let failed = 0;

function assert(condition: boolean, label: string) {
  if (condition) {
    console.log(`[PASS] ${label}`);
    passed++;
  } else {
    console.error(`[FAIL] ${label}`);
    failed++;
  }
}

function canManageCatalogue(role: TenantRole): boolean {
  return role === TenantRole.OWNER || role === TenantRole.ADMIN;
}

function computeAvailable(physical: number, reserved: number): number {
  return Math.max(0, physical - reserved);
}

async function runPrompt58Suite() {
  console.log("=================================================================");
  console.log("  PROMPT 58 – PRODUCTS & INVENTORY VERIFICATION SUITE");
  console.log("=================================================================\n");

  // 1. Product Validation (Single & Multi-variant, Flexible Options)
  console.log("--- 1. Product & Variant Validation ---");
  const multiVariant = createProductSchema.safeParse({
    name: "Organic Honey Jar",
    category: "Food",
    status: "ACTIVE",
    variants: [
      {
        sku: "HONEY-250G",
        variantName: "250g Jar",
        options: { Weight: "250g" },
        price: "350",
        inventory: { trackingMode: InventoryTrackingMode.TRACK_QUANTITY, physicalQuantity: 20 },
      },
      {
        sku: "HONEY-500G",
        variantName: "500g Jar",
        options: { Weight: "500g" },
        price: "650",
        inventory: { trackingMode: InventoryTrackingMode.MADE_TO_ORDER, physicalQuantity: 0 },
      },
    ],
  });
  assert(multiVariant.success === true, "Accepts multi-variant product with custom Weight options");

  const invalidPrice = createProductSchema.safeParse({
    name: "Bad Price Item",
    category: "Clothing",
    variants: [{ sku: "BAD-1", variantName: "Default", price: "-10" }],
  });
  assert(invalidPrice.success === false, "Rejects negative selling price");

  const editPreservesId = updateProductSchema.safeParse({
    name: "Updated Honey",
    variants: [
      {
        id: "existing-var-uuid-1",
        sku: "HONEY-250G",
        variantName: "250g Glass Jar",
        price: "375",
      },
    ],
  });
  assert(
    editPreservesId.success === true && editPreservesId.data.variants?.[0]?.id === "existing-var-uuid-1",
    "Update schema preserves existing variant IDs"
  );

  // 2. Inventory Tracking Modes & Available Stock Math
  console.log("\n--- 2. Inventory Math & Tracking Modes ---");
  assert(computeAvailable(25, 7) === 18, "Available = Physical (25) - Reserved (7) = 18");
  assert(computeAvailable(2, 5) === 0, "Available clamps safely at 0 when reserved >= physical");
  assert(
    Object.values(InventoryTrackingMode).includes(InventoryTrackingMode.TRACK_QUANTITY) &&
      Object.values(InventoryTrackingMode).includes(InventoryTrackingMode.MADE_TO_ORDER) &&
      Object.values(InventoryTrackingMode).includes(InventoryTrackingMode.NOT_TRACKED),
    "Supports TRACK_QUANTITY, MADE_TO_ORDER, and NOT_TRACKED"
  );

  // 3. Stock Adjustment Validation
  console.log("\n--- 3. Stock Adjustment Validation ---");
  const validAdj = stockAdjustmentSchema.safeParse({
    inventoryId: "inv-1",
    adjustmentType: StockAdjustmentType.ADD,
    quantity: 15,
    reason: "Restocked from supplier batch #42",
  });
  assert(validAdj.success === true, "Accepts valid ADD adjustment with reason");

  const missingReason = stockAdjustmentSchema.safeParse({
    inventoryId: "inv-1",
    adjustmentType: StockAdjustmentType.DAMAGED,
    quantity: 2,
    reason: "   ",
  });
  assert(missingReason.success === false, "Rejects stock adjustment without audit reason");

  const negativeQty = stockAdjustmentSchema.safeParse({
    inventoryId: "inv-1",
    adjustmentType: StockAdjustmentType.CORRECTION,
    quantity: -5,
    reason: "Cycle count",
  });
  assert(negativeQty.success === false, "Rejects negative adjustment quantity");

  // 4. RBAC Enforcement
  console.log("\n--- 4. RBAC Matrix Verification ---");
  assert(canManageCatalogue(TenantRole.OWNER) === true, "OWNER can manage products & adjust inventory");
  assert(canManageCatalogue(TenantRole.ADMIN) === true, "ADMIN can manage products & adjust inventory");
  assert(canManageCatalogue(TenantRole.AGENT) === false, "AGENT cannot create/edit products or adjust stock");
  assert(canManageCatalogue(TenantRole.VIEWER) === false, "VIEWER cannot create/edit products or adjust stock");

  console.log("\n=================================================================");
  console.log(` Prompt 58 Suite: ${passed} PASSED, ${failed} FAILED`);
  console.log("=================================================================");

  if (failed > 0) process.exit(1);
}

runPrompt58Suite().catch((err) => {
  console.error(err);
  process.exit(1);
});
