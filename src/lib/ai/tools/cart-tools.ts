import { z } from "zod";
import { AITool, ToolExecutionContext } from "./types";
import {
  addItemToCart,
  updateCartItemQuantity,
  removeCartItem,
  updateCartCustomerDetails,
  getCartSummary,
  confirmAndPlaceOrder,
} from "@/lib/order/conversational-cart";

/**
 * 1. cart_add_item
 * Adds product or variant to conversation cart after verifying active status & live stock.
 */
export const cartAddItemInputSchema = z.object({
  productQuery: z.string().trim().min(1).optional().describe("Product name, title, or SKU to search"),
  productId: z.string().trim().uuid().optional().describe("Direct product UUID if known"),
  variantId: z.string().trim().uuid().optional().describe("Direct variant UUID if known"),
  variantName: z.string().trim().optional().describe("Variant option name, e.g. 'Size M', 'Red', 'Gold'"),
  quantity: z.number().int().min(1).default(1).describe("Number of units to add"),
});

export const cartAddItemOutputSchema = z.object({
  success: z.boolean(),
  code: z.string(),
  message: z.string(),
  cart: z.any().optional(),
  candidateProducts: z.any().optional(),
  candidateVariants: z.any().optional(),
  availableQuantity: z.number().optional(),
});

export const cartAddItemTool: AITool<
  z.infer<typeof cartAddItemInputSchema>,
  z.infer<typeof cartAddItemOutputSchema>
> = {
  name: "cart_add_item",
  description:
    "Adds a product or variant to the customer's conversation cart. Validates product active status and stock availability. Returns ambiguity options if multiple products or variants match.",
  inputSchema: cartAddItemInputSchema,
  outputSchema: cartAddItemOutputSchema,
  isMutating: true,
  execute: async (input, context: ToolExecutionContext) => {
    if (!context.conversationId) {
      return {
        success: false,
        code: "NO_CONVERSATION",
        message: "No active conversation context found for cart operations.",
      };
    }
    return addItemToCart(context.tenantId, context.conversationId, input);
  },
};

/**
 * 2. cart_update_item
 * Modifies quantity of an existing item in the cart. Setting quantity to 0 removes the item.
 */
export const cartUpdateItemInputSchema = z.object({
  itemId: z.string().trim().optional().describe("Cart item ID to update"),
  productId: z.string().trim().optional().describe("Product ID of the item"),
  variantId: z.string().trim().optional().describe("Variant ID of the item"),
  quantity: z.number().int().min(0).describe("New quantity (0 to remove item)"),
});

export const cartUpdateItemOutputSchema = z.object({
  success: z.boolean(),
  code: z.string(),
  message: z.string(),
  cart: z.any().optional(),
  availableQuantity: z.number().optional(),
});

export const cartUpdateItemTool: AITool<
  z.infer<typeof cartUpdateItemInputSchema>,
  z.infer<typeof cartUpdateItemOutputSchema>
> = {
  name: "cart_update_item",
  description: "Updates the quantity of an item in the conversation cart. Setting quantity to 0 removes the item.",
  inputSchema: cartUpdateItemInputSchema,
  outputSchema: cartUpdateItemOutputSchema,
  isMutating: true,
  execute: async (input, context: ToolExecutionContext) => {
    if (!context.conversationId) {
      return {
        success: false,
        code: "NO_CONVERSATION",
        message: "No active conversation context found.",
      };
    }
    return updateCartItemQuantity(context.tenantId, context.conversationId, input);
  },
};

/**
 * 3. cart_remove_item
 * Removes an item from the customer's cart.
 */
export const cartRemoveItemInputSchema = z.object({
  itemId: z.string().trim().optional().describe("Cart item ID to remove"),
  productId: z.string().trim().optional().describe("Product ID to remove"),
  variantId: z.string().trim().optional().describe("Variant ID to remove"),
});

export const cartRemoveItemOutputSchema = z.object({
  success: z.boolean(),
  code: z.string(),
  message: z.string(),
  cart: z.any().optional(),
});

export const cartRemoveItemTool: AITool<
  z.infer<typeof cartRemoveItemInputSchema>,
  z.infer<typeof cartRemoveItemOutputSchema>
> = {
  name: "cart_remove_item",
  description: "Removes an item completely from the customer's conversation cart.",
  inputSchema: cartRemoveItemInputSchema,
  outputSchema: cartRemoveItemOutputSchema,
  isMutating: true,
  execute: async (input, context: ToolExecutionContext) => {
    if (!context.conversationId) {
      return {
        success: false,
        code: "NO_CONVERSATION",
        message: "No active conversation context found.",
      };
    }
    return removeCartItem(context.tenantId, context.conversationId, input);
  },
};

/**
 * 4. cart_update_customer_details
 * Saves customer name, phone, email, and shipping address collected during conversation.
 */
export const cartUpdateCustomerDetailsInputSchema = z.object({
  name: z.string().trim().min(1).optional().describe("Customer's full name"),
  phone: z.string().trim().min(5).optional().describe("Customer's 10-digit phone number"),
  email: z.string().trim().email().optional().describe("Customer's email address"),
  addressLine1: z.string().trim().min(1).optional().describe("House number, building, street"),
  addressLine2: z.string().trim().optional().describe("Area, landmark, floor"),
  city: z.string().trim().min(1).optional().describe("City or town"),
  state: z.string().trim().min(1).optional().describe("State or province"),
  pincode: z.string().trim().regex(/^\d{6}$/, "Must be a 6-digit postal PIN code").optional().describe("6-digit Indian PIN code"),
  country: z.string().trim().default("IN").optional().describe("Country code (default IN)"),
  customerNote: z.string().trim().optional().describe("Special delivery instructions or customization note"),
});

export const cartUpdateCustomerDetailsOutputSchema = z.object({
  cartId: z.string(),
  conversationId: z.string(),
  status: z.string(),
  items: z.array(z.any()),
  itemCount: z.number(),
  subtotal: z.string(),
  discountAmount: z.string(),
  shippingAmount: z.string(),
  taxAmount: z.string(),
  totalAmount: z.string(),
  missingFields: z.array(z.string()),
  canPlaceOrder: z.boolean(),
  customerDetails: z.object({
    name: z.string().nullable(),
    phone: z.string().nullable(),
    email: z.string().nullable(),
  }),
  shippingAddress: z.object({
    fullName: z.string().nullable(),
    phone: z.string().nullable(),
    addressLine1: z.string().nullable(),
    addressLine2: z.string().nullable(),
    city: z.string().nullable(),
    state: z.string().nullable(),
    pincode: z.string().nullable(),
    country: z.string(),
  }),
  createdOrderId: z.string().nullable(),
});

export const cartUpdateCustomerDetailsTool: AITool<
  z.infer<typeof cartUpdateCustomerDetailsInputSchema>,
  z.infer<typeof cartUpdateCustomerDetailsOutputSchema>
> = {
  name: "cart_update_customer_details",
  description:
    "Records or updates customer name, contact phone, and delivery address details collected during conversation.",
  inputSchema: cartUpdateCustomerDetailsInputSchema,
  outputSchema: cartUpdateCustomerDetailsOutputSchema,
  isMutating: true,
  execute: async (input, context: ToolExecutionContext) => {
    if (!context.conversationId) {
      throw new Error("No active conversation context found for updating customer details.");
    }
    return updateCartCustomerDetails(context.tenantId, context.conversationId, input);
  },
};

/**
 * 5. cart_view_summary
 * Computes authoritative totals, delivery fees, taxes, and missing checkout fields.
 */
export const cartViewSummaryInputSchema = z.object({}).default({});

export const cartViewSummaryTool: AITool<
  z.infer<typeof cartViewSummaryInputSchema>,
  z.infer<typeof cartUpdateCustomerDetailsOutputSchema>
> = {
  name: "cart_view_summary",
  description:
    "Retrieves the current cart summary with authoritative backend-calculated totals (subtotal, shipping, grand total) and any missing fields needed before checkout.",
  inputSchema: cartViewSummaryInputSchema,
  outputSchema: cartUpdateCustomerDetailsOutputSchema,
  isMutating: false,
  execute: async (_input, context: ToolExecutionContext) => {
    if (!context.conversationId) {
      throw new Error("No active conversation context found for cart summary.");
    }
    return getCartSummary(context.tenantId, context.conversationId);
  },
};

/**
 * 6. cart_confirm_and_place_order
 * Creates the official order via Phase 5 engine upon explicit customer confirmation.
 */
export const cartConfirmAndPlaceOrderInputSchema = z.object({
  explicitCustomerConfirmation: z
    .boolean()
    .describe(
      "MUST be true ONLY when customer gave explicit confirmation to place order (e.g. 'Yes confirm', 'Place my order', 'Confirm')"
    ),
});

export const cartConfirmAndPlaceOrderOutputSchema = z.object({
  success: z.boolean(),
  code: z.string(),
  message: z.string(),
  missingFields: z.array(z.string()).optional(),
  order: z
    .object({
      id: z.string(),
      orderNumber: z.string(),
      totalAmount: z.string(),
      orderStatus: z.string(),
      paymentStatus: z.string(),
      paymentInstructions: z.string(),
      deliveryEstimate: z.string(),
    })
    .optional(),
});

export const cartConfirmAndPlaceOrderTool: AITool<
  z.infer<typeof cartConfirmAndPlaceOrderInputSchema>,
  z.infer<typeof cartConfirmAndPlaceOrderOutputSchema>
> = {
  name: "cart_confirm_and_place_order",
  description:
    "Places the official order via the Phase 5 backend engine. Requires explicit customer confirmation. Revalidates prices and inventory, captures customer address, and reserves inventory.",
  inputSchema: cartConfirmAndPlaceOrderInputSchema,
  outputSchema: cartConfirmAndPlaceOrderOutputSchema,
  isMutating: true,
  execute: async (input, context: ToolExecutionContext) => {
    if (!context.conversationId) {
      return {
        success: false,
        code: "NO_CONVERSATION",
        message: "No active conversation context found for order placement.",
      };
    }
    return confirmAndPlaceOrder(context.tenantId, context.conversationId, {
      userId: context.userId,
      explicitCustomerConfirmation: input.explicitCustomerConfirmation,
    });
  },
};

