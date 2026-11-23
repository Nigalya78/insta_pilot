import {
  initializeInventorySchema,
  updateInventorySettingsSchema,
} from "../src/lib/inventory/validation";
import {
  InventoryTrackingMode,
  InventoryMovementType,
  calculateAvailableQuantity,
  validateNonNegativeQuantities,
  formatInventoryWithStock,
  type Inventory,
  type InventoryMovement,
} from "../src/lib/inventory/types";
import {
  InventoryNotFoundError,
  InventoryConflictError,
  InventoryValidationError,
} from "../src/lib/inventory/service";
import { TenantAccessDeniedError, TenantNotFoundError } from "../src/lib/tenant/context";
import { TenantRole } from "@prisma/client";
import { ZodError } from "zod";

async function runInventoryBackendTests() {
  console.log("=================================================");
  console.log("     InstaPilot Inventory Backend Test Suite     ");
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
  // Simulated Multi-Tenant Environment Setup
  // =========================================================================
  const users = {
    alice: { id: "usr_alice", name: "Alice Owner", email: "alice@boutique.com" },
    adminSam: { id: "usr_sam", name: "Sam Admin", email: "sam@boutique.com" },
    agentAmy: { id: "usr_amy", name: "Amy Agent", email: "amy@boutique.com" },
    viewerDave: { id: "usr_dave", name: "Dave Viewer", email: "dave@boutique.com" },
    bob: { id: "usr_bob", name: "Bob Owner", email: "bob@snacks.com" },
    mallory: { id: "usr_mallory", name: "Mallory Attacker", email: "mallory@attacker.com" },
  };

  const tenants = {
    tenantA: { id: "ten_alice_aaa", slug: "alice-boutique", name: "Alice Boutique" },
    tenantB: { id: "ten_bob_bbb", slug: "bob-bites", name: "Bob Bites" },
  };

  const memberships = [
    { userId: users.alice.id, tenantId: tenants.tenantA.id, role: TenantRole.OWNER },
    { userId: users.adminSam.id, tenantId: tenants.tenantA.id, role: TenantRole.ADMIN },
    { userId: users.agentAmy.id, tenantId: tenants.tenantA.id, role: TenantRole.AGENT },
    { userId: users.viewerDave.id, tenantId: tenants.tenantA.id, role: TenantRole.VIEWER },
    { userId: users.bob.id, tenantId: tenants.tenantB.id, role: TenantRole.OWNER },
  ];

  // In-memory data store for products and variants
  interface MockProduct {
    id: string;
    tenantId: string;
    name: string;
    slug: string;
    category: string;
  }

  interface MockVariant {
    id: string;
    tenantId: string;
    productId: string;
    sku: string;
    variantName: string;
    price: string;
  }

  const productsStore: MockProduct[] = [
    {
      id: "prod_kurti",
      tenantId: tenants.tenantA.id,
      name: "Cotton Daily Kurti",
      slug: "cotton-daily-kurti",
      category: "CLOTHING",
    },
    {
      id: "prod_saree",
      tenantId: tenants.tenantA.id,
      name: "Silk Saree",
      slug: "silk-saree",
      category: "CLOTHING",
    },
    {
      id: "prod_laddu",
      tenantId: tenants.tenantB.id,
      name: "Millet Laddu",
      slug: "millet-laddu",
      category: "FOOD",
    },
  ];

  const variantsStore: MockVariant[] = [
    {
      id: "var_kurti_s",
      tenantId: tenants.tenantA.id,
      productId: "prod_kurti",
      sku: "KURTI-S",
      variantName: "Blue / S",
      price: "799.00",
    },
    {
      id: "var_kurti_m",
      tenantId: tenants.tenantA.id,
      productId: "prod_kurti",
      sku: "KURTI-M",
      variantName: "Blue / M",
      price: "799.00",
    },
    {
      id: "var_laddu_500g",
      tenantId: tenants.tenantB.id,
      productId: "prod_laddu",
      sku: "LADDU-500G",
      variantName: "500g",
      price: "280.00",
    },
  ];

  const inventoryStore: Inventory[] = [];
  const movementsStore: InventoryMovement[] = [];

  // Tenant access helper matching assertTenantAccess
  function resolveTenant(userId: string, tenantSlug: string, allowedRoles?: TenantRole[]) {
    if (!userId) throw new TenantAccessDeniedError("User must be authenticated", 401);
    const targetTenant = Object.values(tenants).find((t) => t.slug === tenantSlug);
    if (!targetTenant) throw new TenantNotFoundError("Workspace not found", 404);

    const membership = memberships.find(
      (m) => m.userId === userId && m.tenantId === targetTenant.id
    );
    if (!membership) throw new TenantAccessDeniedError("Access to workspace denied", 403);

    if (allowedRoles && !allowedRoles.includes(membership.role)) {
      throw new TenantAccessDeniedError("Insufficient permissions for this operation", 403);
    }

    return { tenant: targetTenant, membership, tenantId: targetTenant.id, role: membership.role };
  }

  // Mock implementation of service layer functions
  function mockInitializeInventory(
    userId: string,
    tenantSlug: string,
    input: unknown
  ) {
    const validated = initializeInventorySchema.parse(input);
    const context = resolveTenant(userId, tenantSlug, [TenantRole.OWNER, TenantRole.ADMIN]);

    const product = productsStore.find((p) => p.id === validated.productId);
    if (!product || product.tenantId !== context.tenantId) {
      throw new InventoryNotFoundError("Product not found in this workspace", 404);
    }

    if (validated.variantId) {
      const variant = variantsStore.find((v) => v.id === validated.variantId);
      if (!variant || variant.tenantId !== context.tenantId) {
        throw new InventoryNotFoundError("Product variant not found in this workspace", 404);
      }
      if (variant.productId !== product.id) {
        throw new InventoryValidationError("Variant does not belong to the specified product", 400);
      }

      const existing = inventoryStore.find(
        (i) => i.tenantId === context.tenantId && i.variantId === validated.variantId
      );
      if (existing) {
        throw new InventoryConflictError("Inventory record already exists for this variant", 409);
      }
    } else {
      const existing = inventoryStore.find(
        (i) => i.tenantId === context.tenantId && i.productId === validated.productId && i.variantId === null
      );
      if (existing) {
        throw new InventoryConflictError("Product-level inventory record already exists for this product", 409);
      }
    }

    const newInv: Inventory = {
      id: `inv_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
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
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    inventoryStore.push(newInv);

    if (validated.physicalQuantity > 0) {
      movementsStore.push({
        id: `mov_${Date.now()}`,
        tenantId: context.tenantId,
        inventoryId: newInv.id,
        movementType: InventoryMovementType.OPENING_STOCK,
        quantity: validated.physicalQuantity,
        previousQuantity: 0,
        newQuantity: validated.physicalQuantity,
        referenceType: "INITIALIZATION",
        referenceId: newInv.id,
        note: validated.openingNote ?? "Initial stock recorded upon inventory initialization",
        performedBy: userId,
        createdAt: new Date(),
      });
    }

    return formatInventoryWithStock(newInv);
  }

  function mockGetInventoryByProduct(userId: string, tenantSlug: string, productId: string) {
    const context = resolveTenant(userId, tenantSlug);
    const product = productsStore.find((p) => p.id === productId);
    if (!product || product.tenantId !== context.tenantId) {
      throw new InventoryNotFoundError("Product not found in this workspace", 404);
    }

    const items = inventoryStore.filter(
      (i) => i.tenantId === context.tenantId && i.productId === productId
    );

    return {
      product,
      inventories: items.map(formatInventoryWithStock),
    };
  }

  function mockGetInventoryByVariant(userId: string, tenantSlug: string, variantId: string) {
    const context = resolveTenant(userId, tenantSlug);
    const variant = variantsStore.find((v) => v.id === variantId);
    if (!variant || variant.tenantId !== context.tenantId) {
      throw new InventoryNotFoundError("Product variant not found in this workspace", 404);
    }

    const item = inventoryStore.find(
      (i) => i.tenantId === context.tenantId && i.variantId === variantId
    );
    if (!item) {
      throw new InventoryNotFoundError("No inventory configured for this variant", 404);
    }

    return formatInventoryWithStock(item);
  }

  function mockUpdateInventorySettings(
    userId: string,
    tenantSlug: string,
    inventoryId: string,
    input: unknown
  ) {
    const validated = updateInventorySettingsSchema.parse(input);
    const context = resolveTenant(userId, tenantSlug, [TenantRole.OWNER, TenantRole.ADMIN]);

    const item = inventoryStore.find((i) => i.id === inventoryId && i.tenantId === context.tenantId);
    if (!item) {
      throw new InventoryNotFoundError("Inventory record not found in this workspace", 404);
    }

    if (
      validated.physicalQuantity !== undefined &&
      validated.physicalQuantity !== item.physicalQuantity
    ) {
      const delta = validated.physicalQuantity - item.physicalQuantity;
      movementsStore.push({
        id: `mov_${Date.now()}`,
        tenantId: context.tenantId,
        inventoryId: item.id,
        movementType: InventoryMovementType.MANUAL_ADJUSTMENT,
        quantity: delta,
        previousQuantity: item.physicalQuantity,
        newQuantity: validated.physicalQuantity,
        referenceType: "MANUAL_ADJUSTMENT",
        referenceId: item.id,
        note: validated.adjustmentNote ?? "Manual quantity adjustment",
        performedBy: userId,
        createdAt: new Date(),
      });
      item.physicalQuantity = validated.physicalQuantity;
    }

    if (validated.trackingMode) item.trackingMode = validated.trackingMode;
    if (validated.lowStockThreshold !== undefined) item.lowStockThreshold = validated.lowStockThreshold;
    if (validated.allowBackorders !== undefined) item.allowBackorders = validated.allowBackorders;
    item.updatedAt = new Date();

    return formatInventoryWithStock(item);
  }

  // =========================================================================
  // 1. Zod Validation Tests
  // =========================================================================
  console.log("--- 1. Zod Validation Tests ---");

  assert(
    (() => {
      try {
        initializeInventorySchema.parse({
          productId: "prod_1",
          physicalQuantity: -10,
        });
        return false;
      } catch (e) {
        return e instanceof ZodError && e.issues.some((i) => i.message.includes("negative"));
      }
    })(),
    "Rejects negative physicalQuantity"
  );

  assert(
    (() => {
      try {
        initializeInventorySchema.parse({
          productId: "prod_1",
          lowStockThreshold: -3,
        });
        return false;
      } catch (e) {
        return e instanceof ZodError && e.issues.some((i) => i.message.includes("negative"));
      }
    })(),
    "Rejects negative lowStockThreshold"
  );

  assert(
    (() => {
      try {
        initializeInventorySchema.parse({
          productId: "",
        });
        return false;
      } catch (e) {
        return e instanceof ZodError;
      }
    })(),
    "Requires non-empty productId"
  );

  assert(
    (() => {
      try {
        updateInventorySettingsSchema.parse({
          physicalQuantity: -1,
        });
        return false;
      } catch (e) {
        return e instanceof ZodError;
      }
    })(),
    "Update schema rejects negative physicalQuantity"
  );

  // =========================================================================
  // 2. Inventory Initialization Tests
  // =========================================================================
  console.log("\n--- 2. Inventory Initialization Tests ---");

  const inv1 = mockInitializeInventory(users.alice.id, tenants.tenantA.slug, {
    productId: "prod_kurti",
    variantId: "var_kurti_s",
    trackingMode: InventoryTrackingMode.TRACK_QUANTITY,
    physicalQuantity: 50,
    lowStockThreshold: 10,
    allowBackorders: false,
    openingNote: "Initial seasonal stock",
  });

  assert(inv1.productId === "prod_kurti", "Initialized inventory has correct productId");
  assert(inv1.variantId === "var_kurti_s", "Initialized inventory has correct variantId");
  assert(inv1.physicalQuantity === 50, "Physical quantity initialized to 50");
  assert(inv1.reservedQuantity === 0, "Reserved quantity begins at 0");
  assert(inv1.availableQuantity === 50, "Available quantity computed correctly (50 - 0 = 50)");
  assert(inv1.lowStockThreshold === 10, "Low stock threshold set to 10");

  const openingMov = movementsStore.find((m) => m.inventoryId === inv1.id);
  assert(Boolean(openingMov), "Automatically created initial movement ledger record");
  assert(openingMov?.movementType === InventoryMovementType.OPENING_STOCK, "Movement is OPENING_STOCK");
  assert(openingMov?.quantity === 50, "Movement quantity matches initial stock (50)");
  assert(openingMov?.performedBy === users.alice.id, "Movement records authenticated userId");

  // Product-level inventory initialization (for standalone product without variants)
  const invProductLevel = mockInitializeInventory(users.alice.id, tenants.tenantA.slug, {
    productId: "prod_saree",
    variantId: null,
    trackingMode: InventoryTrackingMode.MADE_TO_ORDER,
    physicalQuantity: 0,
    allowBackorders: true,
  });

  assert(invProductLevel.variantId === null, "Product-level inventory supports null variantId");
  assert(invProductLevel.trackingMode === InventoryTrackingMode.MADE_TO_ORDER, "Supports MADE_TO_ORDER");
  assert(invProductLevel.allowBackorders === true, "Supports allowBackorders: true");

  // =========================================================================
  // 3. Inventory Retrieval Tests
  // =========================================================================
  console.log("\n--- 3. Inventory Retrieval Tests ---");

  // Also initialize second variant of kurti
  mockInitializeInventory(users.alice.id, tenants.tenantA.slug, {
    productId: "prod_kurti",
    variantId: "var_kurti_m",
    physicalQuantity: 30,
  });

  const productInvResult = mockGetInventoryByProduct(
    users.alice.id,
    tenants.tenantA.slug,
    "prod_kurti"
  );
  assert(productInvResult.inventories.length === 2, "Returns all variant inventories for product (2 variants)");
  assert(productInvResult.product.name === "Cotton Daily Kurti", "Includes product details");

  const variantInvResult = mockGetInventoryByVariant(
    users.alice.id,
    tenants.tenantA.slug,
    "var_kurti_s"
  );
  assert(variantInvResult.variantId === "var_kurti_s", "Retrieves exact inventory by variantId");
  assert(variantInvResult.availableQuantity === 50, "Calculates available stock on retrieval");

  // Read-only user can retrieve
  const daveResult = mockGetInventoryByVariant(
    users.viewerDave.id,
    tenants.tenantA.slug,
    "var_kurti_s"
  );
  assert(daveResult.variantId === "var_kurti_s", "VIEWER role can retrieve inventory");

  // =========================================================================
  // 4. Updating Settings & Stock Adjustment Tests
  // =========================================================================
  console.log("\n--- 4. Updating Settings & Stock Adjustment Tests ---");

  const updatedInv = mockUpdateInventorySettings(
    users.adminSam.id,
    tenants.tenantA.slug,
    inv1.id,
    {
      lowStockThreshold: 15,
      allowBackorders: true,
      physicalQuantity: 65, // Adjusted from 50 to 65 (+15)
      adjustmentNote: "Restocked 15 additional pieces from warehouse",
    }
  );

  assert(updatedInv.lowStockThreshold === 15, "Updated lowStockThreshold to 15");
  assert(updatedInv.allowBackorders === true, "Updated allowBackorders to true");
  assert(updatedInv.physicalQuantity === 65, "Updated physicalQuantity to 65");
  assert(updatedInv.availableQuantity === 65, "Available stock recomputed to 65");

  const adjustMov = movementsStore.find(
    (m) => m.inventoryId === inv1.id && m.movementType === InventoryMovementType.MANUAL_ADJUSTMENT
  );
  assert(Boolean(adjustMov), "Logged MANUAL_ADJUSTMENT movement in ledger");
  assert(adjustMov?.quantity === 15, "Ledger logs delta quantity (+15)");
  assert(adjustMov?.previousQuantity === 50, "Ledger logs previousQuantity (50)");
  assert(adjustMov?.newQuantity === 65, "Ledger logs newQuantity (65)");
  assert(adjustMov?.performedBy === users.adminSam.id, "Ledger records admin user who performed adjustment");

  // =========================================================================
  // 5. Product and Variant Ownership Validation
  // =========================================================================
  console.log("\n--- 5. Product and Variant Ownership Validation ---");

  // Attempt to initialize inventory for a product belonging to another tenant
  assert(
    (() => {
      try {
        mockInitializeInventory(users.alice.id, tenants.tenantA.slug, {
          productId: "prod_laddu", // Belongs to Tenant B
          physicalQuantity: 10,
        });
        return false;
      } catch (e) {
        return e instanceof InventoryNotFoundError;
      }
    })(),
    "Blocks initializing inventory for another tenant's product (404/Isolated)"
  );

  // Attempt to initialize variant that belongs to another tenant
  assert(
    (() => {
      try {
        mockInitializeInventory(users.alice.id, tenants.tenantA.slug, {
          productId: "prod_kurti",
          variantId: "var_laddu_500g", // Belongs to Tenant B
          physicalQuantity: 10,
        });
        return false;
      } catch (e) {
        return e instanceof InventoryNotFoundError;
      }
    })(),
    "Blocks variant belonging to another tenant"
  );

  // Attempt to initialize variant with wrong productId
  assert(
    (() => {
      try {
        mockInitializeInventory(users.alice.id, tenants.tenantA.slug, {
          productId: "prod_saree",
          variantId: "var_kurti_s", // Belongs to prod_kurti, not prod_saree
          physicalQuantity: 10,
        });
        return false;
      } catch (e) {
        return e instanceof InventoryValidationError && e.message.includes("does not belong to the specified product");
      }
    })(),
    "Blocks variant with mismatched product ID (400)"
  );

  // =========================================================================
  // 6. Duplicate Inventory Prevention
  // =========================================================================
  console.log("\n--- 6. Duplicate Inventory Prevention ---");

  // Attempt to re-initialize inventory for var_kurti_s (already initialized)
  assert(
    (() => {
      try {
        mockInitializeInventory(users.alice.id, tenants.tenantA.slug, {
          productId: "prod_kurti",
          variantId: "var_kurti_s",
          physicalQuantity: 10,
        });
        return false;
      } catch (e) {
        return e instanceof InventoryConflictError && e.message.includes("already exists for this variant");
      }
    })(),
    "Throws InventoryConflictError (409) on duplicate variant inventory initialization"
  );

  // Attempt to re-initialize product-level inventory for prod_saree (already initialized)
  assert(
    (() => {
      try {
        mockInitializeInventory(users.alice.id, tenants.tenantA.slug, {
          productId: "prod_saree",
          variantId: null,
          physicalQuantity: 10,
        });
        return false;
      } catch (e) {
        return e instanceof InventoryConflictError && e.message.includes("already exists for this product");
      }
    })(),
    "Throws InventoryConflictError (409) on duplicate product-level inventory initialization"
  );

  // =========================================================================
  // 7. Multi-Tenant Isolation
  // =========================================================================
  console.log("\n--- 7. Multi-Tenant Isolation ---");

  // Bob (Tenant B) attempts to read Alice's inventory (Tenant A)
  assert(
    (() => {
      try {
        mockGetInventoryByProduct(users.bob.id, tenants.tenantA.slug, "prod_kurti");
        return false;
      } catch (e) {
        return e instanceof TenantAccessDeniedError && e.statusCode === 403;
      }
    })(),
    "Blocks cross-tenant inventory read by Bob on Tenant A workspace (403)"
  );

  // Bob (Tenant B) attempts to update Alice's inventory
  assert(
    (() => {
      try {
        mockUpdateInventorySettings(users.bob.id, tenants.tenantA.slug, inv1.id, {
          physicalQuantity: 999,
        });
        return false;
      } catch (e) {
        return e instanceof TenantAccessDeniedError && e.statusCode === 403;
      }
    })(),
    "Blocks cross-tenant inventory mutation by Bob (403)"
  );

  // Bob can initialize his own product in Tenant B without conflict
  const bobInv = mockInitializeInventory(users.bob.id, tenants.tenantB.slug, {
    productId: "prod_laddu",
    variantId: "var_laddu_500g",
    physicalQuantity: 100,
  });
  assert(bobInv.tenantId === tenants.tenantB.id, "Bob successfully manages isolated inventory in Tenant B");

  // Mallory (unauthorized non-member)
  assert(
    (() => {
      try {
        mockGetInventoryByProduct(users.mallory.id, tenants.tenantA.slug, "prod_kurti");
        return false;
      } catch (e) {
        return e instanceof TenantAccessDeniedError && e.statusCode === 403;
      }
    })(),
    "Blocks unauthorized non-member from reading inventory (403)"
  );

  // Unauthenticated request
  assert(
    (() => {
      try {
        mockGetInventoryByProduct("", tenants.tenantA.slug, "prod_kurti");
        return false;
      } catch (e) {
        return e instanceof TenantAccessDeniedError && e.statusCode === 401;
      }
    })(),
    "Blocks unauthenticated request (401)"
  );

  // =========================================================================
  // 8. Role-Based Permissions (RBAC)
  // =========================================================================
  console.log("\n--- 8. Role-Based Permissions (RBAC) ---");

  // OWNER can mutate
  assert(
    Boolean(
      mockUpdateInventorySettings(users.alice.id, tenants.tenantA.slug, inv1.id, {
        lowStockThreshold: 12,
      })
    ),
    "OWNER has mutation permission"
  );

  // ADMIN can mutate
  assert(
    Boolean(
      mockUpdateInventorySettings(users.adminSam.id, tenants.tenantA.slug, inv1.id, {
        lowStockThreshold: 14,
      })
    ),
    "ADMIN has mutation permission"
  );

  // VIEWER cannot mutate (read-only)
  assert(
    (() => {
      try {
        mockUpdateInventorySettings(users.viewerDave.id, tenants.tenantA.slug, inv1.id, {
          lowStockThreshold: 20,
        });
        return false;
      } catch (e) {
        return e instanceof TenantAccessDeniedError && e.statusCode === 403;
      }
    })(),
    "VIEWER is blocked from mutating inventory settings (403 Forbidden)"
  );

  // AGENT cannot mutate (read-only)
  assert(
    (() => {
      try {
        mockUpdateInventorySettings(users.agentAmy.id, tenants.tenantA.slug, inv1.id, {
          lowStockThreshold: 20,
        });
        return false;
      } catch (e) {
        return e instanceof TenantAccessDeniedError && e.statusCode === 403;
      }
    })(),
    "AGENT is blocked from mutating inventory settings (403 Forbidden)"
  );

  // =========================================================================
  // 9. Stock Calculation & Edge Cases
  // =========================================================================
  console.log("\n--- 9. Stock Calculation & Edge Cases ---");

  assert(calculateAvailableQuantity(100, 25) === 75, "Available stock calculation: 100 - 25 = 75");
  assert(calculateAvailableQuantity(20, 20) === 0, "Available stock is 0 when fully reserved");
  assert(calculateAvailableQuantity(10, 15) === 0, "Available stock never goes below 0 when over-reserved");

  const validQtys = validateNonNegativeQuantities(10, 5);
  assert(validQtys.isValid, "Non-negative quantities are valid");

  const invalidQty = validateNonNegativeQuantities(-1, 0);
  assert(!invalidQty.isValid, "Negative quantity is flagged as invalid");

  // =========================================================================
  // Final Results
  // =========================================================================
  console.log("\n=================================================");
  console.log(`Results: ${passed}/${total} inventory backend tests passed (${Math.round((passed / total) * 100)}%)`);
  console.log("=================================================\n");

  if (passed !== total) {
    process.exit(1);
  }
}

runInventoryBackendTests().catch((err) => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
