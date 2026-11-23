import {
  createProductSchema,
  updateProductSchema,
  createVariantSchema,
  updateVariantSchema,
  createProductImageSchema,
  listProductsQuerySchema,
} from "../src/lib/product/validation";
import {
  ProductConflictError,
  ProductNotFoundError,
  VariantNotFoundError,
  ImageNotFoundError,
  slugify,
} from "../src/lib/product/service";
import { TenantAccessDeniedError, TenantNotFoundError } from "../src/lib/tenant/context";
import { ProductStatus, ProductType, TenantRole } from "@prisma/client";
import { ZodError } from "zod";

async function runProductBackendTests() {
  console.log("=================================================");
  console.log("   InstaPilot Product Backend Verification       ");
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

  // --- Simulated Multi-Tenant Environment ---
  const users = {
    alice: { id: "usr_alice_1", email: "alice@fashion.com", name: "Alice" },
    bob: { id: "usr_bob_2", email: "bob@snacks.com", name: "Bob" },
    mallory: { id: "usr_mallory_3", email: "mallory@attacker.com", name: "Mallory" },
    viewerDave: { id: "usr_dave_4", email: "dave@fashion.com", name: "Dave" },
  };

  const tenants = {
    tenantA: {
      id: "ten_alice_aaa",
      slug: "alice-boutique",
      name: "Alice Boutique",
    },
    tenantB: {
      id: "ten_bob_bbb",
      slug: "bob-bites",
      name: "Bob Bites",
    },
  };

  const memberships = [
    { userId: users.alice.id, tenantId: tenants.tenantA.id, role: TenantRole.OWNER },
    { userId: users.bob.id, tenantId: tenants.tenantB.id, role: TenantRole.OWNER },
    { userId: users.viewerDave.id, tenantId: tenants.tenantA.id, role: TenantRole.VIEWER },
  ];

  // In-memory data store for isolated testing
  interface StoredVariant {
    id: string;
    tenantId: string;
    productId: string;
    sku: string;
    variantName: string;
    options: Record<string, unknown>;
    price: string;
    compareAtPrice: string | null;
    costPrice: string | null;
    barcode: string | null;
    isActive: boolean;
    createdAt: Date;
    updatedAt: Date;
  }

  interface StoredImage {
    id: string;
    tenantId: string;
    productId: string;
    variantId: string | null;
    imageUrl: string;
    storageKey: string;
    altText: string | null;
    displayOrder: number;
    isPrimary: boolean;
    createdAt: Date;
  }

  interface StoredProduct {
    id: string;
    tenantId: string;
    name: string;
    slug: string;
    description: string | null;
    category: string;
    brand: string | null;
    productType: ProductType;
    status: ProductStatus;
    attributes: Record<string, unknown>;
    createdAt: Date;
    updatedAt: Date;
    variants: StoredVariant[];
    images: StoredImage[];
  }

  const productsStore: StoredProduct[] = [];

  function resolveTenant(userId: string, tenantSlug: string, requiredRoles?: TenantRole[]) {
    if (!userId) throw new TenantAccessDeniedError("User must be authenticated", 401);

    const targetTenant = Object.values(tenants).find((t) => t.slug === tenantSlug);
    if (!targetTenant) throw new TenantNotFoundError("Workspace not found", 404);

    const mem = memberships.find((m) => m.userId === userId && m.tenantId === targetTenant.id);
    if (!mem) throw new TenantAccessDeniedError("You do not have access to this workspace", 403);

    if (requiredRoles && !requiredRoles.includes(mem.role)) {
      throw new TenantAccessDeniedError("Insufficient permissions", 403);
    }

    return { tenant: targetTenant, role: mem.role };
  }

  // --- Implementation of Domain Services using the Mock Store ---

  function mockCreateProduct(userId: string, slug: string, rawInput: unknown) {
    const validated = createProductSchema.parse(rawInput);
    const { tenant } = resolveTenant(userId, slug, [TenantRole.OWNER, TenantRole.ADMIN]);

    const baseSlug = validated.slug ? slugify(validated.slug) : slugify(validated.name);
    let finalSlug = baseSlug;
    let counter = 1;

    while (productsStore.some((p) => p.tenantId === tenant.id && p.slug === finalSlug)) {
      finalSlug = `${baseSlug}-${counter}`;
      counter++;
    }

    const productId = `prod_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const newProduct: StoredProduct = {
      id: productId,
      tenantId: tenant.id,
      name: validated.name,
      slug: finalSlug,
      description: validated.description ?? null,
      category: validated.category,
      brand: validated.brand ?? null,
      productType: validated.productType,
      status: validated.status,
      attributes: (validated.attributes as Record<string, unknown>) ?? {},
      createdAt: new Date(),
      updatedAt: new Date(),
      variants: [],
      images: [],
    };

    if (validated.price !== undefined && validated.price !== null) {
      const variantSku = validated.sku || `${finalSlug.toUpperCase()}-DEF`;
      const skuExists = productsStore.some(
        (p) => p.tenantId === tenant.id && p.variants.some((v) => v.sku === variantSku)
      );
      if (skuExists) {
        throw new ProductConflictError(`SKU '${variantSku}' already exists in this workspace`);
      }

      newProduct.variants.push({
        id: `var_${Date.now()}_def`,
        tenantId: tenant.id,
        productId,
        sku: variantSku,
        variantName: validated.variantName || "Default",
        options: {},
        price: validated.price,
        compareAtPrice: validated.compareAtPrice ?? null,
        costPrice: validated.costPrice ?? null,
        barcode: validated.barcode ?? null,
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
    }

    productsStore.push(newProduct);
    return newProduct;
  }

  function mockGetProductById(userId: string, slug: string, productId: string) {
    const { tenant } = resolveTenant(userId, slug);
    const product = productsStore.find((p) => p.id === productId && p.tenantId === tenant.id);
    if (!product) throw new ProductNotFoundError();
    return product;
  }

  function mockListProducts(userId: string, slug: string, query: unknown) {
    const validated = listProductsQuerySchema.parse(query);
    const { tenant } = resolveTenant(userId, slug);

    let filtered = productsStore.filter((p) => p.tenantId === tenant.id);

    if (validated.status) {
      filtered = filtered.filter((p) => p.status === validated.status);
    } else if (validated.excludeArchived) {
      filtered = filtered.filter((p) => p.status !== ProductStatus.ARCHIVED);
    }

    if (validated.category) {
      filtered = filtered.filter((p) => p.category.toLowerCase() === validated.category?.toLowerCase());
    }

    if (validated.search) {
      const s = validated.search.toLowerCase();
      filtered = filtered.filter(
        (p) =>
          p.name.toLowerCase().includes(s) ||
          (p.description && p.description.toLowerCase().includes(s)) ||
          p.slug.toLowerCase().includes(s)
      );
    }

    const total = filtered.length;
    const skip = (validated.page - 1) * validated.limit;
    const products = filtered.slice(skip, skip + validated.limit);

    return {
      products,
      pagination: {
        total,
        page: validated.page,
        limit: validated.limit,
        totalPages: Math.ceil(total / validated.limit) || 1,
      },
    };
  }

  function mockUpdateProduct(userId: string, slug: string, productId: string, rawInput: unknown) {
    const validated = updateProductSchema.parse(rawInput);
    const { tenant } = resolveTenant(userId, slug, [TenantRole.OWNER, TenantRole.ADMIN]);

    const product = productsStore.find((p) => p.id === productId && p.tenantId === tenant.id);
    if (!product) throw new ProductNotFoundError();

    if (validated.slug && validated.slug !== product.slug) {
      const slugExists = productsStore.some(
        (p) => p.tenantId === tenant.id && p.slug === validated.slug && p.id !== productId
      );
      if (slugExists) {
        throw new ProductConflictError(`Product with slug '${validated.slug}' already exists in this workspace`);
      }
      product.slug = validated.slug;
    }

    if (validated.name !== undefined) product.name = validated.name;
    if (validated.description !== undefined) product.description = validated.description;
    if (validated.category !== undefined) product.category = validated.category;
    if (validated.brand !== undefined) product.brand = validated.brand;
    if (validated.productType !== undefined) product.productType = validated.productType;
    if (validated.status !== undefined) product.status = validated.status;
    if (validated.attributes !== undefined) product.attributes = validated.attributes as Record<string, unknown>;

    product.updatedAt = new Date();
    return product;
  }

  function mockArchiveProduct(userId: string, slug: string, productId: string) {
    const { tenant } = resolveTenant(userId, slug, [TenantRole.OWNER, TenantRole.ADMIN]);
    const product = productsStore.find((p) => p.id === productId && p.tenantId === tenant.id);
    if (!product) throw new ProductNotFoundError();

    product.status = ProductStatus.ARCHIVED;
    product.updatedAt = new Date();
    return product;
  }

  function mockCreateVariant(userId: string, slug: string, productId: string, rawInput: unknown) {
    const validated = createVariantSchema.parse(rawInput);
    const { tenant } = resolveTenant(userId, slug, [TenantRole.OWNER, TenantRole.ADMIN]);

    const product = productsStore.find((p) => p.id === productId && p.tenantId === tenant.id);
    if (!product) throw new ProductNotFoundError();

    const skuExists = productsStore.some(
      (p) => p.tenantId === tenant.id && p.variants.some((v) => v.sku === validated.sku)
    );
    if (skuExists) {
      throw new ProductConflictError(`SKU '${validated.sku}' already exists in this workspace`);
    }

    const newVariant: StoredVariant = {
      id: `var_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      tenantId: tenant.id,
      productId,
      sku: validated.sku,
      variantName: validated.variantName,
      options: (validated.options as Record<string, unknown>) ?? {},
      price: validated.price,
      compareAtPrice: validated.compareAtPrice ?? null,
      costPrice: validated.costPrice ?? null,
      barcode: validated.barcode ?? null,
      isActive: validated.isActive,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    product.variants.push(newVariant);
    return newVariant;
  }

  function mockUpdateVariant(
    userId: string,
    slug: string,
    productId: string,
    variantId: string,
    rawInput: unknown
  ) {
    const validated = updateVariantSchema.parse(rawInput);
    const { tenant } = resolveTenant(userId, slug, [TenantRole.OWNER, TenantRole.ADMIN]);

    const product = productsStore.find((p) => p.id === productId && p.tenantId === tenant.id);
    if (!product) throw new ProductNotFoundError();

    const variant = product.variants.find((v) => v.id === variantId);
    if (!variant) throw new VariantNotFoundError();

    if (validated.sku && validated.sku !== variant.sku) {
      const skuExists = productsStore.some(
        (p) => p.tenantId === tenant.id && p.variants.some((v) => v.sku === validated.sku && v.id !== variantId)
      );
      if (skuExists) {
        throw new ProductConflictError(`SKU '${validated.sku}' already exists in this workspace`);
      }
      variant.sku = validated.sku;
    }

    if (validated.variantName !== undefined) variant.variantName = validated.variantName;
    if (validated.options !== undefined) variant.options = validated.options as Record<string, unknown>;
    if (validated.price !== undefined) variant.price = validated.price;
    if (validated.compareAtPrice !== undefined) variant.compareAtPrice = validated.compareAtPrice;
    if (validated.costPrice !== undefined) variant.costPrice = validated.costPrice;
    if (validated.barcode !== undefined) variant.barcode = validated.barcode;
    if (validated.isActive !== undefined) variant.isActive = validated.isActive;

    variant.updatedAt = new Date();
    return variant;
  }

  function mockDeleteVariant(userId: string, slug: string, productId: string, variantId: string) {
    const { tenant } = resolveTenant(userId, slug, [TenantRole.OWNER, TenantRole.ADMIN]);

    const product = productsStore.find((p) => p.id === productId && p.tenantId === tenant.id);
    if (!product) throw new ProductNotFoundError();

    const variantIndex = product.variants.findIndex((v) => v.id === variantId);
    if (variantIndex === -1) throw new VariantNotFoundError();

    product.variants.splice(variantIndex, 1);
    return { success: true, deletedVariantId: variantId };
  }

  function mockAddProductImage(userId: string, slug: string, productId: string, rawInput: unknown) {
    const validated = createProductImageSchema.parse(rawInput);
    const { tenant } = resolveTenant(userId, slug, [TenantRole.OWNER, TenantRole.ADMIN]);

    const product = productsStore.find((p) => p.id === productId && p.tenantId === tenant.id);
    if (!product) throw new ProductNotFoundError();

    if (validated.variantId) {
      const variantExists = product.variants.some((v) => v.id === validated.variantId);
      if (!variantExists) {
        throw new VariantNotFoundError("Referenced variant does not belong to this product");
      }
    }

    if (validated.isPrimary) {
      product.images.forEach((img) => {
        img.isPrimary = false;
      });
    }

    const newImage: StoredImage = {
      id: `img_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      tenantId: tenant.id,
      productId,
      variantId: validated.variantId ?? null,
      imageUrl: validated.imageUrl,
      storageKey: validated.storageKey,
      altText: validated.altText ?? null,
      displayOrder: validated.displayOrder,
      isPrimary: validated.isPrimary,
      createdAt: new Date(),
    };

    product.images.push(newImage);
    return newImage;
  }

  function mockRemoveProductImage(userId: string, slug: string, productId: string, imageId: string) {
    const { tenant } = resolveTenant(userId, slug, [TenantRole.OWNER, TenantRole.ADMIN]);

    const product = productsStore.find((p) => p.id === productId && p.tenantId === tenant.id);
    if (!product) throw new ProductNotFoundError();

    const imgIndex = product.images.findIndex((i) => i.id === imageId);
    if (imgIndex === -1) throw new ImageNotFoundError();

    product.images.splice(imgIndex, 1);
    return { success: true, deletedImageId: imageId };
  }

  // =========================================================================
  // 1. Validation Tests (Zod)
  // =========================================================================
  console.log("--- 1. Zod Validation Tests ---");

  try {
    createProductSchema.parse({ name: "", category: "Clothing" });
    assert(false, "Rejects empty product name");
  } catch (err) {
    assert(err instanceof ZodError, "Rejects empty product name");
  }

  try {
    createProductSchema.parse({ name: "Silk Dress", category: "" });
    assert(false, "Rejects empty category");
  } catch (err) {
    assert(err instanceof ZodError, "Rejects empty category");
  }

  try {
    createProductSchema.parse({
      name: "Silk Dress",
      category: "Clothing",
      slug: "INVALID SLUG WITH SPACES!",
    });
    assert(false, "Rejects invalid slug characters");
  } catch (err) {
    assert(err instanceof ZodError, "Rejects invalid slug characters");
  }

  try {
    createProductSchema.parse({
      name: "Silk Dress",
      category: "Clothing",
      price: -50,
    });
    assert(false, "Rejects negative price");
  } catch (err) {
    assert(err instanceof ZodError, "Rejects negative price");
  }

  try {
    createVariantSchema.parse({
      sku: "",
      variantName: "Medium",
      price: 299,
    });
    assert(false, "Rejects empty SKU in variant");
  } catch (err) {
    assert(err instanceof ZodError, "Rejects empty SKU in variant");
  }

  try {
    createProductImageSchema.parse({
      imageUrl: "not-a-valid-url",
      storageKey: "products/test.png",
    });
    assert(false, "Rejects invalid imageUrl");
  } catch (err) {
    assert(err instanceof ZodError, "Rejects invalid imageUrl");
  }

  // =========================================================================
  // 2. Product Creation & Default Variant Tests
  // =========================================================================
  console.log("\n--- 2. Product Creation Tests ---");

  const prod1 = mockCreateProduct(users.alice.id, tenants.tenantA.slug, {
    name: "Embroidered Kurti",
    category: "CLOTHING",
    brand: "Alice Weaves",
    price: 1499.5,
    compareAtPrice: 1999.0,
    costPrice: 600.0,
    sku: "KURTI-EMB-01",
  });

  assert(prod1.name === "Embroidered Kurti", "Product created with correct name");
  assert(prod1.slug === "embroidered-kurti", "Product auto-generated clean slug");
  assert(prod1.tenantId === tenants.tenantA.id, "Product bound strictly to Tenant A");
  assert(prod1.variants.length === 1, "Default variant created automatically for standard product");
  assert(prod1.variants[0].sku === "KURTI-EMB-01", "Default variant has specified SKU");
  assert(prod1.variants[0].price === "1499.5", "Default variant has correct price");

  // Duplicate slug collision test: should auto-disambiguate
  const prod2 = mockCreateProduct(users.alice.id, tenants.tenantA.slug, {
    name: "Embroidered Kurti",
    category: "CLOTHING",
  });
  assert(prod2.slug === "embroidered-kurti-1", "Slug disambiguated when name conflicts in tenant");

  // =========================================================================
  // 3. Product Retrieval Tests
  // =========================================================================
  console.log("\n--- 3. Product Retrieval Tests ---");

  const fetched = mockGetProductById(users.alice.id, tenants.tenantA.slug, prod1.id);
  assert(fetched.id === prod1.id, "Owner can retrieve product by ID");
  assert(fetched.variants.length > 0, "Product retrieval includes variants");

  // Dave (Viewer) can view
  const viewerFetched = mockGetProductById(users.viewerDave.id, tenants.tenantA.slug, prod1.id);
  assert(viewerFetched.id === prod1.id, "Workspace VIEWER can read product");

  try {
    mockGetProductById(users.alice.id, tenants.tenantA.slug, "prod_does_not_exist");
    assert(false, "Throws 404 on missing product");
  } catch (err) {
    assert(err instanceof ProductNotFoundError, "Throws 404 ProductNotFoundError on missing product");
  }

  // =========================================================================
  // 4. Listing, Filtering & Archiving Tests
  // =========================================================================
  console.log("\n--- 4. Product Listing & Filtering Tests ---");

  // Create another product in Tenant A
  mockCreateProduct(users.alice.id, tenants.tenantA.slug, {
    name: "Silver Jhumka Earrings",
    category: "JEWELLERY",
    status: ProductStatus.ACTIVE,
  });

  const allTenantA = mockListProducts(users.alice.id, tenants.tenantA.slug, { page: 1, limit: 10 });
  assert(allTenantA.products.length === 3, "Lists all products belonging to Tenant A");
  assert(allTenantA.pagination.total === 3, "Returns accurate pagination total");

  // Category filter
  const jewelleryOnly = mockListProducts(users.alice.id, tenants.tenantA.slug, {
    category: "JEWELLERY",
  });
  assert(jewelleryOnly.products.length === 1, "Filters correctly by category");
  assert(jewelleryOnly.products[0].name === "Silver Jhumka Earrings", "Category filter matches expected item");

  // Search filter
  const searchResult = mockListProducts(users.alice.id, tenants.tenantA.slug, {
    search: "Kurti",
  });
  assert(searchResult.products.length === 2, "Search filter matches name query");

  // Archive product & excludeArchived filter
  mockArchiveProduct(users.alice.id, tenants.tenantA.slug, prod2.id);
  const activeCatalog = mockListProducts(users.alice.id, tenants.tenantA.slug, {
    excludeArchived: true,
  });
  assert(
    !activeCatalog.products.some((p) => p.id === prod2.id),
    "Archived products are excluded from active customer catalog query"
  );

  // =========================================================================
  // 5. Product Update Tests
  // =========================================================================
  console.log("\n--- 5. Product Update Tests ---");

  const updated = mockUpdateProduct(users.alice.id, tenants.tenantA.slug, prod1.id, {
    name: "Embroidered Silk Kurti Deluxe",
    status: ProductStatus.ACTIVE,
    description: "Handcrafted pure silk kurti with zardozi embroidery.",
  });
  assert(updated.name === "Embroidered Silk Kurti Deluxe", "Updates product name");
  assert(updated.status === ProductStatus.ACTIVE, "Updates product status to ACTIVE");
  assert(Boolean(updated.description?.includes("zardozi")), "Updates product description");

  // =========================================================================
  // 6. Product Variant CRUD Tests
  // =========================================================================
  console.log("\n--- 6. Product Variant CRUD Tests ---");

  const varSmall = mockCreateVariant(users.alice.id, tenants.tenantA.slug, prod1.id, {
    sku: "KURTI-SILK-S",
    variantName: "Size S",
    price: 1599.0,
    options: { size: "S" },
  });
  assert(varSmall.sku === "KURTI-SILK-S", "Variant created with specified SKU");
  assert(varSmall.variantName === "Size S", "Variant created with name");

  // SKU duplicate conflict inside same tenant
  try {
    mockCreateVariant(users.alice.id, tenants.tenantA.slug, prod1.id, {
      sku: "KURTI-SILK-S",
      variantName: "Duplicate SKU Variant",
      price: 1599.0,
    });
    assert(false, "Blocks duplicate SKU in same tenant");
  } catch (err) {
    assert(err instanceof ProductConflictError, "Throws 409 ProductConflictError on duplicate SKU");
  }

  // Update variant
  const updatedVar = mockUpdateVariant(
    users.alice.id,
    tenants.tenantA.slug,
    prod1.id,
    varSmall.id,
    {
      price: 1699.0,
      variantName: "Size S - Updated",
    }
  );
  assert(updatedVar.price === "1699", "Updates variant price");
  assert(updatedVar.variantName === "Size S - Updated", "Updates variant name");

  // Delete variant
  const deleteResult = mockDeleteVariant(
    users.alice.id,
    tenants.tenantA.slug,
    prod1.id,
    varSmall.id
  );
  assert(deleteResult.success === true, "Variant deleted successfully");

  // =========================================================================
  // 7. Product Image Metadata Tests
  // =========================================================================
  console.log("\n--- 7. Product Image Metadata Tests ---");

  const img1 = mockAddProductImage(users.alice.id, tenants.tenantA.slug, prod1.id, {
    imageUrl: "https://storage.instapilot.com/alice/kurti-front.jpg",
    storageKey: "alice/kurti-front.jpg",
    altText: "Kurti Front View",
    isPrimary: true,
  });
  assert(img1.isPrimary === true, "Primary image added");
  assert(img1.altText === "Kurti Front View", "Image metadata alt text saved");

  // Adding another image as primary should toggle the first image's primary flag
  const img2 = mockAddProductImage(users.alice.id, tenants.tenantA.slug, prod1.id, {
    imageUrl: "https://storage.instapilot.com/alice/kurti-back.jpg",
    storageKey: "alice/kurti-back.jpg",
    altText: "Kurti Back View",
    isPrimary: true,
  });
  assert(img2.isPrimary === true, "Second primary image set to true");
  assert(img1.isPrimary === false, "Previous primary image unset automatically");

  // Delete image
  const delImg = mockRemoveProductImage(users.alice.id, tenants.tenantA.slug, prod1.id, img1.id);
  assert(delImg.success === true, "Product image removed successfully");

  // =========================================================================
  // 8. Multi-Tenant Security & Cross-Tenant Isolation Tests
  // =========================================================================
  console.log("\n--- 8. Multi-Tenant Security & Isolation Tests ---");

  // Bob creates a product in Tenant B
  const bobProd = mockCreateProduct(users.bob.id, tenants.tenantB.slug, {
    name: "Spicy Banana Chips",
    category: "FOOD",
    price: 99.0,
    sku: "CHIPS-BAN-01",
  });
  assert(bobProd.tenantId === tenants.tenantB.id, "Bob's product bound to Tenant B");

  // SKU cross-tenant reuse test: Tenant B can use the same SKU as Tenant A without collision!
  const bobVariantWithSameSku = mockCreateVariant(
    users.bob.id,
    tenants.tenantB.slug,
    bobProd.id,
    {
      sku: "KURTI-EMB-01", // Same SKU as Tenant A's product
      variantName: "Snack Pack",
      price: 120.0,
    }
  );
  assert(
    bobVariantWithSameSku.sku === "KURTI-EMB-01",
    "Same SKU can be reused across different tenants without conflict"
  );

  // Cross-tenant attack 1: Bob tries to get Alice's product
  try {
    mockGetProductById(users.bob.id, tenants.tenantA.slug, prod1.id);
    assert(false, "Blocks cross-tenant read from non-member");
  } catch (err) {
    assert(err instanceof TenantAccessDeniedError, "Blocks Bob from reading Alice's product (403 Forbidden)");
  }

  // Cross-tenant attack 2: Mallory tries to update Alice's product
  try {
    mockUpdateProduct(users.mallory.id, tenants.tenantA.slug, prod1.id, {
      name: "Hacked Product",
    });
    assert(false, "Blocks unassociated user from modifying Tenant A product");
  } catch (err) {
    assert(err instanceof TenantAccessDeniedError, "Blocks Mallory from modifying Alice's product (403 Forbidden)");
  }

  // Cross-tenant attack 3: Bob tries to add a variant to Alice's product under Bob's tenant slug
  try {
    mockCreateVariant(users.bob.id, tenants.tenantB.slug, prod1.id, {
      sku: "HACK-SKU",
      variantName: "Injected Variant",
      price: 10,
    });
    assert(false, "Blocks adding variant to foreign product ID");
  } catch (err) {
    assert(err instanceof ProductNotFoundError, "Rejects foreign product ID under Tenant B with 404");
  }

  // Cross-tenant attack 4: Dave (Viewer) tries to delete a product variant
  try {
    mockDeleteVariant(users.viewerDave.id, tenants.tenantA.slug, prod1.id, prod1.variants[0].id);
    assert(false, "Blocks VIEWER role from deleting variant");
  } catch (err) {
    assert(err instanceof TenantAccessDeniedError, "Blocks VIEWER from deleting variant (403 Forbidden)");
  }

  // Cross-tenant attack 5: Unauthenticated call
  try {
    mockListProducts("", tenants.tenantA.slug, {});
    assert(false, "Blocks unauthenticated request");
  } catch (err) {
    assert(err instanceof TenantAccessDeniedError, "Blocks unauthenticated request (401 Unauthorized)");
  }

  console.log("\n=================================================");
  console.log(`Results: ${passed}/${total} product backend tests passed (${Math.round((passed / total) * 100)}%)`);
  console.log("=================================================\n");

  if (passed !== total) {
    process.exit(1);
  }
}

runProductBackendTests().catch((err) => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
