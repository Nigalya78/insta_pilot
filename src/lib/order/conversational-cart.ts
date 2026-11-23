import { prisma } from "@/lib/prisma";
import {
  ProductStatus,
  OrderSource,
  OrderStatus,
  PaymentStatus,
  TenantRole,
  CartStatus,
  Prisma,
} from "@prisma/client";
import { calculateOrderTotals, createOrder } from "@/lib/order/service";

export interface CandidateProduct {
  id: string;
  name: string;
  category: string;
  startingPrice: string;
  variantCount: number;
}

export interface CandidateVariant {
  id: string;
  variantName: string;
  sku: string;
  price: string;
  availableStock: number;
}

export interface CartItemSummary {
  id: string;
  productId: string;
  variantId: string | null;
  productName: string;
  variantName: string | null;
  sku: string;
  unitPrice: string;
  quantity: number;
  lineTotal: string;
}

export interface CartSummaryResult {
  cartId: string;
  conversationId: string;
  status: CartStatus;
  items: CartItemSummary[];
  itemCount: number;
  subtotal: string;
  discountAmount: string;
  shippingAmount: string;
  taxAmount: string;
  totalAmount: string;
  missingFields: string[];
  canPlaceOrder: boolean;
  customerDetails: {
    name: string | null;
    phone: string | null;
    email: string | null;
  };
  shippingAddress: {
    fullName: string | null;
    phone: string | null;
    addressLine1: string | null;
    addressLine2: string | null;
    city: string | null;
    state: string | null;
    pincode: string | null;
    country: string;
  };
  createdOrderId: string | null;
}

export interface AddItemResult {
  success: boolean;
  code:
    | "SUCCESS"
    | "AMBIGUOUS_PRODUCT"
    | "AMBIGUOUS_VARIANT"
    | "PRODUCT_NOT_FOUND"
    | "VARIANT_NOT_FOUND"
    | "INSUFFICIENT_STOCK"
    | "PRODUCT_INACTIVE";
  message: string;
  cart?: CartSummaryResult;
  candidateProducts?: CandidateProduct[];
  candidateVariants?: CandidateVariant[];
  availableQuantity?: number;
}

export interface ConfirmOrderResult {
  success: boolean;
  code:
    | "SUCCESS"
    | "CONFIRMATION_REQUIRED"
    | "CART_EMPTY"
    | "MISSING_DETAILS"
    | "INSUFFICIENT_STOCK"
    | "PRICE_CHANGED"
    | "ORDER_CREATION_FAILED";
  message: string;
  missingFields?: string[];
  order?: {
    id: string;
    orderNumber: string;
    totalAmount: string;
    orderStatus: string;
    paymentStatus: string;
    paymentInstructions: string;
    deliveryEstimate: string;
  };
}

/**
 * Retrieves the active conversation cart or initializes a new one.
 */
export async function getOrCreateCart(tenantId: string, conversationId: string) {
  let cart = await prisma.conversationCart.findUnique({
    where: { conversationId },
    include: {
      items: {
        include: {
          product: true,
          variant: true,
        },
      },
    },
  });

  if (!cart || cart.status === CartStatus.ORDERED) {
    // If cart was already ordered or doesn't exist, create an active one
    // If already ordered, remove previous unique link or create active
    if (cart && cart.status === CartStatus.ORDERED) {
      await prisma.conversationCart.update({
        where: { id: cart.id },
        data: { conversationId: `${conversationId}_prev_${Date.now()}` },
      });
    }

    cart = await prisma.conversationCart.create({
      data: {
        tenantId,
        conversationId,
        status: CartStatus.ACTIVE,
      },
      include: {
        items: {
          include: {
            product: true,
            variant: true,
          },
        },
      },
    });
  }

  return cart;
}

/**
 * Resolves a product and variant, verifies active status, validates stock availability,
 * and adds/increments the item in the conversation cart.
 */
export async function addItemToCart(
  tenantId: string,
  conversationId: string,
  input: {
    productQuery?: string;
    productId?: string;
    variantId?: string;
    variantName?: string;
    quantity?: number;
  }
): Promise<AddItemResult> {
  const quantity = Math.max(1, Math.floor(input.quantity || 1));
  const cart = await getOrCreateCart(tenantId, conversationId);

  // 1. Resolve Product
  let product = null;
  if (input.productId) {
    product = await prisma.product.findFirst({
      where: { id: input.productId, tenantId },
      include: {
        variants: { where: { isActive: true } },
        inventory: true,
      },
    });
  } else if (input.productQuery) {
    const query = input.productQuery.trim();
    const matchingProducts = await prisma.product.findMany({
      where: {
        tenantId,
        status: ProductStatus.ACTIVE,
        OR: [
          { name: { contains: query, mode: "insensitive" } },
          { slug: { contains: query, mode: "insensitive" } },
          { variants: { some: { sku: { contains: query, mode: "insensitive" } } } },
          { variants: { some: { variantName: { contains: query, mode: "insensitive" } } } },
        ],
      },
      include: {
        variants: { where: { isActive: true } },
        inventory: true,
      },
      take: 5,
    });

    if (matchingProducts.length === 0) {
      return {
        success: false,
        code: "PRODUCT_NOT_FOUND",
        message: `No active product found matching "${query}".`,
      };
    }

    if (matchingProducts.length > 1) {
      return {
        success: false,
        code: "AMBIGUOUS_PRODUCT",
        message: `Multiple products match "${query}". Please choose the exact item.`,
        candidateProducts: matchingProducts.map((p) => {
          const minPrice = p.variants.reduce(
            (min, v) => (v.price.lessThan(min) ? v.price : min),
            p.variants[0]?.price || new Prisma.Decimal(0)
          );
          return {
            id: p.id,
            name: p.name,
            category: p.category,
            startingPrice: minPrice.toString(),
            variantCount: p.variants.length,
          };
        }),
      };
    }

    product = matchingProducts[0];
  }

  if (!product) {
    return {
      success: false,
      code: "PRODUCT_NOT_FOUND",
      message: "Please specify a product to add to cart.",
    };
  }

  if (product.status !== ProductStatus.ACTIVE) {
    return {
      success: false,
      code: "PRODUCT_INACTIVE",
      message: `"${product.name}" is currently inactive and not available for purchase.`,
    };
  }

  // 2. Resolve Variant
  let resolvedVariant = null;
  const activeVariants = product.variants;

  if (input.variantId) {
    resolvedVariant = activeVariants.find((v) => v.id === input.variantId) || null;
    if (!resolvedVariant) {
      return {
        success: false,
        code: "VARIANT_NOT_FOUND",
        message: `Specified variant not found for "${product.name}".`,
      };
    }
  } else if (input.variantName) {
    const vName = input.variantName.trim().toLowerCase();
    const matched = activeVariants.filter(
      (v) =>
        v.variantName.toLowerCase() === vName ||
        v.variantName.toLowerCase().includes(vName) ||
        v.sku.toLowerCase() === vName
    );
    if (matched.length === 1) {
      resolvedVariant = matched[0];
    } else if (matched.length > 1) {
      return {
        success: false,
        code: "AMBIGUOUS_VARIANT",
        message: `Multiple options match "${input.variantName}" for "${product.name}". Please specify:`,
        candidateVariants: matched.map((v) => ({
          id: v.id,
          variantName: v.variantName,
          sku: v.sku,
          price: v.price.toString(),
          availableStock: 0,
        })),
      };
    }
  }

  // If no variant resolved yet and product has multiple variants, ask customer to pick
  if (!resolvedVariant && activeVariants.length > 1) {
    return {
      success: false,
      code: "AMBIGUOUS_VARIANT",
      message: `"${product.name}" has multiple variants. Which one would you prefer?`,
      candidateVariants: activeVariants.map((v) => ({
        id: v.id,
        variantName: v.variantName,
        sku: v.sku,
        price: v.price.toString(),
        availableStock: 0,
      })),
    };
  }

  // If exactly 1 variant exists, select it automatically
  if (!resolvedVariant && activeVariants.length === 1) {
    resolvedVariant = activeVariants[0];
  }

  // 3. Determine Authoritative Price & SKU
  let unitPrice: Prisma.Decimal;
  let sku: string;
  let variantName: string | null = null;
  let variantId: string | null = null;

  if (resolvedVariant) {
    unitPrice = resolvedVariant.price;
    sku = resolvedVariant.sku;
    variantName = resolvedVariant.variantName;
    variantId = resolvedVariant.id;
  } else {
    unitPrice = activeVariants[0]?.price || new Prisma.Decimal(0);
    sku = `${product.slug}-DEFAULT`;
  }

  // 4. Check Stock Availability
  let availableStock = 999; // Default if unmanaged
  const invRecord = variantId
    ? await prisma.inventory.findUnique({ where: { variantId } })
    : product.inventory[0];

  if (invRecord && invRecord.trackingMode === "TRACK_QUANTITY") {
    availableStock = Math.max(0, invRecord.physicalQuantity - invRecord.reservedQuantity);

    // Calculate existing quantity already in cart
    const existingCartItem = await prisma.conversationCartItem.findFirst({
      where: {
        cartId: cart.id,
        productId: product.id,
        variantId: variantId,
      },
    });

    const totalRequested = (existingCartItem ? existingCartItem.quantity : 0) + quantity;
    if (totalRequested > availableStock) {
      return {
        success: false,
        code: "INSUFFICIENT_STOCK",
        message: `Only ${availableStock} unit(s) of "${product.name}${
          variantName ? ` (${variantName})` : ""
        }" available in stock.`,
        availableQuantity: availableStock,
      };
    }
  }

  // 5. Upsert Cart Item
  const existingItem = await prisma.conversationCartItem.findFirst({
    where: {
      cartId: cart.id,
      productId: product.id,
      variantId: variantId,
    },
  });

  if (existingItem) {
    await prisma.conversationCartItem.update({
      where: { id: existingItem.id },
      data: {
        quantity: existingItem.quantity + quantity,
        unitPrice, // Keep updated to latest authoritative price
      },
    });
  } else {
    await prisma.conversationCartItem.create({
      data: {
        tenantId,
        cartId: cart.id,
        productId: product.id,
        variantId,
        productName: product.name,
        variantName,
        sku,
        quantity,
        unitPrice,
      },
    });
  }

  const summary = await getCartSummary(tenantId, conversationId);
  return {
    success: true,
    code: "SUCCESS",
    message: `Added ${quantity}x "${product.name}${
      variantName ? ` (${variantName})` : ""
    }" to cart.`,
    cart: summary,
  };
}

/**
 * Updates an item's quantity in the conversation cart.
 */
export async function updateCartItemQuantity(
  tenantId: string,
  conversationId: string,
  input: {
    itemId?: string;
    productId?: string;
    variantId?: string;
    quantity: number;
  }
): Promise<AddItemResult> {
  const cart = await getOrCreateCart(tenantId, conversationId);

  let item = null;
  if (input.itemId) {
    item = await prisma.conversationCartItem.findFirst({
      where: { id: input.itemId, cartId: cart.id },
    });
  } else if (input.productId) {
    item = await prisma.conversationCartItem.findFirst({
      where: {
        cartId: cart.id,
        productId: input.productId,
        ...(input.variantId ? { variantId: input.variantId } : {}),
      },
    });
  }

  if (!item) {
    return {
      success: false,
      code: "PRODUCT_NOT_FOUND",
      message: "Item not found in current cart.",
    };
  }

  if (input.quantity <= 0) {
    await prisma.conversationCartItem.delete({ where: { id: item.id } });
    const summary = await getCartSummary(tenantId, conversationId);
    return {
      success: true,
      code: "SUCCESS",
      message: `Removed "${item.productName}" from cart.`,
      cart: summary,
    };
  }

  // Stock check for new quantity
  if (item.variantId) {
    const inv = await prisma.inventory.findUnique({
      where: { variantId: item.variantId },
    });
    if (inv && inv.trackingMode === "TRACK_QUANTITY") {
      const avail = Math.max(0, inv.physicalQuantity - inv.reservedQuantity);
      if (input.quantity > avail) {
        return {
          success: false,
          code: "INSUFFICIENT_STOCK",
          message: `Cannot update to ${input.quantity}. Only ${avail} available in stock.`,
          availableQuantity: avail,
        };
      }
    }
  }

  await prisma.conversationCartItem.update({
    where: { id: item.id },
    data: { quantity: input.quantity },
  });

  const summary = await getCartSummary(tenantId, conversationId);
  return {
    success: true,
    code: "SUCCESS",
    message: `Updated quantity of "${item.productName}" to ${input.quantity}.`,
    cart: summary,
  };
}

/**
 * Removes an item from the conversation cart.
 */
export async function removeCartItem(
  tenantId: string,
  conversationId: string,
  input: {
    itemId?: string;
    productId?: string;
    variantId?: string;
  }
): Promise<AddItemResult> {
  const cart = await getOrCreateCart(tenantId, conversationId);

  let item = null;
  if (input.itemId) {
    item = await prisma.conversationCartItem.findFirst({
      where: { id: input.itemId, cartId: cart.id },
    });
  } else if (input.productId) {
    item = await prisma.conversationCartItem.findFirst({
      where: {
        cartId: cart.id,
        productId: input.productId,
        ...(input.variantId ? { variantId: input.variantId } : {}),
      },
    });
  }

  if (!item) {
    return {
      success: false,
      code: "PRODUCT_NOT_FOUND",
      message: "Item not found in cart.",
    };
  }

  await prisma.conversationCartItem.delete({ where: { id: item.id } });
  const summary = await getCartSummary(tenantId, conversationId);
  return {
    success: true,
    code: "SUCCESS",
    message: `Removed "${item.productName}" from cart.`,
    cart: summary,
  };
}

/**
 * Updates customer contact and delivery address information collected during conversation.
 */
export async function updateCartCustomerDetails(
  tenantId: string,
  conversationId: string,
  input: {
    name?: string;
    phone?: string;
    email?: string;
    addressLine1?: string;
    addressLine2?: string;
    city?: string;
    state?: string;
    pincode?: string;
    country?: string;
    customerNote?: string;
  }
): Promise<CartSummaryResult> {
  const cart = await getOrCreateCart(tenantId, conversationId);

  const updateData: Prisma.ConversationCartUpdateInput = {};
  if (input.name) {
    updateData.customerName = input.name.trim();
    updateData.shippingFullName = input.name.trim();
  }
  if (input.phone) {
    updateData.customerPhone = input.phone.trim();
    updateData.shippingPhone = input.phone.trim();
  }
  if (input.email) updateData.customerEmail = input.email.trim();
  if (input.addressLine1) updateData.shippingAddressLine1 = input.addressLine1.trim();
  if (input.addressLine2 !== undefined) updateData.shippingAddressLine2 = input.addressLine2?.trim() || null;
  if (input.city) updateData.shippingCity = input.city.trim();
  if (input.state) updateData.shippingState = input.state.trim();
  if (input.pincode) updateData.shippingPincode = input.pincode.trim();
  if (input.country) updateData.shippingCountry = input.country.trim();
  if (input.customerNote !== undefined) updateData.customerNote = input.customerNote?.trim() || null;

  await prisma.conversationCart.update({
    where: { id: cart.id },
    data: updateData,
  });

  return getCartSummary(tenantId, conversationId);
}

/**
 * Calculates authoritative order summary using Phase 5 backend pricing engine.
 * Never allows the LLM to invent totals.
 */
export async function getCartSummary(
  tenantId: string,
  conversationId: string
): Promise<CartSummaryResult> {
  const cart = await getOrCreateCart(tenantId, conversationId);

  const items = await prisma.conversationCartItem.findMany({
    where: { cartId: cart.id },
    orderBy: { createdAt: "asc" },
  });

  const cartItemSummaries: CartItemSummary[] = items.map((it) => ({
    id: it.id,
    productId: it.productId,
    variantId: it.variantId,
    productName: it.productName,
    variantName: it.variantName,
    sku: it.sku,
    unitPrice: it.unitPrice.toString(),
    quantity: it.quantity,
    lineTotal: it.unitPrice.mul(it.quantity).toString(),
  }));

  // Authoritative totals calculated using calculateOrderTotals
  const totals = calculateOrderTotals(
    items.map((it) => ({
      unitPrice: it.unitPrice,
      quantity: it.quantity,
    })),
    0, // Order discount
    0, // Shipping fee (free or standard)
    0  // Tax
  );

  // Missing details evaluation
  const missingFields: string[] = [];
  if (items.length === 0) {
    missingFields.push("CART_ITEMS");
  }
  if (!cart.customerName && !cart.shippingFullName) {
    missingFields.push("CUSTOMER_NAME");
  }
  if (!cart.customerPhone && !cart.shippingPhone) {
    missingFields.push("CONTACT_PHONE");
  }
  if (!cart.shippingAddressLine1) {
    missingFields.push("DELIVERY_ADDRESS");
  }
  if (!cart.shippingCity) {
    missingFields.push("CITY");
  }
  if (!cart.shippingState) {
    missingFields.push("STATE");
  }
  if (!cart.shippingPincode) {
    missingFields.push("PINCODE");
  }

  const canPlaceOrder = items.length > 0 && missingFields.length === 0 && cart.status === CartStatus.ACTIVE;

  return {
    cartId: cart.id,
    conversationId,
    status: cart.status,
    items: cartItemSummaries,
    itemCount: items.reduce((acc, it) => acc + it.quantity, 0),
    subtotal: totals.subtotal.toString(),
    discountAmount: totals.discountAmount.toString(),
    shippingAmount: totals.shippingAmount.toString(),
    taxAmount: totals.taxAmount.toString(),
    totalAmount: totals.totalAmount.toString(),
    missingFields,
    canPlaceOrder,
    customerDetails: {
      name: cart.customerName,
      phone: cart.customerPhone,
      email: cart.customerEmail,
    },
    shippingAddress: {
      fullName: cart.shippingFullName,
      phone: cart.shippingPhone,
      addressLine1: cart.shippingAddressLine1,
      addressLine2: cart.shippingAddressLine2,
      city: cart.shippingCity,
      state: cart.shippingState,
      pincode: cart.shippingPincode,
      country: cart.shippingCountry,
    },
    createdOrderId: cart.createdOrderId,
  };
}

/**
 * Places an order using the Phase 5 order creation engine.
 * Requires EXPLICIT customer confirmation.
 */
export async function confirmAndPlaceOrder(
  tenantId: string,
  conversationId: string,
  input: {
    userId?: string;
    explicitCustomerConfirmation: boolean;
  }
): Promise<ConfirmOrderResult> {
  // 1. Strict explicit confirmation gate
  if (!input.explicitCustomerConfirmation) {
    return {
      success: false,
      code: "CONFIRMATION_REQUIRED",
      message: "Explicit customer confirmation is required before an order can be created.",
    };
  }

  // 2. Fetch cart summary & validate completeness
  const summary = await getCartSummary(tenantId, conversationId);

  if (summary.items.length === 0) {
    return {
      success: false,
      code: "CART_EMPTY",
      message: "Cannot place order: Cart is empty.",
    };
  }

  if (summary.missingFields.length > 0) {
    return {
      success: false,
      code: "MISSING_DETAILS",
      message: `Please provide missing information before confirming: ${summary.missingFields.join(", ")}.`,
      missingFields: summary.missingFields,
    };
  }

  // 3. Revalidate Prices & Inventory against Live DB
  for (const item of summary.items) {
    if (item.variantId) {
      const liveVariant = await prisma.productVariant.findUnique({
        where: { id: item.variantId },
      });
      if (!liveVariant || liveVariant.tenantId !== tenantId) {
        return {
          success: false,
          code: "ORDER_CREATION_FAILED",
          message: `Product variant "${item.variantName}" is no longer available.`,
        };
      }
      if (!liveVariant.price.equals(new Prisma.Decimal(item.unitPrice))) {
        return {
          success: false,
          code: "PRICE_CHANGED",
          message: `The price for "${item.productName}" has changed from ₹${item.unitPrice} to ₹${liveVariant.price}. Please confirm with the updated price.`,
        };
      }

      // Live stock recheck
      const inv = await prisma.inventory.findUnique({
        where: { variantId: item.variantId },
      });
      if (inv && inv.trackingMode === "TRACK_QUANTITY") {
        const available = Math.max(0, inv.physicalQuantity - inv.reservedQuantity);
        if (item.quantity > available) {
          return {
            success: false,
            code: "INSUFFICIENT_STOCK",
            message: `Insufficient stock for "${item.productName}". Available: ${available}.`,
          };
        }
      }
    }
  }

  // 4. Resolve Workspace Tenant & Authorized Member
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    include: {
      memberships: {
        where: { role: { in: [TenantRole.OWNER, TenantRole.ADMIN, TenantRole.AGENT] } },
        take: 1,
      },
    },
  });

  if (!tenant) {
    return {
      success: false,
      code: "ORDER_CREATION_FAILED",
      message: "Workspace tenant not found.",
    };
  }

  const authorizedUserId = input.userId || tenant.memberships[0]?.userId;
  if (!authorizedUserId) {
    return {
      success: false,
      code: "ORDER_CREATION_FAILED",
      message: "No authorized workspace user found to process order.",
    };
  }

  // 5. Call Phase 5 Order Creation Engine
  try {
    const order = await createOrder(authorizedUserId, tenant.slug, {
      customer: {
        name: summary.customerDetails.name!,
        phone: summary.customerDetails.phone,
        email: summary.customerDetails.email,
      },
      deliveryAddress: {
        fullName: summary.shippingAddress.fullName || summary.customerDetails.name!,
        phone: summary.shippingAddress.phone || summary.customerDetails.phone!,
        addressLine1: summary.shippingAddress.addressLine1!,
        addressLine2: summary.shippingAddress.addressLine2,
        city: summary.shippingAddress.city!,
        state: summary.shippingAddress.state!,
        pincode: summary.shippingAddress.pincode!,
        country: summary.shippingAddress.country,
      },
      items: summary.items.map((it) => ({
        productId: it.productId,
        variantId: it.variantId,
        productName: it.productName,
        variantName: it.variantName,
        sku: it.sku,
        quantity: it.quantity,
        unitPrice: it.unitPrice,
        discountAmount: 0,
        allowPriceOverride: false,
      })),
      source: OrderSource.INSTAGRAM,
      orderStatus: OrderStatus.PENDING_APPROVAL,
      paymentStatus: PaymentStatus.UNPAID,
      currency: "INR",
      discountAmount: 0,
      shippingAmount: 0,
      taxAmount: 0,
      reserveStock: true,
      reservationDurationMinutes: 15,
      idempotencyKey: `ig_conv_${conversationId}_${Date.now()}`,
    });

    // 6. Update ConversationCart to ORDERED
    await prisma.conversationCart.update({
      where: { id: summary.cartId },
      data: {
        status: CartStatus.ORDERED,
        createdOrderId: order.id,
      },
    });

    // Link customer to conversation if not already linked
    if (order.customerId) {
      await prisma.conversation.update({
        where: { id: conversationId },
        data: { customerId: order.customerId },
      });
    }

    // 7. Fetch configured business policies for next steps
    const policies = await prisma.businessPolicy.findMany({
      where: { tenantId, isActive: true },
    });

    const paymentPolicy = policies.find((p) => p.policyType === "PAYMENT");
    const shippingPolicy = policies.find((p) => p.policyType === "SHIPPING");

    const paymentInstructions = paymentPolicy
      ? paymentPolicy.content
      : "Our team will share UPI / Payment details shortly. Your items have been reserved!";
    const deliveryEstimate = shippingPolicy
      ? shippingPolicy.content
      : "Standard delivery turnaround is 3-5 business days.";

    return {
      success: true,
      code: "SUCCESS",
      message: `Order #${order.orderNumber} successfully placed!`,
      order: {
        id: order.id,
        orderNumber: order.orderNumber,
        totalAmount: order.totalAmount.toString(),
        orderStatus: order.orderStatus,
        paymentStatus: order.paymentStatus,
        paymentInstructions,
        deliveryEstimate,
      },
    };
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : "Unknown error during order creation";
    return {
      success: false,
      code: "ORDER_CREATION_FAILED",
      message: `Failed to create order: ${errorMsg}`,
    };
  }
}

/**
 * Resets / clears all items from the active conversation cart.
 */
export async function clearCart(tenantId: string, conversationId: string) {
  const cart = await getOrCreateCart(tenantId, conversationId);
  await prisma.conversationCartItem.deleteMany({
    where: { cartId: cart.id },
  });
  return getCartSummary(tenantId, conversationId);
}
