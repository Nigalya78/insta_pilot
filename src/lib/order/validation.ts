import { z } from "zod";
import { OrderSource, OrderStatus, PaymentStatus } from "@prisma/client";
import { PaymentMethod } from "@/lib/payment/types";

/**
 * Delivery address schema
 */
export const deliveryAddressSchema = z.object({
  fullName: z.string().trim().min(1, "Recipient full name is required").max(200),
  phone: z.string().trim().min(5, "Contact phone is required").max(30),
  addressLine1: z.string().trim().min(1, "Address line 1 is required").max(300),
  addressLine2: z.string().trim().max(300).optional().nullable(),
  city: z.string().trim().min(1, "City is required").max(100),
  state: z.string().trim().min(1, "State is required").max(100),
  country: z.string().trim().max(10).default("IN"),
  pincode: z.string().trim().min(3, "Pincode is required").max(20),
});

export type DeliveryAddressInput = z.infer<typeof deliveryAddressSchema>;

/**
 * Customer creation / resolution schema
 */
export const createCustomerInputSchema = z.object({
  name: z.string().trim().min(1, "Customer name is required").max(200),
  email: z.string().trim().email("Invalid email format").max(255).optional().nullable(),
  phone: z.string().trim().min(5, "Invalid phone number").max(30).optional().nullable(),
});

export type CreateCustomerInput = z.infer<typeof createCustomerInputSchema>;

/**
 * Order item input schema
 */
export const createOrderItemSchema = z.object({
  productId: z.string().trim().min(1).optional().nullable(),
  variantId: z.string().trim().min(1).optional().nullable(),
  productName: z.string().trim().max(255).optional(),
  variantName: z.string().trim().max(255).optional().nullable(),
  sku: z.string().trim().max(100).optional(),
  options: z.record(z.string(), z.unknown()).optional(),
  quantity: z
    .number()
    .int("Quantity must be an integer")
    .min(1, "Quantity must be at least 1")
    .default(1),
  unitPrice: z
    .union([z.number().min(0, "Unit price cannot be negative"), z.string().regex(/^\d+(\.\d{1,2})?$/, "Invalid unit price format")])
    .optional(),
  discountAmount: z
    .union([z.number().min(0, "Discount amount cannot be negative"), z.string().regex(/^\d+(\.\d{1,2})?$/, "Invalid discount format")])
    .optional()
    .default(0),
  allowPriceOverride: z.boolean().optional().default(false),
  priceOverrideReason: z.string().trim().max(500).optional().nullable(),
});

export type CreateOrderItemInput = z.infer<typeof createOrderItemSchema>;

/**
 * Schema for creating a new order
 */
export const createOrderSchema = z.object({
  customerId: z.string().trim().min(1).optional().nullable(),
  customer: createCustomerInputSchema.optional().nullable(),
  customerAddressId: z.string().trim().min(1).optional().nullable(),
  deliveryAddress: deliveryAddressSchema.optional().nullable(),
  items: z
    .array(createOrderItemSchema)
    .min(1, "Order must contain at least one item"),
  source: z.nativeEnum(OrderSource).default(OrderSource.MANUAL),
  orderStatus: z.nativeEnum(OrderStatus).default(OrderStatus.PENDING_APPROVAL),
  paymentStatus: z.nativeEnum(PaymentStatus).default(PaymentStatus.UNPAID),
  currency: z.string().trim().default("INR"),
  discountAmount: z
    .union([z.number().min(0), z.string().regex(/^\d+(\.\d{1,2})?$/)])
    .optional()
    .default(0),
  shippingAmount: z
    .union([z.number().min(0), z.string().regex(/^\d+(\.\d{1,2})?$/)])
    .optional()
    .default(0),
  taxAmount: z
    .union([z.number().min(0), z.string().regex(/^\d+(\.\d{1,2})?$/)])
    .optional()
    .default(0),
  customerNote: z.string().trim().max(2000).optional().nullable(),
  internalNote: z.string().trim().max(2000).optional().nullable(),
  idempotencyKey: z.string().trim().max(100).optional().nullable(),
  reserveStock: z.boolean().optional().default(false),
  reservationDurationMinutes: z.number().int().min(1).max(43200).optional().default(15),
  initialPayment: z
    .object({
      amount: z.union([z.number().positive(), z.string().regex(/^\d+(\.\d{1,2})?$/)]),
      paymentMethod: z.nativeEnum(PaymentMethod).default(PaymentMethod.CASH),
      transactionReference: z.string().trim().max(200).optional().nullable(),
      paidAt: z.union([z.date(), z.string()]).optional().nullable(),
      note: z.string().trim().max(1000).optional().nullable(),
    })
    .optional()
    .nullable(),
});

export type CreateOrderInput = z.infer<typeof createOrderSchema>;

/**
 * Pricing Preview Item Schema
 */
export const previewOrderPricingItemSchema = z.object({
  productId: z.string().trim().min(1).optional().nullable(),
  variantId: z.string().trim().min(1).optional().nullable(),
  quantity: z.number().int().min(1).default(1),
  discountAmount: z.union([z.number().min(0), z.string().regex(/^\d+(\.\d{1,2})?$/)]).optional().default(0),
  unitPrice: z.union([z.number().min(0), z.string().regex(/^\d+(\.\d{1,2})?$/)]).optional(),
  allowPriceOverride: z.boolean().optional().default(false),
  priceOverrideReason: z.string().trim().max(500).optional().nullable(),
});

export const previewOrderPricingSchema = z.object({
  items: z.array(previewOrderPricingItemSchema).min(1, "At least one item is required"),
  discountAmount: z.union([z.number().min(0), z.string().regex(/^\d+(\.\d{1,2})?$/)]).optional().default(0),
  shippingAmount: z.union([z.number().min(0), z.string().regex(/^\d+(\.\d{1,2})?$/)]).optional().default(0),
  taxAmount: z.union([z.number().min(0), z.string().regex(/^\d+(\.\d{1,2})?$/)]).optional().default(0),
});

export type PreviewOrderPricingInput = z.infer<typeof previewOrderPricingSchema>;

/**
 * Schema for updating permitted order fields
 */
export const updateOrderSchema = z.object({
  orderStatus: z.nativeEnum(OrderStatus).optional(),
  paymentStatus: z.nativeEnum(PaymentStatus).optional(),
  statusChangeNote: z.string().trim().max(1000).optional(),
  customerNote: z.string().trim().max(2000).optional().nullable(),
  internalNote: z.string().trim().max(2000).optional().nullable(),
  deliveryAddress: deliveryAddressSchema.optional(),
});

export type UpdateOrderInput = z.infer<typeof updateOrderSchema>;

/**
 * Schema for listing workspace orders
 */
export const listOrdersQuerySchema = z.object({
  status: z.union([z.nativeEnum(OrderStatus), z.string()]).optional(),
  paymentStatus: z.union([z.nativeEnum(PaymentStatus), z.string()]).optional(),
  source: z.union([z.nativeEnum(OrderSource), z.string()]).optional(),
  customerId: z.string().trim().optional(),
  orderNumber: z.string().trim().optional(),
  search: z.string().trim().optional(),
  dateFrom: z.string().trim().optional(),
  dateTo: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sortBy: z.enum(["createdAt", "totalAmount", "orderNumber", "updatedAt"]).default("createdAt"),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
});

export type ListOrdersQuery = z.infer<typeof listOrdersQuerySchema>;
export type ListOrdersQueryInput = z.input<typeof listOrdersQuerySchema>;
