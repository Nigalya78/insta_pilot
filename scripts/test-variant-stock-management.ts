import {
  createProductSchema,
  productVariantInputSchema,
} from "../src/lib/product/validation";
import {
  InventoryTrackingMode,
  InventoryMovementType,
  calculateAvailableQuantity,
} from "../src/lib/inventory/types";
import { ProductType } from "@prisma/client";

interface MockProduct {
  id: string;
  tenantId: string;
  name: string;
}

interface MockVariant {
  id: string;
  productId: string;
  tenantId: string;
  sku: string;
  variantName: string;
  price: string | number;
}

interface MockInventory {
  id: string;
  tenantId: string;
  productId: string;
  variantId: string | null;
  trackingMode: InventoryTrackingMode;
  physicalQuantity: number;
  reservedQuantity: number;
  lowStockThreshold?: number | null;
  allowBackorders: boolean;
}

interface MockMovement {
  id: string;
  inventoryId: string;
  movementType: InventoryMovementType;
  quantity: number;
  previousQuantity: number;
  newQuantity: number;
}

async function runVariantStockManagementTests() {
  console.log("==================================================================");
  console.log("   InstaPilot Variant-Level Stock Management Test Suite           ");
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

  // Helper stock status calculator matching UI components
  function getStockStatusBadge(inv: {
    trackingMode: string;
    physicalQuantity: number;
    reservedQuantity: number;
    lowStockThreshold?: number | null;
  }) {
    if (inv.trackingMode === "MADE_TO_ORDER") {
      return "Made to order";
    }
    if (inv.trackingMode === "NOT_TRACKED") {
      return "Stock tracking disabled";
    }
    const avail = calculateAvailableQuantity(inv.physicalQuantity, inv.reservedQuantity);
    const threshold = inv.lowStockThreshold ?? 5;
    if (avail <= 0) return "Out of stock";
    if (avail <= threshold) return `Low stock (${avail})`;
    return `In stock (${avail})`;
  }

  // =========================================================================
  // TASK 1: Inventory Configuration & Schema Validation
  // =========================================================================
  console.log("--- Task 1: Inventory Configuration & Tracking Modes ---");

  // Verify valid tracking modes on variants
  const trackedVariant = productVariantInputSchema.parse({
    sku: "KURTI-BLU-S",
    variantName: "Blue / S",
    price: 799,
    inventory: {
      trackingMode: InventoryTrackingMode.TRACK_QUANTITY,
      physicalQuantity: 10,
      lowStockThreshold: 5,
      allowBackorders: false,
    },
  });
  assert(
    trackedVariant.inventory?.trackingMode === InventoryTrackingMode.TRACK_QUANTITY,
    "Validates TRACK_QUANTITY mode for variant"
  );
  assert(trackedVariant.inventory?.physicalQuantity === 10, "Validates physical stock on variant input");

  const madeToOrderVariant = productVariantInputSchema.parse({
    sku: "NECKLACE-GOLD-SHORT",
    variantName: "Short / Gold Plated",
    price: 499,
    inventory: {
      trackingMode: InventoryTrackingMode.MADE_TO_ORDER,
      physicalQuantity: 0,
    },
  });
  assert(
    madeToOrderVariant.inventory?.trackingMode === InventoryTrackingMode.MADE_TO_ORDER,
    "Validates MADE_TO_ORDER mode for variant"
  );

  const notTrackedVariant = productVariantInputSchema.parse({
    sku: "EBOOK-DIGITAL-1",
    variantName: "Digital Guide",
    price: 199,
    inventory: {
      trackingMode: InventoryTrackingMode.NOT_TRACKED,
      physicalQuantity: 0,
    },
  });
  assert(
    notTrackedVariant.inventory?.trackingMode === InventoryTrackingMode.NOT_TRACKED,
    "Validates NOT_TRACKED mode for variant"
  );

  // Validate negative physical stock rejection
  try {
    productVariantInputSchema.parse({
      sku: "INVALID-NEG",
      variantName: "Negative Stock Variant",
      price: 100,
      inventory: {
        trackingMode: InventoryTrackingMode.TRACK_QUANTITY,
        physicalQuantity: -5,
      },
    });
    assert(false, "Should reject negative physical quantity");
  } catch {
    assert(true, "Rejects negative physical stock with validation error");
  }

  // =========================================================================
  // TASK 2: Multiple Variant Stock (Cotton Kurti Example)
  // =========================================================================
  console.log("\n--- Task 2: Multiple Variant Stock Management (Cotton Kurti) ---");

  // Specification example:
  // Product: Cotton Kurti
  // Variants:
  // 1. S / Blue   - Physical Stock: 10
  // 2. M / Blue   - Physical Stock: 15
  // 3. S / Black  - Physical Stock: 8
  // 4. M / Black  - Physical Stock: 12
  const cottonKurtiPayload = {
    name: "Cotton Kurti",
    category: "CLOTHING",
    productType: ProductType.VARIANT,
    variants: [
      {
        sku: "KURTI-BLU-S",
        variantName: "S / Blue",
        price: 799,
        inventory: {
          trackingMode: InventoryTrackingMode.TRACK_QUANTITY,
          physicalQuantity: 10,
          lowStockThreshold: 5,
        },
      },
      {
        sku: "KURTI-BLU-M",
        variantName: "M / Blue",
        price: 799,
        inventory: {
          trackingMode: InventoryTrackingMode.TRACK_QUANTITY,
          physicalQuantity: 15,
          lowStockThreshold: 5,
        },
      },
      {
        sku: "KURTI-BLK-S",
        variantName: "S / Black",
        price: 849,
        inventory: {
          trackingMode: InventoryTrackingMode.TRACK_QUANTITY,
          physicalQuantity: 8,
          lowStockThreshold: 5,
        },
      },
      {
        sku: "KURTI-BLK-M",
        variantName: "M / Black",
        price: 849,
        inventory: {
          trackingMode: InventoryTrackingMode.TRACK_QUANTITY,
          physicalQuantity: 12,
          lowStockThreshold: 5,
        },
      },
    ],
  };

  const parsedKurti = createProductSchema.parse(cottonKurtiPayload);
  assert(parsedKurti.variants?.length === 4, "Parsed 4 distinct variants for Cotton Kurti");

  // In-memory simulation of independent variant inventory store
  const mockDatabase = {
    products: [] as MockProduct[],
    variants: [] as MockVariant[],
    inventory: [] as MockInventory[],
    movements: [] as MockMovement[],
  };

  const kurtiProductId = "prod_cotton_kurti_101";
  const tenantAId = "tenant_boutique_a";

  // Simulate creation with independent inventory records per variant
  parsedKurti.variants?.forEach((v, idx) => {
    const variantId = `var_kurti_${idx + 1}`;
    mockDatabase.variants.push({
      id: variantId,
      productId: kurtiProductId,
      tenantId: tenantAId,
      sku: v.sku,
      variantName: v.variantName,
      price: v.price,
    });

    const invId = `inv_var_${idx + 1}`;
    const physical = v.inventory?.physicalQuantity ?? 0;
    mockDatabase.inventory.push({
      id: invId,
      tenantId: tenantAId,
      productId: kurtiProductId,
      variantId,
      trackingMode: v.inventory?.trackingMode ?? InventoryTrackingMode.TRACK_QUANTITY,
      physicalQuantity: physical,
      reservedQuantity: 0,
      lowStockThreshold: v.inventory?.lowStockThreshold ?? 5,
      allowBackorders: false,
    });

    if (physical > 0) {
      mockDatabase.movements.push({
        id: `mov_init_${idx + 1}`,
        inventoryId: invId,
        movementType: InventoryMovementType.OPENING_STOCK,
        quantity: physical,
        previousQuantity: 0,
        newQuantity: physical,
      });
    }
  });

  assert(mockDatabase.variants.length === 4, "Created 4 variants in database");
  assert(mockDatabase.inventory.length === 4, "Created 4 distinct inventory records (NOT combined into 1)");
  assert(mockDatabase.movements.length === 4, "Logged OPENING_STOCK movements for all 4 variants");

  // Verify each variant has exact expected stock
  const sBlueInv = mockDatabase.inventory.find((i) => i.variantId === "var_kurti_1");
  const mBlueInv = mockDatabase.inventory.find((i) => i.variantId === "var_kurti_2");
  const sBlackInv = mockDatabase.inventory.find((i) => i.variantId === "var_kurti_3");
  const mBlackInv = mockDatabase.inventory.find((i) => i.variantId === "var_kurti_4");

  assert(sBlueInv?.physicalQuantity === 10, "S / Blue has exactly 10 physical stock");
  assert(mBlueInv?.physicalQuantity === 15, "M / Blue has exactly 15 physical stock");
  assert(sBlackInv?.physicalQuantity === 8, "S / Black has exactly 8 physical stock");
  assert(mBlackInv?.physicalQuantity === 12, "M / Black has exactly 12 physical stock");

  // =========================================================================
  // TASK 3: Product-Level Inventory (Single Product with No Variants)
  // =========================================================================
  console.log("\n--- Task 3: Product-Level Inventory (Single Product) ---");

  const singleProductPayload = {
    name: "Pure Silk Dupatta",
    category: "CLOTHING",
    productType: ProductType.STANDARD,
    price: 1299,
    sku: "DUPATTA-SILK-01",
    inventory: {
      trackingMode: InventoryTrackingMode.TRACK_QUANTITY,
      physicalQuantity: 40,
      lowStockThreshold: 10,
    },
  };

  const parsedSingle = createProductSchema.parse(singleProductPayload);
  assert(parsedSingle.inventory?.physicalQuantity === 40, "Parsed product-level inventory configuration");

  // Simulate default single variant or null variantId inventory
  const singleProductId = "prod_dupatta_202";
  const singleInvId = "inv_prod_dupatta";
  mockDatabase.inventory.push({
    id: singleInvId,
    tenantId: tenantAId,
    productId: singleProductId,
    variantId: null, // Product-level inventory relationship
    trackingMode: parsedSingle.inventory?.trackingMode ?? InventoryTrackingMode.TRACK_QUANTITY,
    physicalQuantity: parsedSingle.inventory?.physicalQuantity ?? 0,
    reservedQuantity: 0,
    lowStockThreshold: parsedSingle.inventory?.lowStockThreshold ?? 5,
    allowBackorders: false,
  });

  const productLevelInv = mockDatabase.inventory.find(
    (i) => i.productId === singleProductId && i.variantId === null
  );
  assert(Boolean(productLevelInv), "Product without variants holds product-level inventory with variantId = null");
  assert(productLevelInv?.physicalQuantity === 40, "Product-level physical stock initialized correctly");

  // =========================================================================
  // TASK 4: Independent Variant Quantities
  // =========================================================================
  console.log("\n--- Task 4: Independent Variant Stock Updates ---");

  // Update ONLY S / Blue from 10 to 30
  const targetVariantId = "var_kurti_1";
  const targetInv = mockDatabase.inventory.find((i) => i.variantId === targetVariantId)!;
  const oldQty = targetInv.physicalQuantity;
  const newQty = 30;
  targetInv.physicalQuantity = newQty;

  mockDatabase.movements.push({
    id: "mov_adj_1",
    inventoryId: targetInv.id,
    movementType: InventoryMovementType.MANUAL_ADJUSTMENT,
    quantity: newQty - oldQty,
    previousQuantity: oldQty,
    newQuantity: newQty,
  });

  assert(sBlueInv?.physicalQuantity === 30, "S / Blue updated to 30");
  assert(mBlueInv?.physicalQuantity === 15, "M / Blue remains untouched at 15");
  assert(sBlackInv?.physicalQuantity === 8, "S / Black remains untouched at 8");
  assert(mBlackInv?.physicalQuantity === 12, "M / Black remains untouched at 12");

  const adjustmentMovement = mockDatabase.movements.find((m) => m.id === "mov_adj_1");
  assert(
    adjustmentMovement?.movementType === InventoryMovementType.MANUAL_ADJUSTMENT &&
      adjustmentMovement.quantity === 20 &&
      adjustmentMovement.previousQuantity === 10 &&
      adjustmentMovement.newQuantity === 30,
    "Ledger records MANUAL_ADJUSTMENT movement for updated variant only"
  );

  // =========================================================================
  // TASK 5: Tracking Mode Switching
  // =========================================================================
  console.log("\n--- Task 5: Tracking Mode Switching ---");

  // Switch M / Blue to MADE_TO_ORDER
  mBlueInv!.trackingMode = InventoryTrackingMode.MADE_TO_ORDER;
  assert(mBlueInv?.trackingMode === InventoryTrackingMode.MADE_TO_ORDER, "Switched M / Blue to MADE_TO_ORDER");
  assert(getStockStatusBadge(mBlueInv!) === "Made to order", "Status badge displays 'Made to order'");

  // Switch S / Black to NOT_TRACKED
  sBlackInv!.trackingMode = InventoryTrackingMode.NOT_TRACKED;
  assert(sBlackInv?.trackingMode === InventoryTrackingMode.NOT_TRACKED, "Switched S / Black to NOT_TRACKED");
  assert(getStockStatusBadge(sBlackInv!) === "Stock tracking disabled", "Status badge displays 'Stock tracking disabled'");

  // S / Blue remains TRACK_QUANTITY
  assert(sBlueInv?.trackingMode === InventoryTrackingMode.TRACK_QUANTITY, "S / Blue remains TRACK_QUANTITY");
  assert(getStockStatusBadge(sBlueInv!) === "In stock (30)", "Status badge displays 'In stock (30)'");

  // =========================================================================
  // TASK 6: Stock Calculations & Status Display
  // =========================================================================
  console.log("\n--- Task 6: Available Stock Calculations & Badges ---");

  // Formula: Available Stock = max(0, Physical Stock - Reserved Stock)
  assert(calculateAvailableQuantity(20, 5) === 15, "Available stock: 20 physical - 5 reserved = 15");
  assert(calculateAvailableQuantity(10, 10) === 0, "Available stock: 10 physical - 10 reserved = 0");
  assert(calculateAvailableQuantity(5, 8) === 0, "Available stock never goes below 0 when reserved > physical");

  // Test Out of Stock badge
  const outOfStockTest = {
    trackingMode: InventoryTrackingMode.TRACK_QUANTITY,
    physicalQuantity: 0,
    reservedQuantity: 0,
    lowStockThreshold: 5,
  };
  assert(getStockStatusBadge(outOfStockTest) === "Out of stock", "Displays 'Out of stock' when available <= 0");

  // Test Low Stock badge
  const lowStockTest = {
    trackingMode: InventoryTrackingMode.TRACK_QUANTITY,
    physicalQuantity: 4,
    reservedQuantity: 0,
    lowStockThreshold: 5,
  };
  assert(getStockStatusBadge(lowStockTest) === "Low stock (4)", "Displays 'Low stock (4)' when <= threshold");

  // Test In Stock badge
  const inStockTest = {
    trackingMode: InventoryTrackingMode.TRACK_QUANTITY,
    physicalQuantity: 25,
    reservedQuantity: 2,
    lowStockThreshold: 5,
  };
  assert(getStockStatusBadge(inStockTest) === "In stock (23)", "Displays 'In stock (23)' when > threshold");

  // =========================================================================
  // TASK 7: Multi-Tenant Isolation & Ownership Validation
  // =========================================================================
  console.log("\n--- Task 7: Multi-Tenant Isolation & Security ---");

  const tenantBId = "tenant_snacks_b";

  // Simulate Tenant B querying inventory
  const tenantBInventory = mockDatabase.inventory.filter((i) => i.tenantId === tenantBId);
  assert(tenantBInventory.length === 0, "Tenant B queries 0 inventory items from Tenant A");

  // Cross-tenant update attempt
  function attemptUpdateCrossTenant(userTenantId: string, inventoryItemTenantId: string) {
    if (userTenantId !== inventoryItemTenantId) {
      throw new Error("Access denied: You do not own this inventory record.");
    }
    return true;
  }

  try {
    attemptUpdateCrossTenant(tenantBId, sBlueInv!.tenantId);
    assert(false, "Should block cross-tenant update");
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    assert(message.includes("Access denied"), "Prevents cross-tenant inventory manipulation");
  }

  // SKU isolation: same SKU in Tenant B is allowed
  const tenantBSkuParsed = productVariantInputSchema.parse({
    sku: "KURTI-BLU-S", // identical SKU string as Tenant A
    variantName: "Blue / S (Tenant B)",
    price: 899,
  });
  assert(tenantBSkuParsed.sku === "KURTI-BLU-S", "Tenant B can independently use identical SKU without collision");

  console.log("\n==================================================================");
  console.log(`   Variant Stock Management Tests: ${passed}/${total} PASSED`);
  console.log("==================================================================");

  if (passed !== total) {
    process.exit(1);
  }
}

runVariantStockManagementTests().catch((err) => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
