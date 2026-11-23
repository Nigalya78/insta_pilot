import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { AITool, ToolExecutionContext } from "./types";

export const LookupOrderInputSchema = z.object({
  orderNumber: z.string().optional(),
  orderId: z.string().uuid().optional(),
});

export const LookupOrderOutputSchema = z.object({
  found: z.boolean(),
  message: z.string().optional(),
  order: z
    .object({
      orderNumber: z.string(),
      status: z.string(),
      paymentStatus: z.string(),
      totalAmount: z.number(),
      currency: z.string(),
      createdAt: z.string(),
      items: z.array(
        z.object({
          title: z.string(),
          variantTitle: z.string().nullable(),
          quantity: z.number(),
          unitPrice: z.number(),
        })
      ),
    })
    .nullable(),
});

export type LookupOrderInput = z.infer<typeof LookupOrderInputSchema>;
export type LookupOrderOutput = z.infer<typeof LookupOrderOutputSchema>;

export const lookupOrderTool: AITool<LookupOrderInput, LookupOrderOutput> = {
  name: "lookup_order_status",
  description:
    "Looks up current order status and items for the verified customer in this conversation. Protects customer privacy and prevents cross-customer order access.",
  inputSchema: LookupOrderInputSchema,
  outputSchema: LookupOrderOutputSchema,
  isMutating: false,

  async execute(input: LookupOrderInput, context: ToolExecutionContext): Promise<LookupOrderOutput> {
    const { tenantId, customerId } = context;
    const { orderNumber, orderId } = input;

    if (!orderNumber && !orderId) {
      return {
        found: false,
        message: "Please provide an order number to check order status.",
        order: null,
      };
    }

    try {
      // Tenant-isolated query
      const order = await prisma.order.findFirst({
        where: {
          tenantId, // Strict tenant filter
          ...(orderId ? { id: orderId } : {}),
          ...(orderNumber ? { orderNumber: { equals: orderNumber.trim(), mode: "insensitive" } } : {}),
        },
        include: {
          items: {
            select: {
              productNameSnapshot: true,
              variantNameSnapshot: true,
              quantity: true,
              unitPrice: true,
            },
          },
        },
      });

      if (!order) {
        return {
          found: false,
          message: "No order matching that order number was found for this store.",
          order: null,
        };
      }

      // Security & privacy check: If a customerId is associated with this conversation,
      // verify the order belongs to this customer to prevent cross-customer order leakage.
      if (customerId && order.customerId && order.customerId !== customerId) {
        return {
          found: false,
          message: "Order access restricted to the account owner who placed it.",
          order: null,
        };
      }

      return {
        found: true,
        order: {
          orderNumber: order.orderNumber,
          status: order.orderStatus,
          paymentStatus: order.paymentStatus,
          totalAmount: Number(order.totalAmount),
          currency: order.currency,
          createdAt: order.createdAt.toISOString(),
          items: order.items.map((item) => ({
            title: item.productNameSnapshot,
            variantTitle: item.variantNameSnapshot,
            quantity: item.quantity,
            unitPrice: Number(item.unitPrice),
          })),
        },
      };
    } catch {
      return {
        found: false,
        message: "Unable to retrieve order details at this moment.",
        order: null,
      };
    }
  },
};
