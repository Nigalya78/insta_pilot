import crypto from "crypto";
import { prisma } from "@/lib/prisma";
import { assertTenantAccess } from "@/lib/tenant/context";
import {
  OrderSource,
  OrderStatus,
  PaymentStatus,
  ProductStatus,
  TenantRole,
  Prisma,
} from "@prisma/client";
import {
  createOrderSchema,
  updateOrderSchema,
  listOrdersQuerySchema,
  previewOrderPricingSchema,
  type CreateOrderInput,
  type UpdateOrderInput,
  type ListOrdersQueryInput,
  type PreviewOrderPricingInput,
} from "./validation";
import { recordManualPayment } from "@/lib/payment/service";
import type {
  CalculatedOrderTotals,
  CalculatedOrderItemTotal,
  DeliveryAddressSnapshot,
  OrderSummaryStatistics,
} from "./types";

export class OrderNotFoundError extends Error {
  constructor(message: string = "Order not found in this workspace", public statusCode: number = 404) {
    super(message);
    this.name = "OrderNotFoundError";
  }
}

export class OrderValidationError extends Error {
  constructor(message: string, public statusCode: number = 400) {
    super(message);
    this.name = "OrderValidationError";
  }
}

export class OrderConflictError extends Error {
  constructor(message: string, public statusCode: number = 409) {
    super(message);
    this.name = "OrderConflictError";
  }
}

import {
  reserveOrderInventory,
  approveOrderWithReservations,
  rejectOrderWithReservations,
  cancelOrderWithReservations,
  syncExpiredOrderReservations,
  OrderReservationError,
} from "./reservation-bridge";

import {
  CustomerNotFoundError,
  CustomerAddressNotFoundError,
  CustomerConflictError,
  CustomerDuplicateAmbiguityError,
} from "@/lib/customer/service";

export {
  CustomerNotFoundError,
  CustomerAddressNotFoundError,
  CustomerConflictError,
  CustomerDuplicateAmbiguityError,
};

export {
  reserveOrderInventory,
  approveOrderWithReservations,
  rejectOrderWithReservations,
  cancelOrderWithReservations,
  syncExpiredOrderReservations,
  OrderReservationError,
};

export {
  ORDER_STATUS_TRANSITIONS,
  isTransitionAllowed,
  getAllowedTransitions,
  transitionOrderStatus,
  approveOrder,
  rejectOrder,
  cancelOrder,
  startProcessingOrder,
  markOrderReadyToShip,
  markOrderShipped,
  markOrderDelivered,
  InvalidStatusTransitionError,
  OrderStateError,
  OrderConcurrencyError,
} from "./lifecycle";

/**
 * TASK 3: Order Number Generator
 * Generates human-readable, non-colliding order numbers.
 * Format: ORD-YYYYMMDD-XXXXX (e.g. ORD-20261105-7K8MP)
 * Does not rely on a simple count-based sequence.
 */
export function generateOrderNumber(prefix: string = "ORD", date: Date = new Date()): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  const chars = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"; // Crockford base32 (excludes 0, 1, I, O)
  const randomBytes = crypto.randomBytes(8);
  let entropy = "";
  for (let i = 0; i < 8; i++) {
    entropy += chars[randomBytes[i] % chars.length];
  }
  return `${prefix}-${yyyy}${mm}${dd}-${entropy}`;
}

/**
 * Pure calculation of order item and total amounts using Prisma.Decimal.
 * Never uses IEEE-754 floating point arithmetic for currency.
 */
export function calculateOrderTotals(
  items: Array<{
    unitPrice: number | string | Prisma.Decimal;
    quantity: number;
    discountAmount?: number | string | Prisma.Decimal;
  }>,
  orderDiscount: number | string | Prisma.Decimal = 0,
  shippingAmount: number | string | Prisma.Decimal = 0,
  taxAmount: number | string | Prisma.Decimal = 0
): CalculatedOrderTotals {
  let subtotal = new Prisma.Decimal(0);
  const calculatedItems: CalculatedOrderItemTotal[] = [];

  for (const item of items) {
    const unitPrice = new Prisma.Decimal(item.unitPrice.toString());
    const qty = item.quantity;
    const discount = new Prisma.Decimal(item.discountAmount ? item.discountAmount.toString() : "0");
    const rawLineTotal = unitPrice.mul(qty).sub(discount);
    if (rawLineTotal.lessThan(0)) {
      throw new OrderValidationError("Line item discount cannot exceed line total");
    }
    const lineTotal = rawLineTotal;
    subtotal = subtotal.add(lineTotal);
    calculatedItems.push({
      unitPrice,
      quantity: qty,
      discountAmount: discount,
      lineTotal,
    });
  }

  const discountDec = new Prisma.Decimal(orderDiscount.toString());
  const shippingDec = new Prisma.Decimal(shippingAmount.toString());
  const taxDec = new Prisma.Decimal(taxAmount.toString());

  const totalAmount = subtotal.sub(discountDec).add(shippingDec).add(taxDec);
  if (totalAmount.lessThan(0)) {
    throw new OrderValidationError("Order total amount cannot be negative");
  }

  return {
    subtotal,
    discountAmount: discountDec,
    shippingAmount: shippingDec,
    taxAmount: taxDec,
    totalAmount,
    items: calculatedItems,
  };
}

/**
 * Preview and calculate order pricing using backend pricing engine as single source of truth.
 * Verifies active products/variants, evaluates inventory levels, detects made-to-order items,
 * enforces price protection, and calculates decimal totals.
 */
export async function previewOrderPricing(
  userId: string,
  tenantSlug: string,
  input: PreviewOrderPricingInput
) {
  const validated = previewOrderPricingSchema.parse(input);
  const context = await assertTenantAccess(userId, tenantSlug);

  const previewItems: Array<{
    productId: string | null;
    variantId: string | null;
    productName: string;
    variantName: string | null;
    sku: string;
    unitPrice: Prisma.Decimal;
    quantity: number;
    discountAmount: Prisma.Decimal;
    lineTotal: Prisma.Decimal;
    imageUrl: string | null;
    availableStock: number;
    physicalStock: number;
    isAcceptingOrders: boolean;
    trackingMode: string;
    isMadeToOrder: boolean;
    productionLeadTimeDays: number;
    hasStockWarning: boolean;
  }> = [];

  let allInStock = true;

  for (const item of validated.items) {
    if (!Number.isInteger(item.quantity) || item.quantity < 1) {
      throw new OrderValidationError("Item quantity must be a positive integer", 400);
    }

    let resolvedProductId: string | null = null;
    let resolvedVariantId: string | null = null;
    let productName = "";
    let variantName: string | null = null;
    let sku = "";
    let unitPrice: Prisma.Decimal;
    let imageUrl: string | null = null;
    let availableStock = 0;
    let physicalStock = 0;
    let trackingMode = "TRACK_QUANTITY";
    let isAcceptingOrders = true;
    let isMadeToOrder = false;
    let productionLeadTimeDays = 0;

    if (item.variantId) {
      const variant = await prisma.productVariant.findUnique({
        where: { id: item.variantId },
        include: {
          product: {
            include: {
              images: { take: 1, orderBy: { displayOrder: "asc" } },
              inventory: true,
            },
          },
          inventory: true,
        },
      });

      if (!variant || variant.tenantId !== context.tenantId) {
        throw new OrderValidationError(`Product variant '${item.variantId}' not found in this workspace`, 404);
      }
      if (item.productId && variant.productId !== item.productId) {
        throw new OrderValidationError(`Variant '${item.variantId}' does not belong to product '${item.productId}'`, 400);
      }
      if (variant.product.tenantId !== context.tenantId) {
        throw new OrderValidationError("Product does not belong to this workspace", 403);
      }
      if (variant.product.status !== ProductStatus.ACTIVE) {
        throw new OrderValidationError(`Product '${variant.product.name}' is not active`, 400);
      }
      if (!variant.isActive) {
        throw new OrderValidationError(`Product variant '${variant.variantName}' is inactive`, 400);
      }

      resolvedProductId = variant.productId;
      resolvedVariantId = variant.id;
      productName = variant.product.name;
      variantName = variant.variantName;
      sku = variant.sku;
      unitPrice = variant.price;
      imageUrl = variant.product.images?.[0]?.imageUrl ?? null;

      const inv = variant.inventory ?? variant.product.inventory?.find((i) => i.variantId === null);
      if (inv) {
        trackingMode = inv.trackingMode;
        isAcceptingOrders = inv.isAcceptingOrders ?? true;
        physicalStock = inv.physicalQuantity ?? 0;
        availableStock = Math.max(0, (inv.physicalQuantity ?? 0) - (inv.reservedQuantity ?? 0));
        isMadeToOrder = inv.trackingMode === "MADE_TO_ORDER";
        productionLeadTimeDays = (inv.productionDurationDays ?? 3) + (inv.preparationBufferDays ?? 0);
      }
    } else if (item.productId) {
      const product = await prisma.product.findUnique({
        where: { id: item.productId },
        include: {
          variants: { where: { isActive: true }, orderBy: { createdAt: "asc" } },
          inventory: true,
          images: { take: 1, orderBy: { displayOrder: "asc" } },
        },
      });

      if (!product || product.tenantId !== context.tenantId) {
        throw new OrderValidationError(`Product '${item.productId}' not found in this workspace`, 404);
      }
      if (product.status !== ProductStatus.ACTIVE) {
        throw new OrderValidationError(`Product '${product.name}' is not active`, 400);
      }

      if (product.variants.length > 1) {
        throw new OrderValidationError(`Product '${product.name}' has multiple variants. Please select a specific variant.`, 400);
      }
      if (product.variants.length === 0) {
        throw new OrderValidationError(`Product '${product.name}' has no active variant configured.`, 400);
      }

      const defaultVariant = product.variants[0];
      resolvedProductId = product.id;
      resolvedVariantId = defaultVariant.id;
      productName = product.name;
      variantName = defaultVariant.variantName;
      sku = defaultVariant.sku;
      unitPrice = defaultVariant.price;
      imageUrl = product.images?.[0]?.imageUrl ?? null;

      const inv = product.inventory?.find((i) => i.variantId === defaultVariant.id) ??
                  product.inventory?.find((i) => i.variantId === null);
      if (inv) {
        trackingMode = inv.trackingMode;
        isAcceptingOrders = inv.isAcceptingOrders ?? true;
        physicalStock = inv.physicalQuantity ?? 0;
        availableStock = Math.max(0, (inv.physicalQuantity ?? 0) - (inv.reservedQuantity ?? 0));
        isMadeToOrder = inv.trackingMode === "MADE_TO_ORDER";
        productionLeadTimeDays = (inv.productionDurationDays ?? 3) + (inv.preparationBufferDays ?? 0);
      }
    } else {
      throw new OrderValidationError("Each order item must specify either a productId or variantId", 400);
    }

    if (item.allowPriceOverride && (context.role === TenantRole.OWNER || context.role === TenantRole.ADMIN)) {
      if (item.unitPrice !== undefined) {
        unitPrice = new Prisma.Decimal(item.unitPrice.toString());
      }
    }

    const discountAmount = new Prisma.Decimal((item.discountAmount ?? 0).toString());
    const rawLineTotal = unitPrice.mul(item.quantity).sub(discountAmount);
    if (rawLineTotal.lessThan(0)) {
      throw new OrderValidationError(`Discount for '${productName}' cannot exceed line total`, 400);
    }

    const hasStockWarning = !isMadeToOrder && trackingMode === "TRACK_QUANTITY" && availableStock < item.quantity;
    if (hasStockWarning) {
      allInStock = false;
    }

    previewItems.push({
      productId: resolvedProductId,
      variantId: resolvedVariantId,
      productName,
      variantName,
      sku,
      unitPrice,
      quantity: item.quantity,
      discountAmount,
      lineTotal: rawLineTotal,
      imageUrl,
      availableStock,
      physicalStock,
      isAcceptingOrders,
      trackingMode,
      isMadeToOrder,
      productionLeadTimeDays,
      hasStockWarning,
    });
  }

  const totals = calculateOrderTotals(
    previewItems.map((p) => ({
      unitPrice: p.unitPrice,
      quantity: p.quantity,
      discountAmount: p.discountAmount,
    })),
    validated.discountAmount ?? 0,
    validated.shippingAmount ?? 0,
    validated.taxAmount ?? 0
  );

  return {
    items: previewItems.map((it) => ({
      ...it,
      unitPrice: it.unitPrice.toString(),
      discountAmount: it.discountAmount.toString(),
      lineTotal: it.lineTotal.toString(),
    })),
    subtotal: totals.subtotal.toString(),
    discountAmount: totals.discountAmount.toString(),
    shippingAmount: totals.shippingAmount.toString(),
    taxAmount: totals.taxAmount.toString(),
    totalAmount: totals.totalAmount.toString(),
    canFulfill: allInStock,
  };
}

/**
 * 1. Create Order
 * Scoped to authenticated workspace.
 * Resolves customer, verifies product & variant ownership, takes snapshots,
 * and records initial order status history within a database transaction.
 */
export async function createOrder(
  userId: string,
  tenantSlug: string,
  input: CreateOrderInput
) {
  const validated = createOrderSchema.parse(input);
  const context = await assertTenantAccess(userId, tenantSlug, [
    TenantRole.OWNER,
    TenantRole.ADMIN,
    TenantRole.AGENT,
  ]);

  // Idempotency check: if key supplied and order already exists, return existing order
  if (validated.idempotencyKey) {
    const existingOrder = await prisma.order.findUnique({
      where: {
        tenantId_idempotencyKey: {
          tenantId: context.tenantId,
          idempotencyKey: validated.idempotencyKey,
        },
      },
      include: {
        customer: true,
        items: true,
        statusHistory: { orderBy: { createdAt: "desc" } },
        payments: true,
      },
    });

    if (existingOrder) {
      return existingOrder;
    }
  }

  // Customer Resolution & Validation
  let resolvedCustomerId: string | null = null;
  if (validated.customerId) {
    const customer = await prisma.customer.findUnique({
      where: { id: validated.customerId },
    });
    if (!customer || customer.tenantId !== context.tenantId) {
      throw new CustomerNotFoundError("Customer not found in this workspace", 404);
    }
    resolvedCustomerId = customer.id;
  } else if (validated.customer) {
    // Attempt lookup by phone or email within this workspace
    let match = null;
    if (validated.customer.phone) {
      match = await prisma.customer.findFirst({
        where: { tenantId: context.tenantId, phone: validated.customer.phone },
      });
    }
    if (!match && validated.customer.email) {
      match = await prisma.customer.findFirst({
        where: { tenantId: context.tenantId, email: validated.customer.email },
      });
    }
    if (match) {
      resolvedCustomerId = match.id;
    }
  }

  // Delivery Address Resolution & Snapshot
  let deliveryAddressSnapshot: DeliveryAddressSnapshot | null = null;

  if (validated.customerAddressId) {
    const address = await prisma.customerAddress.findUnique({
      where: { id: validated.customerAddressId },
    });
    if (!address || address.tenantId !== context.tenantId) {
      throw new OrderValidationError("Customer address not found in this workspace", 404);
    }
    deliveryAddressSnapshot = {
      fullName: address.fullName,
      phone: address.phone,
      addressLine1: address.addressLine1,
      addressLine2: address.addressLine2,
      city: address.city,
      state: address.state,
      country: address.country,
      pincode: address.pincode,
    };
  } else if (validated.deliveryAddress) {
    deliveryAddressSnapshot = validated.deliveryAddress;
  } else if (resolvedCustomerId) {
    // Attempt to use customer's default address
    const defaultAddress = await prisma.customerAddress.findFirst({
      where: { tenantId: context.tenantId, customerId: resolvedCustomerId, isDefault: true },
    });
    if (defaultAddress) {
      deliveryAddressSnapshot = {
        fullName: defaultAddress.fullName,
        phone: defaultAddress.phone,
        addressLine1: defaultAddress.addressLine1,
        addressLine2: defaultAddress.addressLine2,
        city: defaultAddress.city,
        state: defaultAddress.state,
        country: defaultAddress.country,
        pincode: defaultAddress.pincode,
      };
    }
  }

  if (!deliveryAddressSnapshot) {
    throw new OrderValidationError("Delivery address is required to create an order", 400);
  }

  // Product & Variant Verification, Price Protection & Snapshot Building
  const preparedItems: Array<{
    productId: string | null;
    variantId: string | null;
    productNameSnapshot: string;
    variantNameSnapshot: string | null;
    skuSnapshot: string;
    optionsSnapshot: Prisma.InputJsonValue;
    quantity: number;
    unitPrice: Prisma.Decimal;
    discountAmount: Prisma.Decimal;
    lineTotal: Prisma.Decimal;
  }> = [];

  const priceOverrideNotes: string[] = [];

  for (const item of validated.items) {
    if (!Number.isInteger(item.quantity) || item.quantity < 1) {
      throw new OrderValidationError("Item quantity must be a positive integer", 400);
    }

    let resolvedProductId: string | null = null;
    let resolvedVariantId: string | null = null;
    let productNameSnapshot = "";
    let variantNameSnapshot: string | null = null;
    let skuSnapshot = "";
    let optionsSnapshot: Prisma.InputJsonValue = {};
    let unitPrice: Prisma.Decimal;

    if (item.variantId) {
      const variant = await prisma.productVariant.findUnique({
        where: { id: item.variantId },
        include: {
          product: true,
          inventory: true,
        },
      });

      if (!variant || variant.tenantId !== context.tenantId) {
        throw new OrderValidationError(`Product variant '${item.variantId}' not found in this workspace`, 404);
      }
      if (item.productId && variant.productId !== item.productId) {
        throw new OrderValidationError(`Variant '${item.variantId}' does not belong to product '${item.productId}'`, 400);
      }
      if (variant.product.tenantId !== context.tenantId) {
        throw new OrderValidationError("Product does not belong to this workspace", 403);
      }
      if (variant.product.status !== ProductStatus.ACTIVE) {
        throw new OrderValidationError(`Product '${variant.product.name}' is not active (status: ${variant.product.status})`, 400);
      }
      if (!variant.isActive) {
        throw new OrderValidationError(`Product variant '${variant.variantName}' is inactive`, 400);
      }

      // Check accepting orders
      const inv = variant.inventory ?? await prisma.inventory.findFirst({
        where: { tenantId: context.tenantId, productId: variant.productId, variantId: null },
      });
      if (inv && inv.isAcceptingOrders === false) {
        throw new OrderValidationError(`Item '${variant.product.name} - ${variant.variantName}' is currently not accepting orders`, 400);
      }

      resolvedProductId = variant.productId;
      resolvedVariantId = variant.id;
      productNameSnapshot = variant.product.name;
      variantNameSnapshot = variant.variantName;
      skuSnapshot = variant.sku;
      optionsSnapshot = (variant.options ?? {}) as Prisma.InputJsonValue;

      // Price protection
      const dbPrice = variant.price;
      if (item.unitPrice !== undefined) {
        const submittedPrice = new Prisma.Decimal(item.unitPrice.toString());
        if (!submittedPrice.equals(dbPrice)) {
          const isAuthorizedOverride =
            item.allowPriceOverride === true &&
            Boolean(item.priceOverrideReason) &&
            (context.role === TenantRole.OWNER || context.role === TenantRole.ADMIN);

          if (!isAuthorizedOverride) {
            throw new OrderValidationError(
              `Price mismatch for '${productNameSnapshot} (${variantNameSnapshot})': database price is ${dbPrice.toString()}, but submitted price was ${submittedPrice.toString()}. Price tampering rejected.`,
              400
            );
          }
          unitPrice = submittedPrice;
          priceOverrideNotes.push(`Authorized price override on ${skuSnapshot}: changed from ${dbPrice.toString()} to ${submittedPrice.toString()} (${item.priceOverrideReason})`);
        } else {
          unitPrice = dbPrice;
        }
      } else {
        unitPrice = dbPrice;
      }
    } else if (item.productId) {
      const product = await prisma.product.findUnique({
        where: { id: item.productId },
        include: {
          variants: true,
          inventory: true,
        },
      });

      if (!product || product.tenantId !== context.tenantId) {
        throw new OrderValidationError(`Product '${item.productId}' not found in this workspace`, 404);
      }
      if (product.status !== ProductStatus.ACTIVE) {
        throw new OrderValidationError(`Product '${product.name}' is not active (status: ${product.status})`, 400);
      }

      const activeVariants = product.variants.filter((v) => v.isActive);
      if (activeVariants.length > 1) {
        throw new OrderValidationError(`Product '${product.name}' has multiple variants. Please specify a variantId.`, 400);
      }
      if (activeVariants.length === 0) {
        throw new OrderValidationError(`Product '${product.name}' has no active variant or pricing configured.`, 400);
      }

      const defaultVariant = activeVariants[0];
      resolvedProductId = product.id;
      resolvedVariantId = defaultVariant.id;

      // Check accepting orders
      const inv = product.inventory.find((i) => i.variantId === resolvedVariantId) ??
                  product.inventory.find((i) => i.variantId === null);
      if (inv && inv.isAcceptingOrders === false) {
        throw new OrderValidationError(`Product '${product.name}' is currently not accepting orders`, 400);
      }

      productNameSnapshot = product.name;
      variantNameSnapshot = defaultVariant.variantName;
      skuSnapshot = defaultVariant.sku;
      optionsSnapshot = (defaultVariant.options ?? {}) as Prisma.InputJsonValue;

      // Price protection
      const dbPrice = defaultVariant.price;
      if (item.unitPrice !== undefined) {
        const submittedPrice = new Prisma.Decimal(item.unitPrice.toString());
        if (!submittedPrice.equals(dbPrice)) {
          const isAuthorizedOverride =
            item.allowPriceOverride === true &&
            Boolean(item.priceOverrideReason) &&
            (context.role === TenantRole.OWNER || context.role === TenantRole.ADMIN);

          if (!isAuthorizedOverride) {
            throw new OrderValidationError(
              `Price mismatch for '${productNameSnapshot}': database price is ${dbPrice.toString()}, but submitted price was ${submittedPrice.toString()}. Price tampering rejected.`,
              400
            );
          }
          unitPrice = submittedPrice;
          priceOverrideNotes.push(`Authorized price override on ${skuSnapshot}: changed from ${dbPrice.toString()} to ${submittedPrice.toString()} (${item.priceOverrideReason})`);
        } else {
          unitPrice = dbPrice;
        }
      } else {
        unitPrice = dbPrice;
      }
    } else {
      if (!item.productName || !item.sku || item.unitPrice === undefined) {
        throw new OrderValidationError("Custom items must specify productName, sku, and unitPrice", 400);
      }
      resolvedProductId = null;
      resolvedVariantId = null;
      productNameSnapshot = item.productName;
      variantNameSnapshot = item.variantName ?? null;
      skuSnapshot = item.sku;
      optionsSnapshot = (item.options ?? {}) as Prisma.InputJsonValue;
      unitPrice = new Prisma.Decimal(item.unitPrice.toString());
    }

    const discountAmount = new Prisma.Decimal(item.discountAmount ? item.discountAmount.toString() : "0");
    const grossLineTotal = unitPrice.mul(item.quantity);
    if (discountAmount.greaterThan(grossLineTotal)) {
      throw new OrderValidationError(`Line item discount (${discountAmount.toString()}) cannot exceed gross line total (${grossLineTotal.toString()}) for item '${productNameSnapshot}'`, 400);
    }
    const rawLineTotal = grossLineTotal.sub(discountAmount);

    preparedItems.push({
      productId: resolvedProductId,
      variantId: resolvedVariantId,
      productNameSnapshot,
      variantNameSnapshot,
      skuSnapshot,
      optionsSnapshot,
      quantity: item.quantity,
      unitPrice,
      discountAmount,
      lineTotal: rawLineTotal,
    });
  }

  // Calculate order totals
  const totals = calculateOrderTotals(
    preparedItems,
    validated.discountAmount ?? 0,
    validated.shippingAmount ?? 0,
    validated.taxAmount ?? 0
  );

  // Execute Order Creation inside Database Transaction
  const createdOrderId = await prisma.$transaction(async (tx) => {
    let finalCustomerId = resolvedCustomerId;

    // Create customer record if inline customer was provided and not matched
    if (!finalCustomerId && validated.customer) {
      const createdCustomer = await tx.customer.create({
        data: {
          tenantId: context.tenantId,
          name: validated.customer.name,
          email: validated.customer.email ?? null,
          phone: validated.customer.phone ?? null,
        },
      });
      finalCustomerId = createdCustomer.id;

      // Save delivery address as customer default address
      if (validated.deliveryAddress) {
        await tx.customerAddress.create({
          data: {
            tenantId: context.tenantId,
            customerId: createdCustomer.id,
            fullName: validated.deliveryAddress.fullName,
            phone: validated.deliveryAddress.phone,
            addressLine1: validated.deliveryAddress.addressLine1,
            addressLine2: validated.deliveryAddress.addressLine2 ?? null,
            city: validated.deliveryAddress.city,
            state: validated.deliveryAddress.state,
            country: validated.deliveryAddress.country,
            pincode: validated.deliveryAddress.pincode,
            isDefault: true,
          },
        });
      }
    }

    // TASK 3: Safe human-readable unique order number generation with collision retry
    let orderNumber = "";
    let isUnique = false;
    for (let attempt = 0; attempt < 10; attempt++) {
      orderNumber = generateOrderNumber();
      const existing = await tx.order.findUnique({
        where: {
          tenantId_orderNumber: {
            tenantId: context.tenantId,
            orderNumber,
          },
        },
        select: { id: true },
      });
      if (!existing) {
        isUnique = true;
        break;
      }
    }

    if (!isUnique) {
      throw new OrderConflictError("Failed to generate a unique order number. Please try again.");
    }

    // Create Order Record
    const newOrder = await tx.order.create({
      data: {
        tenantId: context.tenantId,
        orderNumber,
        customerId: finalCustomerId,
        source: validated.source,
        orderStatus: validated.orderStatus,
        paymentStatus: validated.paymentStatus,
        currency: validated.currency,
        subtotal: totals.subtotal,
        discountAmount: totals.discountAmount,
        shippingAmount: totals.shippingAmount,
        taxAmount: totals.taxAmount,
        totalAmount: totals.totalAmount,
        customerNote: validated.customerNote ?? null,
        internalNote: [validated.internalNote, ...priceOverrideNotes].filter(Boolean).join("\n") || null,
        deliveryAddressSnapshot: deliveryAddressSnapshot as unknown as Prisma.InputJsonValue,
        idempotencyKey: validated.idempotencyKey ?? null,
      },
    });

    // Create Order Items
    for (const it of preparedItems) {
      await tx.orderItem.create({
        data: {
          tenantId: context.tenantId,
          orderId: newOrder.id,
          productId: it.productId,
          variantId: it.variantId,
          productNameSnapshot: it.productNameSnapshot,
          variantNameSnapshot: it.variantNameSnapshot,
          skuSnapshot: it.skuSnapshot,
          optionsSnapshot: it.optionsSnapshot,
          quantity: it.quantity,
          unitPrice: it.unitPrice,
          discountAmount: it.discountAmount,
          lineTotal: it.lineTotal,
        },
      });
    }

    // Record initial status history
    await tx.orderStatusHistory.create({
      data: {
        tenantId: context.tenantId,
        orderId: newOrder.id,
        previousStatus: null,
        newStatus: newOrder.orderStatus,
        note: "Order created",
        changedBy: userId,
      },
    });

    return newOrder.id;
  });

  if (validated.reserveStock) {
    await reserveOrderInventory(userId, tenantSlug, createdOrderId, {
      durationMinutes: validated.reservationDurationMinutes,
    });
  }

  // Record initial payment if provided
  if (validated.initialPayment) {
    await recordManualPayment(userId, tenantSlug, createdOrderId, {
      amount: validated.initialPayment.amount,
      paymentMethod: validated.initialPayment.paymentMethod,
      transactionReference: validated.initialPayment.transactionReference,
      paidAt: validated.initialPayment.paidAt ? new Date(validated.initialPayment.paidAt) : undefined,
      note: validated.initialPayment.note ?? "Initial payment recorded during manual order creation",
    });
  }

  return getOrderById(userId, tenantSlug, createdOrderId);
}

/**
 * 2. Retrieve Order by ID
 */
export async function getOrderById(userId: string, tenantSlug: string, orderId: string) {
  const context = await assertTenantAccess(userId, tenantSlug);

  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: {
      customer: {
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          createdAt: true,
        },
      },
      items: {
        include: {
          product: {
            select: {
              images: {
                select: { imageUrl: true },
                take: 1,
              },
            },
          },
        },
        orderBy: { createdAt: "asc" },
      },
      reservationLinks: {
        include: { reservation: true },
        orderBy: { createdAt: "asc" },
      },
      statusHistory: {
        orderBy: { createdAt: "desc" },
      },
      payments: {
        orderBy: { createdAt: "desc" },
      },
    },
  });

  if (!order || order.tenantId !== context.tenantId) {
    throw new OrderNotFoundError("Order not found in this workspace", 404);
  }

  return order;
}

/**
 * 3. Retrieve Order by Order Number
 */
export async function getOrderByOrderNumber(userId: string, tenantSlug: string, orderNumber: string) {
  const context = await assertTenantAccess(userId, tenantSlug);

  const order = await prisma.order.findUnique({
    where: {
      tenantId_orderNumber: {
        tenantId: context.tenantId,
        orderNumber,
      },
    },
    include: {
      customer: {
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          createdAt: true,
        },
      },
      items: {
        include: {
          product: {
            select: {
              images: {
                select: { imageUrl: true },
                take: 1,
              },
            },
          },
        },
        orderBy: { createdAt: "asc" },
      },
      reservationLinks: {
        include: { reservation: true },
        orderBy: { createdAt: "asc" },
      },
      statusHistory: {
        orderBy: { createdAt: "desc" },
      },
      payments: {
        orderBy: { createdAt: "desc" },
      },
    },
  });

  if (!order) {
    throw new OrderNotFoundError(`Order '${orderNumber}' not found in this workspace`, 404);
  }

  return order;
}

/**
 * 4. List Workspace Orders (with filters, search, pagination, and sorting)
 */
export async function listOrders(userId: string, tenantSlug: string, rawQuery?: ListOrdersQueryInput) {
  const context = await assertTenantAccess(userId, tenantSlug);
  const query = listOrdersQuerySchema.parse(rawQuery ?? {});

  const where: Prisma.OrderWhereInput = {
    tenantId: context.tenantId,
  };

  if (query.status) {
    if (typeof query.status === "string" && query.status.includes(",")) {
      const statuses = query.status.split(",").map((s) => s.trim()) as OrderStatus[];
      where.orderStatus = { in: statuses };
    } else {
      where.orderStatus = query.status as OrderStatus;
    }
  }

  if (query.paymentStatus) {
    if (typeof query.paymentStatus === "string" && query.paymentStatus.includes(",")) {
      const paymentStatuses = query.paymentStatus.split(",").map((s) => s.trim()) as PaymentStatus[];
      where.paymentStatus = { in: paymentStatuses };
    } else {
      where.paymentStatus = query.paymentStatus as PaymentStatus;
    }
  }

  if (query.source) {
    where.source = query.source as OrderSource;
  }

  if (query.customerId) {
    where.customerId = query.customerId;
  }

  if (query.orderNumber) {
    where.orderNumber = { contains: query.orderNumber.trim(), mode: "insensitive" };
  }

  if (query.dateFrom || query.dateTo) {
    where.createdAt = {};
    if (query.dateFrom) {
      where.createdAt.gte = new Date(query.dateFrom);
    }
    if (query.dateTo) {
      const d = new Date(query.dateTo);
      // If date string has no time component (e.g. YYYY-MM-DD), expand to end of day (23:59:59.999Z)
      if (query.dateTo.length <= 10) {
        d.setUTCHours(23, 59, 59, 999);
      }
      where.createdAt.lte = d;
    }
  }

  if (query.search && query.search.trim()) {
    const s = query.search.trim();
    where.OR = [
      { orderNumber: { contains: s, mode: "insensitive" } },
      { customer: { name: { contains: s, mode: "insensitive" } } },
      { customer: { email: { contains: s, mode: "insensitive" } } },
      { customer: { phone: { contains: s, mode: "insensitive" } } },
    ];
  }

  const orderBy: Prisma.OrderOrderByWithRelationInput = {
    [query.sortBy]: query.sortOrder,
  };

  const [totalCount, orders] = await Promise.all([
    prisma.order.count({ where }),
    prisma.order.findMany({
      where,
      skip: (query.page - 1) * query.limit,
      take: query.limit,
      orderBy,
      include: {
        customer: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
          },
        },
        items: {
          select: {
            id: true,
            productNameSnapshot: true,
            variantNameSnapshot: true,
            skuSnapshot: true,
            quantity: true,
            unitPrice: true,
            lineTotal: true,
          },
        },
      },
    }),
  ]);

  return {
    orders,
    pagination: {
      totalCount,
      page: query.page,
      limit: query.limit,
      totalPages: Math.ceil(totalCount / query.limit),
    },
  };
}

/**
 * 5. Update Permitted Order Details
 * Allows updating status, notes, and delivery address.
 * Emits OrderStatusHistory upon status change.
 */
export async function updateOrder(
  userId: string,
  tenantSlug: string,
  orderId: string,
  input: UpdateOrderInput
) {
  const validated = updateOrderSchema.parse(input);
  const context = await assertTenantAccess(userId, tenantSlug, [
    TenantRole.OWNER,
    TenantRole.ADMIN,
    TenantRole.AGENT,
  ]);

  const existingOrder = await prisma.order.findUnique({
    where: { id: orderId },
  });

  if (!existingOrder || existingOrder.tenantId !== context.tenantId) {
    throw new OrderNotFoundError("Order not found in this workspace", 404);
  }

  await prisma.$transaction(async (tx) => {
    const updateData: Prisma.OrderUpdateInput = {};

    if (validated.customerNote !== undefined) {
      updateData.customerNote = validated.customerNote;
    }
    if (validated.internalNote !== undefined) {
      updateData.internalNote = validated.internalNote;
    }
    if (validated.deliveryAddress) {
      updateData.deliveryAddressSnapshot = validated.deliveryAddress as unknown as Prisma.InputJsonValue;
    }
    if (validated.paymentStatus !== undefined) {
      updateData.paymentStatus = validated.paymentStatus;
    }

    const hasStatusChange =
      validated.orderStatus !== undefined && validated.orderStatus !== existingOrder.orderStatus;

    if (hasStatusChange && validated.orderStatus) {
      updateData.orderStatus = validated.orderStatus;

      // Append status history entry
      await tx.orderStatusHistory.create({
        data: {
          tenantId: context.tenantId,
          orderId: existingOrder.id,
          previousStatus: existingOrder.orderStatus,
          newStatus: validated.orderStatus,
          note: validated.statusChangeNote ?? `Status transitioned from ${existingOrder.orderStatus} to ${validated.orderStatus}`,
          changedBy: userId,
        },
      });
    }

    if (Object.keys(updateData).length > 0) {
      await tx.order.update({
        where: { id: existingOrder.id },
        data: updateData,
      });
    }
  });

  return getOrderById(userId, tenantSlug, orderId);
}

/**
 * 6. Retrieve Order Items
 */
export async function getOrderItems(userId: string, tenantSlug: string, orderId: string) {
  const context = await assertTenantAccess(userId, tenantSlug);

  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: { tenantId: true },
  });

  if (!order || order.tenantId !== context.tenantId) {
    throw new OrderNotFoundError("Order not found in this workspace", 404);
  }

  return prisma.orderItem.findMany({
    where: {
      tenantId: context.tenantId,
      orderId,
    },
    orderBy: { createdAt: "asc" },
  });
}

/**
 * 7. Retrieve Order Status History
 */
export async function getOrderStatusHistory(userId: string, tenantSlug: string, orderId: string) {
  const context = await assertTenantAccess(userId, tenantSlug);

  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: { tenantId: true },
  });

  if (!order || order.tenantId !== context.tenantId) {
    throw new OrderNotFoundError("Order not found in this workspace", 404);
  }

  return prisma.orderStatusHistory.findMany({
    where: {
      tenantId: context.tenantId,
      orderId,
    },
    orderBy: { createdAt: "desc" },
  });
}

/**
 * 8. Retrieve Order Summary Statistics
 */
export async function getOrderSummary(userId: string, tenantSlug: string): Promise<OrderSummaryStatistics> {
  const context = await assertTenantAccess(userId, tenantSlug);

  const orders = await prisma.order.findMany({
    where: { tenantId: context.tenantId },
    select: {
      orderStatus: true,
      paymentStatus: true,
      source: true,
      totalAmount: true,
      createdAt: true,
    },
  });

  const totalOrders = orders.length;
  let totalRevenue = new Prisma.Decimal(0);
  let pendingApprovalCount = 0;
  let processingCount = 0;
  let readyToShipCount = 0;
  let shippedCount = 0;
  let deliveredCount = 0;
  let cancelledCount = 0;
  let unpaidCount = 0;
  let paidCount = 0;

  const byStatus: Record<OrderStatus, number> = {
    DRAFT: 0,
    PENDING_APPROVAL: 0,
    APPROVED: 0,
    REJECTED: 0,
    PROCESSING: 0,
    READY_TO_SHIP: 0,
    SHIPPED: 0,
    DELIVERED: 0,
    CANCELLED: 0,
  };

  const byPaymentStatus: Record<PaymentStatus, number> = {
    UNPAID: 0,
    PENDING: 0,
    PAID: 0,
    FAILED: 0,
    PARTIALLY_REFUNDED: 0,
    REFUNDED: 0,
  };

  const bySource: Record<OrderSource, number> = {
    MANUAL: 0,
    INSTAGRAM: 0,
    WEBSITE: 0,
  };

  const now = new Date();
  const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  let recentOrdersCount24h = 0;

  for (const o of orders) {
    byStatus[o.orderStatus] = (byStatus[o.orderStatus] || 0) + 1;
    byPaymentStatus[o.paymentStatus] = (byPaymentStatus[o.paymentStatus] || 0) + 1;
    bySource[o.source] = (bySource[o.source] || 0) + 1;

    if (o.orderStatus === OrderStatus.PENDING_APPROVAL) pendingApprovalCount++;
    if (o.orderStatus === OrderStatus.PROCESSING) processingCount++;
    if (o.orderStatus === OrderStatus.READY_TO_SHIP) readyToShipCount++;
    if (o.orderStatus === OrderStatus.SHIPPED) shippedCount++;
    if (o.orderStatus === OrderStatus.DELIVERED) deliveredCount++;
    if (o.orderStatus === OrderStatus.CANCELLED) cancelledCount++;

    if (o.paymentStatus === PaymentStatus.UNPAID) unpaidCount++;
    if (o.paymentStatus === PaymentStatus.PAID) {
      paidCount++;
      if (o.orderStatus !== OrderStatus.CANCELLED) {
        totalRevenue = totalRevenue.add(o.totalAmount);
      }
    }

    if (o.createdAt >= dayAgo) {
      recentOrdersCount24h++;
    }
  }

  return {
    totalOrders,
    totalRevenue,
    pendingApprovalCount,
    processingCount,
    readyToShipCount,
    shippedCount,
    deliveredCount,
    cancelledCount,
    unpaidCount,
    paidCount,
    byStatus,
    byPaymentStatus,
    bySource,
    recentOrdersCount24h,
  };
}
