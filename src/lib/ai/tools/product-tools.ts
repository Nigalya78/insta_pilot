import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { AITool, ToolExecutionContext } from "./types";
import { ProductStatus } from "@prisma/client";

// ==========================================
// 1. Search Products Tool
// ==========================================

export const SearchProductsInputSchema = z.object({
  query: z.string().min(1, "Search query is required").max(100),
  category: z.string().optional(),
  limit: z.number().int().min(1).max(10).default(5),
});

export const SearchProductsOutputSchema = z.object({
  query: z.string(),
  totalFound: z.number(),
  products: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      description: z.string().nullable(),
      category: z.string(),
      startingPrice: z.number(),
      variantCount: z.number(),
      inStock: z.boolean(),
    })
  ),
});

export type SearchProductsInput = z.infer<typeof SearchProductsInputSchema>;
export type SearchProductsOutput = z.infer<typeof SearchProductsOutputSchema>;

export const searchProductsTool: AITool<SearchProductsInput, SearchProductsOutput> = {
  name: "search_products",
  description:
    "Searches active products in the seller's catalog by name, description, SKU, or category. Returns basic info, starting price, and in-stock status.",
  inputSchema: SearchProductsInputSchema,
  outputSchema: SearchProductsOutputSchema,
  isMutating: false,

  async execute(input: SearchProductsInput, context: ToolExecutionContext): Promise<SearchProductsOutput> {
    const { tenantId } = context;
    const { query, category, limit = 5 } = input;

    try {
      const products = await prisma.product.findMany({
        where: {
          tenantId, // Strict tenant filter
          status: ProductStatus.ACTIVE,
          ...(category ? { category: { equals: category, mode: "insensitive" } } : {}),
          OR: [
            { name: { contains: query, mode: "insensitive" } },
            { description: { contains: query, mode: "insensitive" } },
            {
              variants: {
                some: {
                  OR: [
                    { variantName: { contains: query, mode: "insensitive" } },
                    { sku: { contains: query, mode: "insensitive" } },
                  ],
                },
              },
            },
          ],
        },
        take: limit,
        include: {
          variants: {
            where: { isActive: true },
            select: {
              id: true,
              price: true,
              inventory: {
                select: {
                  physicalQuantity: true,
                  reservedQuantity: true,
                },
              },
            },
          },
          inventory: {
            select: {
              physicalQuantity: true,
              reservedQuantity: true,
            },
          },
        },
      });

      const formattedProducts = products.map((p) => {
        const prices = p.variants.map((v) => Number(v.price));
        const startingPrice = prices.length > 0 ? Math.min(...prices) : 0;

        let inStock = false;
        if (p.variants.length > 0) {
          inStock = p.variants.some((v) => {
            if (!v.inventory) return true;
            return Math.max(0, v.inventory.physicalQuantity - v.inventory.reservedQuantity) > 0;
          });
        } else if (p.inventory.length > 0) {
          inStock = p.inventory.some(
            (inv) => Math.max(0, inv.physicalQuantity - inv.reservedQuantity) > 0
          );
        } else {
          inStock = true;
        }

        return {
          id: p.id,
          title: p.name,
          description: p.description,
          category: p.category,
          startingPrice,
          variantCount: p.variants.length,
          inStock,
        };
      });

      return {
        query,
        totalFound: formattedProducts.length,
        products: formattedProducts,
      };
    } catch {
      return { query, totalFound: 0, products: [] };
    }
  },
};

// ==========================================
// 2. Get Product Details Tool
// ==========================================

export const GetProductDetailsInputSchema = z.object({
  productId: z.string().uuid().optional(),
  sku: z.string().optional(),
  title: z.string().optional(),
});

export const GetProductDetailsOutputSchema = z.object({
  found: z.boolean(),
  product: z
    .object({
      id: z.string(),
      title: z.string(),
      description: z.string().nullable(),
      category: z.string(),
      basePrice: z.number(),
      variants: z.array(
        z.object({
          id: z.string(),
          title: z.string(),
          sku: z.string().nullable(),
          price: z.number(),
          options: z.record(z.string(), z.unknown()),
          availableQuantity: z.number(),
          inStock: z.boolean(),
        })
      ),
    })
    .nullable(),
});

export type GetProductDetailsInput = z.infer<typeof GetProductDetailsInputSchema>;
export type GetProductDetailsOutput = z.infer<typeof GetProductDetailsOutputSchema>;

export const getProductDetailsTool: AITool<GetProductDetailsInput, GetProductDetailsOutput> = {
  name: "get_product_details",
  description:
    "Retrieves full product details including variants, sizing/options, prices, and stock for a specific product or SKU.",
  inputSchema: GetProductDetailsInputSchema,
  outputSchema: GetProductDetailsOutputSchema,
  isMutating: false,

  async execute(input: GetProductDetailsInput, context: ToolExecutionContext): Promise<GetProductDetailsOutput> {
    const { tenantId } = context;
    const { productId, sku, title } = input;

    if (!productId && !sku && !title) {
      return { found: false, product: null };
    }

    try {
      const product = await prisma.product.findFirst({
        where: {
          tenantId, // Strict tenant filter
          status: ProductStatus.ACTIVE,
          ...(productId ? { id: productId } : {}),
          ...(sku
            ? {
                variants: { some: { sku: { equals: sku, mode: "insensitive" } } },
              }
            : {}),
          ...(title ? { name: { contains: title, mode: "insensitive" } } : {}),
        },
        include: {
          variants: {
            where: { isActive: true },
            include: {
              inventory: {
                select: {
                  physicalQuantity: true,
                  reservedQuantity: true,
                },
              },
            },
          },
        },
      });

      if (!product) {
        return { found: false, product: null };
      }

      const formattedVariants = product.variants.map((v) => {
        const avail = v.inventory
          ? Math.max(0, v.inventory.physicalQuantity - v.inventory.reservedQuantity)
          : 0;

        return {
          id: v.id,
          title: v.variantName,
          sku: v.sku,
          price: Number(v.price),
          options: (v.options as Record<string, unknown>) || {},
          availableQuantity: avail,
          inStock: v.inventory ? avail > 0 : true,
        };
      });

      const prices = formattedVariants.map((v) => v.price);
      const basePrice = prices.length > 0 ? Math.min(...prices) : 0;

      return {
        found: true,
        product: {
          id: product.id,
          title: product.name,
          description: product.description,
          category: product.category,
          basePrice,
          variants: formattedVariants,
        },
      };
    } catch {
      return { found: false, product: null };
    }
  },
};
