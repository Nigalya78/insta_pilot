import { prisma } from "@/lib/prisma";
import { assertTenantAccess } from "@/lib/tenant/context";
import { ProductStatus, TenantRole, Prisma } from "@prisma/client";
import { InventoryTrackingMode, InventoryMovementType } from "@/lib/inventory/types";
import {
  getStorageProvider,
  generateProductImageKey,
  getExtensionFromMime,
  isAllowedMimeType,
  ALLOWED_IMAGE_MIME_TYPES,
  MAX_IMAGE_SIZE_BYTES,
  type AllowedImageMimeType,
} from "@/lib/storage";
import {
  createProductSchema,
  updateProductSchema,
  createVariantSchema,
  updateVariantSchema,
  createProductImageSchema,
  listProductsQuerySchema,
  type CreateProductInput,
  type UpdateProductInput,
  type CreateVariantInput,
  type UpdateVariantInput,
  type CreateProductImageInput,
  type ListProductsQuery,
} from "./validation";

export class ProductNotFoundError extends Error {
  constructor(message: string = "Product not found in this workspace", public statusCode: number = 404) {
    super(message);
    this.name = "ProductNotFoundError";
  }
}

const DEFAULT_INVENTORY_INPUT = {
  trackingMode: InventoryTrackingMode.TRACK_QUANTITY,
  physicalQuantity: 0,
  lowStockThreshold: 5,
  allowBackorders: false,
  productionDurationDays: 3,
  preparationBufferDays: 0,
  weekendsCountAsWorkingDays: false,
  requiresManualApproval: false,
  isAcceptingOrders: true,
  productionNotes: null as string | null,
};

export class VariantNotFoundError extends Error {
  constructor(message: string = "Product variant not found in this product", public statusCode: number = 404) {
    super(message);
    this.name = "VariantNotFoundError";
  }
}

export class ImageNotFoundError extends Error {
  constructor(message: string = "Product image not found in this product", public statusCode: number = 404) {
    super(message);
    this.name = "ImageNotFoundError";
  }
}

export class ProductConflictError extends Error {
  constructor(message: string, public statusCode: number = 409) {
    super(message);
    this.name = "ProductConflictError";
  }
}

export class ProductValidationError extends Error {
  constructor(message: string, public statusCode: number = 400) {
    super(message);
    this.name = "ProductValidationError";
  }
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, "")
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Ensures unique slug for a tenant by appending suffix if necessary
 */
export async function generateUniqueSlug(tenantId: string, baseName: string, desiredSlug?: string): Promise<string> {
  let baseSlug = desiredSlug ? slugify(desiredSlug) : slugify(baseName);
  if (!baseSlug) {
    baseSlug = "product";
  }

  let slug = baseSlug;
  let counter = 1;

  while (true) {
    const existing = await prisma.product.findUnique({
      where: {
        tenantId_slug: {
          tenantId,
          slug,
        },
      },
    });

    if (!existing) {
      return slug;
    }

    slug = `${baseSlug}-${counter}`;
    counter++;
  }
}

/**
 * 1. Create Product
 * Supports creating initial default variant if price is supplied.
 * Strict multi-tenant isolation with membership resolution.
 */
export async function createProduct(
  userId: string,
  tenantSlug: string,
  input: CreateProductInput
) {
  const validated = createProductSchema.parse(input);
  const context = await assertTenantAccess(userId, tenantSlug, [
    TenantRole.OWNER,
    TenantRole.ADMIN,
  ]);

  const slug = await generateUniqueSlug(context.tenantId, validated.name, validated.slug);

  const product = await prisma.$transaction(async (tx) => {
    const newProduct = await tx.product.create({
      data: {
        tenantId: context.tenantId,
        name: validated.name,
        slug,
        description: validated.description ?? null,
        category: validated.category,
        brand: validated.brand ?? null,
        productType: validated.productType,
        status: validated.status,
        attributes: validated.attributes ? (validated.attributes as Prisma.InputJsonValue) : {},
      },
    });

    // Check if multiple variants were provided in the payload
    if (validated.variants && validated.variants.length > 0) {
      const seenSkus = new Set<string>();
      for (const v of validated.variants) {
        if (seenSkus.has(v.sku)) {
          throw new ProductConflictError(`Duplicate SKU '${v.sku}' in variant list`);
        }
        seenSkus.add(v.sku);

        const existingSku = await tx.productVariant.findUnique({
          where: {
            tenantId_sku: {
              tenantId: context.tenantId,
              sku: v.sku,
            },
          },
        });

        if (existingSku) {
          throw new ProductConflictError(`SKU '${v.sku}' already exists in this workspace`);
        }

        const createdVariant = await tx.productVariant.create({
          data: {
            tenantId: context.tenantId,
            productId: newProduct.id,
            sku: v.sku,
            variantName: v.variantName,
            options: v.options ? (v.options as Prisma.InputJsonValue) : {},
            price: new Prisma.Decimal(v.price),
            compareAtPrice: v.compareAtPrice ? new Prisma.Decimal(v.compareAtPrice) : null,
            costPrice: v.costPrice ? new Prisma.Decimal(v.costPrice) : null,
            barcode: v.barcode ?? null,
            isActive: v.isActive,
          },
        });

        // Initialize variant-level independent inventory
        const invConfig = { ...DEFAULT_INVENTORY_INPUT, ...(v.inventory || {}) };

        const createdInv = await tx.inventory.create({
          data: {
            tenantId: context.tenantId,
            productId: newProduct.id,
            variantId: createdVariant.id,
            trackingMode: invConfig.trackingMode,
            physicalQuantity: invConfig.physicalQuantity,
            reservedQuantity: 0,
            lowStockThreshold: invConfig.lowStockThreshold ?? 5,
            allowBackorders: invConfig.allowBackorders,
            productionDurationDays: invConfig.productionDurationDays ?? 3,
            preparationBufferDays: invConfig.preparationBufferDays ?? 0,
            weekendsCountAsWorkingDays: invConfig.weekendsCountAsWorkingDays ?? false,
            requiresManualApproval: invConfig.requiresManualApproval ?? false,
            isAcceptingOrders: invConfig.isAcceptingOrders ?? true,
            productionNotes: invConfig.productionNotes ?? null,
          },
        });

        if (invConfig.physicalQuantity > 0) {
          await tx.inventoryMovement.create({
            data: {
              tenantId: context.tenantId,
              inventoryId: createdInv.id,
              movementType: InventoryMovementType.OPENING_STOCK,
              quantity: invConfig.physicalQuantity,
              previousQuantity: 0,
              newQuantity: invConfig.physicalQuantity,
              referenceType: "PRODUCT_CREATION",
              referenceId: newProduct.id,
              note: `Initial opening stock for variant ${v.variantName}`,
              performedBy: userId,
            },
          });
        }
      }
    } else if (validated.price !== undefined && validated.price !== null) {
      // If a single price was supplied, create the initial default variant
      const variantSku =
        validated.sku ||
        `${slug.slice(0, 30).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`;

      // Check SKU uniqueness in tenant
      const existingSku = await tx.productVariant.findUnique({
        where: {
          tenantId_sku: {
            tenantId: context.tenantId,
            sku: variantSku,
          },
        },
      });

      if (existingSku) {
        throw new ProductConflictError(`SKU '${variantSku}' already exists in this workspace`);
      }

      const createdDefaultVariant = await tx.productVariant.create({
        data: {
          tenantId: context.tenantId,
          productId: newProduct.id,
          sku: variantSku,
          variantName: validated.variantName || "Default",
          price: new Prisma.Decimal(validated.price),
          compareAtPrice: validated.compareAtPrice
            ? new Prisma.Decimal(validated.compareAtPrice)
            : null,
          costPrice: validated.costPrice
            ? new Prisma.Decimal(validated.costPrice)
            : null,
          barcode: validated.barcode ?? null,
          isActive: true,
        },
      });

      const invConfig = { ...DEFAULT_INVENTORY_INPUT, ...(validated.inventory || {}) };

      const createdInv = await tx.inventory.create({
        data: {
          tenantId: context.tenantId,
          productId: newProduct.id,
          variantId: createdDefaultVariant.id,
          trackingMode: invConfig.trackingMode,
          physicalQuantity: invConfig.physicalQuantity,
          reservedQuantity: 0,
          lowStockThreshold: invConfig.lowStockThreshold ?? 5,
          allowBackorders: invConfig.allowBackorders,
          productionDurationDays: invConfig.productionDurationDays ?? 3,
          preparationBufferDays: invConfig.preparationBufferDays ?? 0,
          weekendsCountAsWorkingDays: invConfig.weekendsCountAsWorkingDays ?? false,
          requiresManualApproval: invConfig.requiresManualApproval ?? false,
          isAcceptingOrders: invConfig.isAcceptingOrders ?? true,
          productionNotes: invConfig.productionNotes ?? null,
        },
      });

      if (invConfig.physicalQuantity > 0) {
        await tx.inventoryMovement.create({
          data: {
            tenantId: context.tenantId,
            inventoryId: createdInv.id,
            movementType: InventoryMovementType.OPENING_STOCK,
            quantity: invConfig.physicalQuantity,
            previousQuantity: 0,
            newQuantity: invConfig.physicalQuantity,
            referenceType: "PRODUCT_CREATION",
            referenceId: newProduct.id,
            note: "Initial opening stock for default variant",
            performedBy: userId,
          },
        });
      }
    } else if (validated.inventory) {
      // Product-level inventory for products without variants
      const createdInv = await tx.inventory.create({
        data: {
          tenantId: context.tenantId,
          productId: newProduct.id,
          variantId: null,
          trackingMode: validated.inventory.trackingMode,
          physicalQuantity: validated.inventory.physicalQuantity,
          reservedQuantity: 0,
          lowStockThreshold: validated.inventory.lowStockThreshold ?? 5,
          allowBackorders: validated.inventory.allowBackorders,
          productionDurationDays: validated.inventory.productionDurationDays ?? 3,
          preparationBufferDays: validated.inventory.preparationBufferDays ?? 0,
          weekendsCountAsWorkingDays: validated.inventory.weekendsCountAsWorkingDays ?? false,
          requiresManualApproval: validated.inventory.requiresManualApproval ?? false,
          isAcceptingOrders: validated.inventory.isAcceptingOrders ?? true,
          productionNotes: validated.inventory.productionNotes ?? null,
        },
      });

      if (validated.inventory.physicalQuantity > 0) {
        await tx.inventoryMovement.create({
          data: {
            tenantId: context.tenantId,
            inventoryId: createdInv.id,
            movementType: InventoryMovementType.OPENING_STOCK,
            quantity: validated.inventory.physicalQuantity,
            previousQuantity: 0,
            newQuantity: validated.inventory.physicalQuantity,
            referenceType: "PRODUCT_CREATION",
            referenceId: newProduct.id,
            note: "Initial opening stock for product-level inventory",
            performedBy: userId,
          },
        });
      }
    }

    return tx.product.findUniqueOrThrow({
      where: { id: newProduct.id },
      include: {
        variants: {
          include: {
            inventory: true,
          },
          orderBy: { createdAt: "asc" },
        },
        inventory: true,
        images: {
          orderBy: { displayOrder: "asc" },
        },
      },
    });
  });

  return product;
}

/**
 * 2. Retrieve Product by ID
 * Ensures product belongs to the authorized tenant.
 */
export async function getProductById(
  userId: string,
  tenantSlug: string,
  productId: string
) {
  const context = await assertTenantAccess(userId, tenantSlug);

  const product = await prisma.product.findFirst({
    where: {
      id: productId,
      tenantId: context.tenantId,
    },
    include: {
      variants: {
        include: {
          inventory: true,
        },
        orderBy: { createdAt: "asc" },
      },
      inventory: true,
      images: {
        orderBy: { displayOrder: "asc" },
      },
    },
  });

  if (!product) {
    throw new ProductNotFoundError();
  }

  return product;
}

/**
 * 3. List Products for Active Business Workspace
 * Supports search, category filter, status filter, and archived exclusion.
 */
export async function listProducts(
  userId: string,
  tenantSlug: string,
  query: ListProductsQuery
) {
  const validatedQuery = listProductsQuerySchema.parse(query);
  const context = await assertTenantAccess(userId, tenantSlug);

  const { status, category, search, page, limit, excludeArchived } = validatedQuery;
  const skip = (page - 1) * limit;

  const whereClause: Prisma.ProductWhereInput = {
    tenantId: context.tenantId,
  };

  if (status) {
    whereClause.status = status;
  } else if (excludeArchived) {
    whereClause.status = { not: ProductStatus.ARCHIVED };
  }

  if (category) {
    whereClause.category = { equals: category, mode: "insensitive" };
  }

  if (search) {
    whereClause.OR = [
      { name: { contains: search, mode: "insensitive" } },
      { description: { contains: search, mode: "insensitive" } },
      { brand: { contains: search, mode: "insensitive" } },
      { slug: { contains: search, mode: "insensitive" } },
    ];
  }

  const [total, products] = await Promise.all([
    prisma.product.count({ where: whereClause }),
    prisma.product.findMany({
      where: whereClause,
      skip,
      take: limit,
      orderBy: { createdAt: "desc" },
      include: {
        variants: {
          include: {
            inventory: true,
          },
          orderBy: { createdAt: "asc" },
        },
        inventory: true,
        images: {
          orderBy: { displayOrder: "asc" },
        },
      },
    }),
  ]);

  return {
    products,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
}

/**
 * 4. Update Product
 * Multi-tenant safe update. Verifies workspace ownership.
 */
export async function updateProduct(
  userId: string,
  tenantSlug: string,
  productId: string,
  input: UpdateProductInput
) {
  const validated = updateProductSchema.parse(input);
  const context = await assertTenantAccess(userId, tenantSlug, [
    TenantRole.OWNER,
    TenantRole.ADMIN,
  ]);

  // Check existence in this tenant
  const existingProduct = await prisma.product.findFirst({
    where: {
      id: productId,
      tenantId: context.tenantId,
    },
  });

  if (!existingProduct) {
    throw new ProductNotFoundError();
  }

  // Handle slug change uniqueness
  let newSlug: string | undefined = undefined;
  if (validated.slug && validated.slug !== existingProduct.slug) {
    const slugExists = await prisma.product.findUnique({
      where: {
        tenantId_slug: {
          tenantId: context.tenantId,
          slug: validated.slug,
        },
      },
    });

    if (slugExists) {
      throw new ProductConflictError(`Product with slug '${validated.slug}' already exists in this workspace`);
    }
    newSlug = validated.slug;
  }

  const updatedProduct = await prisma.$transaction(async (tx) => {
    await tx.product.update({
      where: { id: productId },
      data: {
        name: validated.name,
        slug: newSlug,
        description: validated.description !== undefined ? validated.description : undefined,
        category: validated.category,
        brand: validated.brand !== undefined ? validated.brand : undefined,
        productType: validated.productType,
        status: validated.status,
        attributes: validated.attributes ? (validated.attributes as Prisma.InputJsonValue) : undefined,
      },
    });

    if (validated.variants !== undefined) {
      const incoming = validated.variants;
      const seenSkus = new Set<string>();
      for (const v of incoming) {
        if (seenSkus.has(v.sku)) {
          throw new ProductConflictError(`Duplicate SKU '${v.sku}' in variant list`);
        }
        seenSkus.add(v.sku);
      }

      // Existing variants in database
      const existingVariants = await tx.productVariant.findMany({
        where: { productId, tenantId: context.tenantId },
      });

      const incomingIds = incoming.map((v) => v.id).filter(Boolean) as string[];

      // Delete variants not present in incoming list
      const toDeleteIds = existingVariants
        .filter((v) => !incomingIds.includes(v.id))
        .map((v) => v.id);

      if (toDeleteIds.length > 0) {
        await tx.productVariant.deleteMany({
          where: { id: { in: toDeleteIds } },
        });
      }

      // Upsert / Update remaining or new variants
      for (const v of incoming) {
        if (v.id && existingVariants.some((ev) => ev.id === v.id)) {
          const currentVar = existingVariants.find((ev) => ev.id === v.id)!;
          if (v.sku !== currentVar.sku) {
            const conflict = await tx.productVariant.findUnique({
              where: {
                tenantId_sku: {
                  tenantId: context.tenantId,
                  sku: v.sku,
                },
              },
            });
            if (conflict && conflict.id !== v.id) {
              throw new ProductConflictError(`SKU '${v.sku}' already exists in this workspace`);
            }
          }

          await tx.productVariant.update({
            where: { id: v.id },
            data: {
              sku: v.sku,
              variantName: v.variantName,
              options: v.options ? (v.options as Prisma.InputJsonValue) : {},
              price: new Prisma.Decimal(v.price),
              compareAtPrice: v.compareAtPrice ? new Prisma.Decimal(v.compareAtPrice) : null,
              costPrice: v.costPrice ? new Prisma.Decimal(v.costPrice) : null,
              barcode: v.barcode ?? null,
              isActive: v.isActive,
            },
          });

          // Handle variant inventory update if provided
          if (v.inventory) {
            const existingInv = await tx.inventory.findUnique({
              where: { variantId: v.id },
            });
            if (existingInv) {
              const prevQty = existingInv.physicalQuantity;
              const newQty = v.inventory.physicalQuantity;
              await tx.inventory.update({
                where: { id: existingInv.id },
                data: {
                  trackingMode: v.inventory.trackingMode,
                  physicalQuantity: newQty,
                  lowStockThreshold: v.inventory.lowStockThreshold ?? 5,
                  allowBackorders: v.inventory.allowBackorders,
                  productionDurationDays: v.inventory.productionDurationDays !== undefined ? v.inventory.productionDurationDays : existingInv.productionDurationDays,
                  preparationBufferDays: v.inventory.preparationBufferDays !== undefined ? v.inventory.preparationBufferDays : existingInv.preparationBufferDays,
                  weekendsCountAsWorkingDays: v.inventory.weekendsCountAsWorkingDays !== undefined ? v.inventory.weekendsCountAsWorkingDays : existingInv.weekendsCountAsWorkingDays,
                  requiresManualApproval: v.inventory.requiresManualApproval !== undefined ? v.inventory.requiresManualApproval : existingInv.requiresManualApproval,
                  isAcceptingOrders: v.inventory.isAcceptingOrders !== undefined ? v.inventory.isAcceptingOrders : existingInv.isAcceptingOrders,
                  productionNotes: v.inventory.productionNotes !== undefined ? v.inventory.productionNotes : existingInv.productionNotes,
                },
              });
              if (prevQty !== newQty) {
                await tx.inventoryMovement.create({
                  data: {
                    tenantId: context.tenantId,
                    inventoryId: existingInv.id,
                    movementType: InventoryMovementType.MANUAL_ADJUSTMENT,
                    quantity: newQty - prevQty,
                    previousQuantity: prevQty,
                    newQuantity: newQty,
                    referenceType: "PRODUCT_UPDATE",
                    referenceId: productId,
                    note: "Updated variant stock via product editor",
                    performedBy: userId,
                  },
                });
              }
            } else {
              const newInv = await tx.inventory.create({
                data: {
                  tenantId: context.tenantId,
                  productId,
                  variantId: v.id,
                  trackingMode: v.inventory.trackingMode,
                  physicalQuantity: v.inventory.physicalQuantity,
                  reservedQuantity: 0,
                  lowStockThreshold: v.inventory.lowStockThreshold ?? 5,
                  allowBackorders: v.inventory.allowBackorders,
                  productionDurationDays: v.inventory.productionDurationDays ?? 3,
                  preparationBufferDays: v.inventory.preparationBufferDays ?? 0,
                  weekendsCountAsWorkingDays: v.inventory.weekendsCountAsWorkingDays ?? false,
                  requiresManualApproval: v.inventory.requiresManualApproval ?? false,
                  isAcceptingOrders: v.inventory.isAcceptingOrders ?? true,
                  productionNotes: v.inventory.productionNotes ?? null,
                },
              });
              if (v.inventory.physicalQuantity > 0) {
                await tx.inventoryMovement.create({
                  data: {
                    tenantId: context.tenantId,
                    inventoryId: newInv.id,
                    movementType: InventoryMovementType.OPENING_STOCK,
                    quantity: v.inventory.physicalQuantity,
                    previousQuantity: 0,
                    newQuantity: v.inventory.physicalQuantity,
                    referenceType: "PRODUCT_UPDATE",
                    referenceId: productId,
                    note: "Initial opening stock for variant",
                    performedBy: userId,
                  },
                });
              }
            }
          }
        } else {
          const conflict = await tx.productVariant.findUnique({
            where: {
              tenantId_sku: {
                tenantId: context.tenantId,
                sku: v.sku,
              },
            },
          });
          if (conflict) {
            throw new ProductConflictError(`SKU '${v.sku}' already exists in this workspace`);
          }

          const createdVariant = await tx.productVariant.create({
            data: {
              tenantId: context.tenantId,
              productId,
              sku: v.sku,
              variantName: v.variantName,
              options: v.options ? (v.options as Prisma.InputJsonValue) : {},
              price: new Prisma.Decimal(v.price),
              compareAtPrice: v.compareAtPrice ? new Prisma.Decimal(v.compareAtPrice) : null,
              costPrice: v.costPrice ? new Prisma.Decimal(v.costPrice) : null,
              barcode: v.barcode ?? null,
              isActive: v.isActive,
            },
          });

          const invConfig = { ...DEFAULT_INVENTORY_INPUT, ...(v.inventory || {}) };

          const createdInv = await tx.inventory.create({
            data: {
              tenantId: context.tenantId,
              productId,
              variantId: createdVariant.id,
              trackingMode: invConfig.trackingMode,
              physicalQuantity: invConfig.physicalQuantity,
              reservedQuantity: 0,
              lowStockThreshold: invConfig.lowStockThreshold ?? 5,
              allowBackorders: invConfig.allowBackorders,
              productionDurationDays: invConfig.productionDurationDays ?? 3,
              preparationBufferDays: invConfig.preparationBufferDays ?? 0,
              weekendsCountAsWorkingDays: invConfig.weekendsCountAsWorkingDays ?? false,
              requiresManualApproval: invConfig.requiresManualApproval ?? false,
              isAcceptingOrders: invConfig.isAcceptingOrders ?? true,
              productionNotes: invConfig.productionNotes ?? null,
            },
          });

          if (invConfig.physicalQuantity > 0) {
            await tx.inventoryMovement.create({
              data: {
                tenantId: context.tenantId,
                inventoryId: createdInv.id,
                movementType: InventoryMovementType.OPENING_STOCK,
                quantity: invConfig.physicalQuantity,
                previousQuantity: 0,
                newQuantity: invConfig.physicalQuantity,
                referenceType: "PRODUCT_UPDATE",
                referenceId: productId,
                note: "Initial opening stock for added variant",
                performedBy: userId,
              },
            });
          }
        }
      }
    }

    if (validated.inventory) {
      const existingProductInv = await tx.inventory.findFirst({
        where: {
          productId,
          tenantId: context.tenantId,
          variantId: null,
        },
      });

      if (existingProductInv) {
        const prevQty = existingProductInv.physicalQuantity;
        const newQty = validated.inventory.physicalQuantity;
        await tx.inventory.update({
          where: { id: existingProductInv.id },
          data: {
            trackingMode: validated.inventory.trackingMode,
            physicalQuantity: newQty,
            lowStockThreshold: validated.inventory.lowStockThreshold ?? 5,
            allowBackorders: validated.inventory.allowBackorders,
          },
        });
        if (prevQty !== newQty) {
          await tx.inventoryMovement.create({
            data: {
              tenantId: context.tenantId,
              inventoryId: existingProductInv.id,
              movementType: InventoryMovementType.MANUAL_ADJUSTMENT,
              quantity: newQty - prevQty,
              previousQuantity: prevQty,
              newQuantity: newQty,
              referenceType: "PRODUCT_UPDATE",
              referenceId: productId,
              note: "Updated product stock via product editor",
              performedBy: userId,
            },
          });
        }
      } else {
        const firstVar = await tx.productVariant.findFirst({
          where: { productId, tenantId: context.tenantId },
        });
        if (firstVar) {
          const varInv = await tx.inventory.findUnique({
            where: { variantId: firstVar.id },
          });
          if (varInv) {
            const prevQty = varInv.physicalQuantity;
            const newQty = validated.inventory.physicalQuantity;
            await tx.inventory.update({
              where: { id: varInv.id },
              data: {
                trackingMode: validated.inventory.trackingMode,
                physicalQuantity: newQty,
                lowStockThreshold: validated.inventory.lowStockThreshold ?? 5,
                allowBackorders: validated.inventory.allowBackorders,
              },
            });
            if (prevQty !== newQty) {
              await tx.inventoryMovement.create({
                data: {
                  tenantId: context.tenantId,
                  inventoryId: varInv.id,
                  movementType: InventoryMovementType.MANUAL_ADJUSTMENT,
                  quantity: newQty - prevQty,
                  previousQuantity: prevQty,
                  newQuantity: newQty,
                  referenceType: "PRODUCT_UPDATE",
                  referenceId: productId,
                  note: "Updated variant stock via product editor",
                  performedBy: userId,
                },
              });
            }
          }
        }
      }
    }

    return tx.product.findUniqueOrThrow({
      where: { id: productId },
      include: {
        variants: {
          include: {
            inventory: true,
          },
          orderBy: { createdAt: "asc" },
        },
        inventory: true,
        images: {
          orderBy: { displayOrder: "asc" },
        },
      },
    });
  });

  return updatedProduct;
}

/**
 * 5. Archive Product
 * Sets product status to ARCHIVED.
 */
export async function archiveProduct(
  userId: string,
  tenantSlug: string,
  productId: string
) {
  const context = await assertTenantAccess(userId, tenantSlug, [
    TenantRole.OWNER,
    TenantRole.ADMIN,
  ]);

  const existingProduct = await prisma.product.findFirst({
    where: {
      id: productId,
      tenantId: context.tenantId,
    },
  });

  if (!existingProduct) {
    throw new ProductNotFoundError();
  }

  const archived = await prisma.product.update({
    where: { id: productId },
    data: { status: ProductStatus.ARCHIVED },
    include: {
      variants: true,
      images: true,
    },
  });

  return archived;
}

/**
 * 6. Create Product Variant
 * Enforces unique SKU per tenant and verifies product ownership.
 */
export async function createProductVariant(
  userId: string,
  tenantSlug: string,
  productId: string,
  input: CreateVariantInput
) {
  const validated = createVariantSchema.parse(input);
  const context = await assertTenantAccess(userId, tenantSlug, [
    TenantRole.OWNER,
    TenantRole.ADMIN,
  ]);

  // Verify product belongs to tenant
  const product = await prisma.product.findFirst({
    where: {
      id: productId,
      tenantId: context.tenantId,
    },
  });

  if (!product) {
    throw new ProductNotFoundError();
  }

  // Verify SKU uniqueness within this tenant
  const existingSku = await prisma.productVariant.findUnique({
    where: {
      tenantId_sku: {
        tenantId: context.tenantId,
        sku: validated.sku,
      },
    },
  });

  if (existingSku) {
    throw new ProductConflictError(`SKU '${validated.sku}' already exists in this workspace`);
  }

  const variant = await prisma.$transaction(async (tx) => {
    const created = await tx.productVariant.create({
      data: {
        tenantId: context.tenantId,
        productId: product.id,
        sku: validated.sku,
        variantName: validated.variantName,
        options: validated.options ? (validated.options as Prisma.InputJsonValue) : {},
        price: new Prisma.Decimal(validated.price),
        compareAtPrice: validated.compareAtPrice ? new Prisma.Decimal(validated.compareAtPrice) : null,
        costPrice: validated.costPrice ? new Prisma.Decimal(validated.costPrice) : null,
        barcode: validated.barcode ?? null,
        isActive: validated.isActive,
      },
    });

    const invConfig = { ...DEFAULT_INVENTORY_INPUT, ...(validated.inventory || {}) };

    const createdInv = await tx.inventory.create({
      data: {
        tenantId: context.tenantId,
        productId: product.id,
        variantId: created.id,
        trackingMode: invConfig.trackingMode,
        physicalQuantity: invConfig.physicalQuantity,
        reservedQuantity: 0,
        lowStockThreshold: invConfig.lowStockThreshold ?? 5,
        allowBackorders: invConfig.allowBackorders,
        productionDurationDays: invConfig.productionDurationDays ?? 3,
        preparationBufferDays: invConfig.preparationBufferDays ?? 0,
        weekendsCountAsWorkingDays: invConfig.weekendsCountAsWorkingDays ?? false,
        requiresManualApproval: invConfig.requiresManualApproval ?? false,
        isAcceptingOrders: invConfig.isAcceptingOrders ?? true,
        productionNotes: invConfig.productionNotes ?? null,
      },
    });

    if (invConfig.physicalQuantity > 0) {
      await tx.inventoryMovement.create({
        data: {
          tenantId: context.tenantId,
          inventoryId: createdInv.id,
          movementType: InventoryMovementType.OPENING_STOCK,
          quantity: invConfig.physicalQuantity,
          previousQuantity: 0,
          newQuantity: invConfig.physicalQuantity,
          referenceType: "VARIANT_CREATION",
          referenceId: created.id,
          note: `Initial opening stock for variant ${validated.variantName}`,
          performedBy: userId,
        },
      });
    }

    return tx.productVariant.findUniqueOrThrow({
      where: { id: created.id },
      include: { inventory: true },
    });
  });

  return variant;
}

/**
 * 7. Update Product Variant
 * Validates variant ownership within product and tenant.
 */
export async function updateProductVariant(
  userId: string,
  tenantSlug: string,
  productId: string,
  variantId: string,
  input: UpdateVariantInput
) {
  const validated = updateVariantSchema.parse(input);
  const context = await assertTenantAccess(userId, tenantSlug, [
    TenantRole.OWNER,
    TenantRole.ADMIN,
  ]);

  // Verify variant belongs to this product and tenant
  const existingVariant = await prisma.productVariant.findFirst({
    where: {
      id: variantId,
      productId,
      tenantId: context.tenantId,
    },
    include: {
      inventory: true,
    },
  });

  if (!existingVariant) {
    throw new VariantNotFoundError();
  }

  // If changing SKU, check uniqueness
  if (validated.sku && validated.sku !== existingVariant.sku) {
    const skuExists = await prisma.productVariant.findUnique({
      where: {
        tenantId_sku: {
          tenantId: context.tenantId,
          sku: validated.sku,
        },
      },
    });

    if (skuExists) {
      throw new ProductConflictError(`SKU '${validated.sku}' already exists in this workspace`);
    }
  }

  const updatedVariant = await prisma.$transaction(async (tx) => {
    const updated = await tx.productVariant.update({
      where: { id: variantId },
      data: {
        sku: validated.sku,
        variantName: validated.variantName,
        options: validated.options ? (validated.options as Prisma.InputJsonValue) : undefined,
        price: validated.price !== undefined ? new Prisma.Decimal(validated.price) : undefined,
        compareAtPrice:
          validated.compareAtPrice !== undefined
            ? validated.compareAtPrice
              ? new Prisma.Decimal(validated.compareAtPrice)
              : null
            : undefined,
        costPrice:
          validated.costPrice !== undefined
            ? validated.costPrice
              ? new Prisma.Decimal(validated.costPrice)
              : null
            : undefined,
        barcode: validated.barcode !== undefined ? validated.barcode : undefined,
        isActive: validated.isActive !== undefined ? validated.isActive : undefined,
      },
      include: {
        inventory: true,
      },
    });

    // If inventory settings were updated
    if (validated.inventory) {
      const invInput = validated.inventory;
      const existingInv = existingVariant.inventory;

      if (existingInv) {
        if (
          invInput.physicalQuantity !== undefined &&
          invInput.physicalQuantity !== existingInv.physicalQuantity
        ) {
          const delta = invInput.physicalQuantity - existingInv.physicalQuantity;
          await tx.inventoryMovement.create({
            data: {
              tenantId: context.tenantId,
              inventoryId: existingInv.id,
              movementType: InventoryMovementType.MANUAL_ADJUSTMENT,
              quantity: delta,
              previousQuantity: existingInv.physicalQuantity,
              newQuantity: invInput.physicalQuantity,
              referenceType: "VARIANT_UPDATE",
              referenceId: variantId,
              note: `Stock adjusted during variant update (${delta > 0 ? `+${delta}` : delta})`,
              performedBy: userId,
            },
          });
        }

        await tx.inventory.update({
          where: { id: existingInv.id },
          data: {
            trackingMode: invInput.trackingMode ?? existingInv.trackingMode,
            lowStockThreshold:
              invInput.lowStockThreshold !== undefined
                ? invInput.lowStockThreshold
                : existingInv.lowStockThreshold,
            allowBackorders:
              invInput.allowBackorders !== undefined
                ? invInput.allowBackorders
                : existingInv.allowBackorders,
            physicalQuantity:
              invInput.physicalQuantity !== undefined
                ? invInput.physicalQuantity
                : existingInv.physicalQuantity,
          },
        });
      } else {
        const createdInv = await tx.inventory.create({
          data: {
            tenantId: context.tenantId,
            productId,
            variantId,
            trackingMode: invInput.trackingMode,
            physicalQuantity: invInput.physicalQuantity,
            reservedQuantity: 0,
            lowStockThreshold: invInput.lowStockThreshold ?? 5,
            allowBackorders: invInput.allowBackorders,
            productionDurationDays: invInput.productionDurationDays ?? 3,
            preparationBufferDays: invInput.preparationBufferDays ?? 0,
            weekendsCountAsWorkingDays: invInput.weekendsCountAsWorkingDays ?? false,
            requiresManualApproval: invInput.requiresManualApproval ?? false,
            isAcceptingOrders: invInput.isAcceptingOrders ?? true,
            productionNotes: invInput.productionNotes ?? null,
          },
        });

        if (invInput.physicalQuantity > 0) {
          await tx.inventoryMovement.create({
            data: {
              tenantId: context.tenantId,
              inventoryId: createdInv.id,
              movementType: InventoryMovementType.OPENING_STOCK,
              quantity: invInput.physicalQuantity,
              previousQuantity: 0,
              newQuantity: invInput.physicalQuantity,
              referenceType: "VARIANT_UPDATE",
              referenceId: variantId,
              note: `Initial opening stock for variant ${updated.variantName}`,
              performedBy: userId,
            },
          });
        }
      }
    }

    return tx.productVariant.findUniqueOrThrow({
      where: { id: variantId },
      include: {
        inventory: true,
      },
    });
  });

  return updatedVariant;
}

/**
 * 8. Delete Product Variant
 * Enforces multi-tenant ownership.
 */
export async function deleteProductVariant(
  userId: string,
  tenantSlug: string,
  productId: string,
  variantId: string
) {
  const context = await assertTenantAccess(userId, tenantSlug, [
    TenantRole.OWNER,
    TenantRole.ADMIN,
  ]);

  const existingVariant = await prisma.productVariant.findFirst({
    where: {
      id: variantId,
      productId,
      tenantId: context.tenantId,
    },
  });

  if (!existingVariant) {
    throw new VariantNotFoundError();
  }

  await prisma.productVariant.delete({
    where: { id: variantId },
  });

  return { success: true, deletedVariantId: variantId };
}

/**
 * 9. Retrieve All Variants of a Product
 */
export async function listProductVariants(
  userId: string,
  tenantSlug: string,
  productId: string
) {
  const context = await assertTenantAccess(userId, tenantSlug);

  const product = await prisma.product.findFirst({
    where: {
      id: productId,
      tenantId: context.tenantId,
    },
  });

  if (!product) {
    throw new ProductNotFoundError();
  }

  const variants = await prisma.productVariant.findMany({
    where: {
      productId,
      tenantId: context.tenantId,
    },
    orderBy: { createdAt: "asc" },
  });

  return variants;
}

/**
 * 10. Add Product Image Metadata
 */
export async function addProductImage(
  userId: string,
  tenantSlug: string,
  productId: string,
  input: CreateProductImageInput
) {
  const validated = createProductImageSchema.parse(input);
  const context = await assertTenantAccess(userId, tenantSlug, [
    TenantRole.OWNER,
    TenantRole.ADMIN,
  ]);

  // Verify product belongs to tenant
  const product = await prisma.product.findFirst({
    where: {
      id: productId,
      tenantId: context.tenantId,
    },
  });

  if (!product) {
    throw new ProductNotFoundError();
  }

  // If variantId is given, verify it belongs to this product and tenant
  if (validated.variantId) {
    const variant = await prisma.productVariant.findFirst({
      where: {
        id: validated.variantId,
        productId,
        tenantId: context.tenantId,
      },
    });

    if (!variant) {
      throw new VariantNotFoundError("Referenced variant does not belong to this product");
    }
  }

  // If this image is designated as primary, unset existing primary images for this product
  if (validated.isPrimary) {
    await prisma.productImage.updateMany({
      where: {
        productId,
        tenantId: context.tenantId,
        isPrimary: true,
      },
      data: { isPrimary: false },
    });
  }

  const image = await prisma.productImage.create({
    data: {
      tenantId: context.tenantId,
      productId,
      variantId: validated.variantId ?? null,
      imageUrl: validated.imageUrl,
      storageKey: validated.storageKey,
      altText: validated.altText ?? null,
      displayOrder: validated.displayOrder,
      isPrimary: validated.isPrimary,
    },
  });

  return image;
}

/**
 * 10b. Remove Product Image Metadata & Storage Object
 */
export async function removeProductImage(
  userId: string,
  tenantSlug: string,
  productId: string,
  imageId: string
) {
  const context = await assertTenantAccess(userId, tenantSlug, [
    TenantRole.OWNER,
    TenantRole.ADMIN,
  ]);

  // Verify image belongs to this product and tenant
  const existingImage = await prisma.productImage.findFirst({
    where: {
      id: imageId,
      productId,
      tenantId: context.tenantId,
    },
  });

  if (!existingImage) {
    throw new ImageNotFoundError();
  }

  // Safely delete object from Cloudflare R2 / storage provider
  try {
    const storage = getStorageProvider();
    await storage.delete(existingImage.storageKey);
  } catch (storageErr) {
    console.warn(`Storage deletion warning for key ${existingImage.storageKey}:`, storageErr);
  }

  await prisma.productImage.delete({
    where: { id: imageId },
  });

  return { success: true, deletedImageId: imageId };
}

/**
 * 10c. Upload Product Image File directly to R2
 */
export async function uploadProductImage(
  userId: string,
  tenantSlug: string,
  productId: string,
  file: {
    buffer: Buffer;
    mimeType: string;
    originalName?: string;
    altText?: string | null;
    variantId?: string | null;
    isPrimary?: boolean;
    displayOrder?: number;
  }
) {
  if (!isAllowedMimeType(file.mimeType)) {
    throw new ProductValidationError(
      `Invalid image format. Allowed formats: ${ALLOWED_IMAGE_MIME_TYPES.join(", ")}`
    );
  }

  if (file.buffer.length > MAX_IMAGE_SIZE_BYTES) {
    throw new ProductValidationError(
      `Image size exceeds maximum limit of ${MAX_IMAGE_SIZE_BYTES / (1024 * 1024)}MB`
    );
  }

  const context = await assertTenantAccess(userId, tenantSlug, [
    TenantRole.OWNER,
    TenantRole.ADMIN,
  ]);

  const product = await prisma.product.findFirst({
    where: { id: productId, tenantId: context.tenantId },
  });

  if (!product) {
    throw new ProductNotFoundError();
  }

  if (file.variantId) {
    const variant = await prisma.productVariant.findFirst({
      where: { id: file.variantId, productId, tenantId: context.tenantId },
    });
    if (!variant) {
      throw new VariantNotFoundError("Referenced variant does not belong to this product");
    }
  }

  const ext = getExtensionFromMime(file.mimeType as AllowedImageMimeType);
  const storageKey = generateProductImageKey(context.tenantId, productId, ext);
  const storage = getStorageProvider();

  const { publicUrl } = await storage.upload(storageKey, file.buffer, file.mimeType);

  const existingCount = await prisma.productImage.count({
    where: { productId, tenantId: context.tenantId },
  });

  const shouldBePrimary = file.isPrimary ?? existingCount === 0;

  if (shouldBePrimary) {
    await prisma.productImage.updateMany({
      where: { productId, tenantId: context.tenantId, isPrimary: true },
      data: { isPrimary: false },
    });
  }

  const image = await prisma.productImage.create({
    data: {
      tenantId: context.tenantId,
      productId,
      variantId: file.variantId ?? null,
      imageUrl: publicUrl,
      storageKey,
      altText: file.altText || file.originalName || product.name,
      displayOrder: file.displayOrder ?? existingCount,
      isPrimary: shouldBePrimary,
    },
  });

  return image;
}

/**
 * 10d. Set Primary Product Image
 */
export async function setPrimaryProductImage(
  userId: string,
  tenantSlug: string,
  productId: string,
  imageId: string
) {
  const context = await assertTenantAccess(userId, tenantSlug, [
    TenantRole.OWNER,
    TenantRole.ADMIN,
  ]);

  const image = await prisma.productImage.findFirst({
    where: { id: imageId, productId, tenantId: context.tenantId },
  });

  if (!image) {
    throw new ImageNotFoundError();
  }

  await prisma.$transaction([
    prisma.productImage.updateMany({
      where: { productId, tenantId: context.tenantId, isPrimary: true },
      data: { isPrimary: false },
    }),
    prisma.productImage.update({
      where: { id: imageId },
      data: { isPrimary: true },
    }),
  ]);

  return prisma.productImage.findMany({
    where: { productId, tenantId: context.tenantId },
    orderBy: { displayOrder: "asc" },
  });
}

/**
 * 10e. Reorder Product Images
 */
export async function reorderProductImages(
  userId: string,
  tenantSlug: string,
  productId: string,
  orders: Array<{ id: string; displayOrder: number }>
) {
  const context = await assertTenantAccess(userId, tenantSlug, [
    TenantRole.OWNER,
    TenantRole.ADMIN,
  ]);

  const product = await prisma.product.findFirst({
    where: { id: productId, tenantId: context.tenantId },
  });

  if (!product) {
    throw new ProductNotFoundError();
  }

  await prisma.$transaction(
    orders.map((item) =>
      prisma.productImage.updateMany({
        where: { id: item.id, productId, tenantId: context.tenantId },
        data: { displayOrder: item.displayOrder },
      })
    )
  );

  return prisma.productImage.findMany({
    where: { productId, tenantId: context.tenantId },
    orderBy: { displayOrder: "asc" },
  });
}

/**
 * 10f. Replace Product Image File
 */
export async function replaceProductImage(
  userId: string,
  tenantSlug: string,
  productId: string,
  imageId: string,
  file: {
    buffer: Buffer;
    mimeType: string;
    originalName?: string;
  }
) {
  if (!isAllowedMimeType(file.mimeType)) {
    throw new ProductValidationError(
      `Invalid image format. Allowed formats: ${ALLOWED_IMAGE_MIME_TYPES.join(", ")}`
    );
  }

  if (file.buffer.length > MAX_IMAGE_SIZE_BYTES) {
    throw new ProductValidationError(
      `Image size exceeds maximum limit of ${MAX_IMAGE_SIZE_BYTES / (1024 * 1024)}MB`
    );
  }

  const context = await assertTenantAccess(userId, tenantSlug, [
    TenantRole.OWNER,
    TenantRole.ADMIN,
  ]);

  const existingImage = await prisma.productImage.findFirst({
    where: { id: imageId, productId, tenantId: context.tenantId },
  });

  if (!existingImage) {
    throw new ImageNotFoundError();
  }

  const ext = getExtensionFromMime(file.mimeType as AllowedImageMimeType);
  const newStorageKey = generateProductImageKey(context.tenantId, productId, ext);
  const storage = getStorageProvider();

  // Upload new image
  const { publicUrl } = await storage.upload(newStorageKey, file.buffer, file.mimeType);

  // Delete old image from storage
  try {
    await storage.delete(existingImage.storageKey);
  } catch (err) {
    console.warn(`Failed to delete replaced storage key ${existingImage.storageKey}:`, err);
  }

  // Update DB record
  const updated = await prisma.productImage.update({
    where: { id: imageId },
    data: {
      storageKey: newStorageKey,
      imageUrl: publicUrl,
    },
  });

  return updated;
}
