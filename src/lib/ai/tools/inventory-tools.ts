import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { AITool, ToolExecutionContext } from "./types";
import { calculateAvailableQuantity } from "@/lib/inventory/types";

export const CheckInventoryInputSchema = z.object({
  productId: z.string().uuid().optional(),
  variantId: z.string().uuid().optional(),
  sku: z.string().optional(),
});

export const CheckInventoryOutputSchema = z.object({
  found: z.boolean(),
  itemTitle: z.string().nullable(),
  sku: z.string().nullable(),
  isAvailable: z.boolean(),
  availableQuantity: z.number(),
  stockStatus: z.enum(["IN_STOCK", "LOW_STOCK", "OUT_OF_STOCK", "MADE_TO_ORDER", "NOT_FOUND"]),
  leadTimeDays: z.number().optional(),
});

export type CheckInventoryInput = z.infer<typeof CheckInventoryInputSchema>;
export type CheckInventoryOutput = z.infer<typeof CheckInventoryOutputSchema>;

export const checkInventoryTool: AITool<CheckInventoryInput, CheckInventoryOutput> = {
  name: "check_inventory_availability",
  description:
    "Checks live stock availability for a specific product or variant using current inventory and active reservations. Returns customer-safe stock availability.",
  inputSchema: CheckInventoryInputSchema,
  outputSchema: CheckInventoryOutputSchema,
  isMutating: false,

  async execute(input: CheckInventoryInput, context: ToolExecutionContext): Promise<CheckInventoryOutput> {
    const { tenantId } = context;
    const { productId, variantId, sku } = input;

    if (!productId && !variantId && !sku) {
      return {
        found: false,
        itemTitle: null,
        sku: null,
        isAvailable: false,
        availableQuantity: 0,
        stockStatus: "NOT_FOUND",
      };
    }

    try {
      // 1. If variantId provided
      if (variantId) {
        const variant = await prisma.productVariant.findFirst({
          where: { id: variantId, tenantId },
          include: {
            product: { select: { name: true } },
            inventory: true,
          },
        });

        if (!variant) {
          return {
            found: false,
            itemTitle: null,
            sku: null,
            isAvailable: false,
            availableQuantity: 0,
            stockStatus: "NOT_FOUND",
          };
        }

        if (variant.inventory?.trackingMode === "MADE_TO_ORDER") {
          return {
            found: true,
            itemTitle: `${variant.product.name} - ${variant.variantName}`,
            sku: variant.sku,
            isAvailable: variant.inventory.isAcceptingOrders,
            availableQuantity: 999,
            stockStatus: "MADE_TO_ORDER",
            leadTimeDays: variant.inventory.productionDurationDays ?? 3,
          };
        }

        const avail = variant.inventory
          ? calculateAvailableQuantity(variant.inventory.physicalQuantity, variant.inventory.reservedQuantity)
          : 0;

        const threshold = variant.inventory?.lowStockThreshold ?? 5;
        const status = avail === 0 ? "OUT_OF_STOCK" : avail <= threshold ? "LOW_STOCK" : "IN_STOCK";

        return {
          found: true,
          itemTitle: `${variant.product.name} - ${variant.variantName}`,
          sku: variant.sku,
          isAvailable: avail > 0,
          availableQuantity: avail,
          stockStatus: status,
        };
      }

      // 2. If SKU provided
      if (sku) {
        // Look up variant by SKU first
        const variant = await prisma.productVariant.findFirst({
          where: { sku: { equals: sku, mode: "insensitive" }, tenantId },
          include: {
            product: { select: { name: true } },
            inventory: true,
          },
        });

        if (variant) {
          const avail = variant.inventory
            ? calculateAvailableQuantity(variant.inventory.physicalQuantity, variant.inventory.reservedQuantity)
            : 0;
          const threshold = variant.inventory?.lowStockThreshold ?? 5;
          const status = avail === 0 ? "OUT_OF_STOCK" : avail <= threshold ? "LOW_STOCK" : "IN_STOCK";

          return {
            found: true,
            itemTitle: `${variant.product.name} - ${variant.variantName}`,
            sku: variant.sku,
            isAvailable: avail > 0,
            availableQuantity: avail,
            stockStatus: status,
          };
        }
      }

      // 3. If productId provided
      if (productId) {
        const product = await prisma.product.findFirst({
          where: { id: productId, tenantId },
          include: {
            inventory: true,
            variants: { include: { inventory: true } },
          },
        });

        if (!product) {
          return {
            found: false,
            itemTitle: null,
            sku: null,
            isAvailable: false,
            availableQuantity: 0,
            stockStatus: "NOT_FOUND",
          };
        }

        // If product has variants, sum available across variants
        if (product.variants.length > 0) {
          let totalAvail = 0;
          for (const v of product.variants) {
            if (v.inventory) {
              totalAvail += calculateAvailableQuantity(v.inventory.physicalQuantity, v.inventory.reservedQuantity);
            }
          }

          return {
            found: true,
            itemTitle: product.name,
            sku: null,
            isAvailable: totalAvail > 0,
            availableQuantity: totalAvail,
            stockStatus: totalAvail > 0 ? "IN_STOCK" : "OUT_OF_STOCK",
          };
        }

        const firstInv = product.inventory[0];
        const avail = firstInv
          ? calculateAvailableQuantity(firstInv.physicalQuantity, firstInv.reservedQuantity)
          : 0;

        return {
          found: true,
          itemTitle: product.name,
          sku: null,
          isAvailable: avail > 0,
          availableQuantity: avail,
          stockStatus: avail > 0 ? "IN_STOCK" : "OUT_OF_STOCK",
        };
      }

      return {
        found: false,
        itemTitle: null,
        sku: null,
        isAvailable: false,
        availableQuantity: 0,
        stockStatus: "NOT_FOUND",
      };
    } catch {
      return {
        found: false,
        itemTitle: null,
        sku: null,
        isAvailable: false,
        availableQuantity: 0,
        stockStatus: "NOT_FOUND",
      };
    }
  },
};
