/**
 * InstaPilot Shipment Management & Lifecycle Service
 * Coordinates shipment creation, courier booking, tracking events, and order status sync.
 */

import { prisma } from "@/lib/prisma";
import { assertTenantAccess } from "@/lib/tenant/context";
import {
  CourierProviderType,
  OrderStatus,
  Prisma,
  ShipmentStatus,
  TenantRole,
  TrackingSource,
} from "@prisma/client";
import {
  CreateShipmentInput,
  createShipmentSchema,
  BookShipmentInput,
  bookShipmentSchema,
  UpdateTrackingInput,
  updateTrackingSchema,
  CancelShipmentInput,
  cancelShipmentSchema,
} from "./validation";
import { getCourierProvider } from "./providers/registry";
import {
  CourierBookingRequest,
  DeliveryAddressSnapshot,
  PickupAddressSnapshot,
} from "./types";
import { transitionOrderStatus } from "@/lib/order/lifecycle";

export class ShipmentNotFoundError extends Error {
  statusCode = 404;
  constructor(message = "Shipment not found in this workspace") {
    super(message);
    this.name = "ShipmentNotFoundError";
  }
}

export class ShipmentStateError extends Error {
  statusCode = 400;
  constructor(message: string, public code = "SHIPMENT_STATE_ERROR") {
    super(message);
    this.name = "ShipmentStateError";
  }
}

export class ShipmentAuthorizationError extends Error {
  statusCode = 403;
  constructor(message = "Insufficient permissions for shipment operation") {
    super(message);
    this.name = "ShipmentAuthorizationError";
  }
}

/**
 * Valid shipment state transition map
 */
export const SHIPMENT_STATUS_TRANSITIONS: Record<ShipmentStatus, ShipmentStatus[]> = {
  DRAFT: [ShipmentStatus.PENDING_BOOKING, ShipmentStatus.CANCELLED],
  PENDING_BOOKING: [
    ShipmentStatus.BOOKED,
    ShipmentStatus.BOOKING_FAILED,
    ShipmentStatus.CANCELLED,
  ],
  BOOKING_FAILED: [
    ShipmentStatus.PENDING_BOOKING,
    ShipmentStatus.BOOKED,
    ShipmentStatus.CANCELLED,
  ],
  BOOKED: [
    ShipmentStatus.MANIFESTED,
    ShipmentStatus.DISPATCHED,
    ShipmentStatus.IN_TRANSIT,
    ShipmentStatus.CANCELLED,
  ],
  MANIFESTED: [
    ShipmentStatus.DISPATCHED,
    ShipmentStatus.IN_TRANSIT,
    ShipmentStatus.CANCELLED,
  ],
  DISPATCHED: [
    ShipmentStatus.IN_TRANSIT,
    ShipmentStatus.OUT_FOR_DELIVERY,
    ShipmentStatus.DELIVERED,
    ShipmentStatus.EXCEPTION,
    ShipmentStatus.RTO_INITIATED,
  ],
  IN_TRANSIT: [
    ShipmentStatus.OUT_FOR_DELIVERY,
    ShipmentStatus.DELIVERED,
    ShipmentStatus.EXCEPTION,
    ShipmentStatus.RTO_INITIATED,
  ],
  OUT_FOR_DELIVERY: [
    ShipmentStatus.DELIVERED,
    ShipmentStatus.EXCEPTION,
    ShipmentStatus.RTO_INITIATED,
  ],
  EXCEPTION: [
    ShipmentStatus.IN_TRANSIT,
    ShipmentStatus.OUT_FOR_DELIVERY,
    ShipmentStatus.DELIVERED,
    ShipmentStatus.RTO_INITIATED,
  ],
  RTO_INITIATED: [ShipmentStatus.RTO_DELIVERED],
  DELIVERED: [], // Terminal
  CANCELLED: [], // Terminal
  RTO_DELIVERED: [], // Terminal
};

export function isShipmentTransitionAllowed(
  fromStatus: ShipmentStatus,
  toStatus: ShipmentStatus
): boolean {
  if (fromStatus === toStatus) return true;
  const allowed = SHIPMENT_STATUS_TRANSITIONS[fromStatus];
  return allowed ? allowed.includes(toStatus) : false;
}

/**
 * Creates a new shipment for an approved / processing / ready order.
 */
export async function createShipment(
  userId: string,
  tenantSlug: string,
  input: CreateShipmentInput
) {
  const validated = createShipmentSchema.parse(input);
  const context = await assertTenantAccess(userId, tenantSlug, [
    TenantRole.OWNER,
    TenantRole.ADMIN,
    TenantRole.AGENT,
  ]);

  return await prisma.$transaction(async (tx) => {
    // 1. Fetch Order and verify tenant ownership
    const order = await tx.order.findUnique({
      where: { id: validated.orderId },
      include: {
        items: true,
        customer: true,
        shipments: { select: { id: true, shipmentNumber: true } },
      },
    });

    if (!order || order.tenantId !== context.tenantId) {
      throw new ShipmentNotFoundError("Order not found in this workspace");
    }

    // Verify order is in an eligible fulfillment state
    const eligibleStatuses: OrderStatus[] = [
      OrderStatus.APPROVED,
      OrderStatus.PROCESSING,
      OrderStatus.READY_TO_SHIP,
    ];
    if (!eligibleStatuses.includes(order.orderStatus)) {
      throw new ShipmentStateError(
        `Cannot create shipment for order '${order.orderNumber}' in status '${order.orderStatus}'. Order must be APPROVED, PROCESSING, or READY_TO_SHIP.`
      );
    }

    // 2. Fetch or initialize Shipping Configuration
    let shippingConfig = await tx.shippingConfiguration.findUnique({
      where: { tenantId: context.tenantId },
    });

    if (!shippingConfig) {
      shippingConfig = await tx.shippingConfiguration.create({
        data: {
          tenantId: context.tenantId,
        },
      });
    }

    // 3. Resolve Items to Ship
    const itemsToShip: Array<{
      orderItemId: string;
      productName: string;
      sku: string;
      quantity: number;
      price: Prisma.Decimal;
    }> = [];

    if (validated.items && validated.items.length > 0) {
      for (const itemInput of validated.items) {
        const orderItem = order.items.find((i) => i.id === itemInput.orderItemId);
        if (!orderItem) {
          throw new ShipmentStateError(
            `Order item '${itemInput.orderItemId}' does not belong to order '${order.orderNumber}'`
          );
        }
        if (itemInput.quantity > orderItem.quantity) {
          throw new ShipmentStateError(
            `Quantity to ship (${itemInput.quantity}) exceeds order item quantity (${orderItem.quantity}) for SKU '${orderItem.skuSnapshot}'`
          );
        }
        itemsToShip.push({
          orderItemId: orderItem.id,
          productName: orderItem.productNameSnapshot,
          sku: orderItem.skuSnapshot,
          quantity: itemInput.quantity,
          price: orderItem.unitPrice,
        });
      }
    } else {
      // Default: ship all order items
      for (const orderItem of order.items) {
        itemsToShip.push({
          orderItemId: orderItem.id,
          productName: orderItem.productNameSnapshot,
          sku: orderItem.skuSnapshot,
          quantity: orderItem.quantity,
          price: orderItem.unitPrice,
        });
      }
    }

    // 4. Generate unique Shipment Number
    const existingCount = order.shipments.length;
    const cleanOrderNum = order.orderNumber.replace(/[^A-Za-z0-9]/g, "");
    const shipmentNumber = `SHP-${cleanOrderNum}-${String(existingCount + 1).padStart(2, "0")}`;

    // 5. Pickup Address Resolution
    const pickupDetails: Prisma.InputJsonValue =
      (validated.pickupDetails as unknown as Prisma.InputJsonValue) ||
      (shippingConfig.pickupAddress as Prisma.InputJsonValue) || {
        companyName: context.tenant.name,
        contactName: "Store Manager",
        phone: order.customer?.phone || "9999999999",
        addressLine1: "Warehouse / Storefront",
        city: "Bengaluru",
        state: "Karnataka",
        pincode: "560001",
        country: "IN",
      };

    // 6. Create Shipment Record
    const shipment = await tx.shipment.create({
      data: {
        tenantId: context.tenantId,
        shipmentNumber,
        orderId: order.id,
        providerType: validated.providerType,
        providerCourierName: validated.courierName || null,
        status: ShipmentStatus.PENDING_BOOKING,
        source: TrackingSource.MANUAL,
        shippingCharge: new Prisma.Decimal(
          (validated.shippingCharge ?? order.shippingAmount.toNumber()).toString()
        ),
        weightGrams: validated.packageDetails.weightGrams,
        lengthCm: validated.packageDetails.lengthCm,
        widthCm: validated.packageDetails.widthCm,
        heightCm: validated.packageDetails.heightCm,
        volumetricWeightGrams: Math.round(
          (validated.packageDetails.lengthCm *
            validated.packageDetails.widthCm *
            validated.packageDetails.heightCm) /
            5
        ),
        pickupDetails,
        deliveryAddressSnapshot: order.deliveryAddressSnapshot as Prisma.InputJsonValue,
        orderSnapshot: {
          orderNumber: order.orderNumber,
          totalAmount: order.totalAmount.toString(),
          paymentStatus: order.paymentStatus,
          itemCount: itemsToShip.length,
        },
        items: {
          create: itemsToShip.map((item) => ({
            tenantId: context.tenantId,
            orderItemId: item.orderItemId,
            productNameSnapshot: item.productName,
            skuSnapshot: item.sku,
            quantity: item.quantity,
            priceSnapshot: item.price,
          })),
        },
        trackingEvents: {
          create: {
            tenantId: context.tenantId,
            status: ShipmentStatus.PENDING_BOOKING,
            activity: "Shipment created and package details prepared",
            source: TrackingSource.MANUAL,
            performedBy: userId,
          },
        },
      },
      include: {
        items: true,
        trackingEvents: true,
      },
    });

    return shipment;
  });
}

/**
 * Books shipment with the courier provider (Manual or Shiprocket)
 */
export async function bookShipment(
  userId: string,
  tenantSlug: string,
  shipmentId: string,
  input: BookShipmentInput
) {
  const validated = bookShipmentSchema.parse(input);
  const context = await assertTenantAccess(userId, tenantSlug, [
    TenantRole.OWNER,
    TenantRole.ADMIN,
    TenantRole.AGENT,
  ]);

  const shipment = await prisma.shipment.findUnique({
    where: { id: shipmentId },
    include: {
      order: {
        include: { customer: true },
      },
      items: true,
    },
  });

  if (!shipment || shipment.tenantId !== context.tenantId) {
    throw new ShipmentNotFoundError("Shipment not found in this workspace");
  }

  // Prevent duplicate booking
  const nonBookableStatuses: ShipmentStatus[] = [
    ShipmentStatus.BOOKED,
    ShipmentStatus.MANIFESTED,
    ShipmentStatus.DISPATCHED,
    ShipmentStatus.IN_TRANSIT,
    ShipmentStatus.OUT_FOR_DELIVERY,
    ShipmentStatus.DELIVERED,
  ];
  if (nonBookableStatuses.includes(shipment.status)) {
    throw new ShipmentStateError(
      `Shipment '${shipment.shipmentNumber}' is already booked with tracking number '${shipment.trackingNumber}'`
    );
  }

  // Fetch tenant shipping configuration for credentials
  const shippingConfig = await prisma.shippingConfiguration.findUnique({
    where: { tenantId: context.tenantId },
  });

  const provider = getCourierProvider(validated.providerType, {
    email: shippingConfig?.shiprocketEmail,
    password: shippingConfig?.shiprocketPassword,
    token: shippingConfig?.shiprocketToken,
    tokenExpiry: shippingConfig?.shiprocketTokenExpiry,
    isSandbox: shippingConfig?.isSandbox ?? true,
  });

  const deliveryAddress = shipment.deliveryAddressSnapshot as unknown as DeliveryAddressSnapshot;
  const pickupAddress = (shipment.pickupDetails as unknown as PickupAddressSnapshot) || {
    companyName: context.tenant.name,
    contactName: "Store Manager",
    phone: "9999999999",
    addressLine1: "Store Warehouse",
    city: "Bengaluru",
    state: "Karnataka",
    pincode: "560001",
    country: "IN",
  };

  const bookingRequest: CourierBookingRequest = {
    shipmentNumber: shipment.shipmentNumber,
    orderNumber: shipment.order.orderNumber,
    pickupAddress,
    deliveryAddress,
    packageDetails: {
      weightGrams: shipment.weightGrams,
      lengthCm: shipment.lengthCm,
      widthCm: shipment.widthCm,
      heightCm: shipment.heightCm,
    },
    items: shipment.items.map((i) => ({
      name: i.productNameSnapshot,
      sku: i.skuSnapshot,
      quantity: i.quantity,
      price: i.priceSnapshot.toNumber(),
    })),
    subtotal: shipment.order.subtotal.toNumber(),
    paymentMethod: shipment.order.paymentStatus === "PAID" ? "PREPAID" : "COD",
    courierCode: validated.courierCode || validated.courierName,
    notes: validated.notes,
  };

  try {
    let bookingResult;

    if (validated.providerType === CourierProviderType.MANUAL) {
      const trackingNumber =
        validated.manualTrackingNumber ||
        `MANUAL-${shipment.shipmentNumber}-${Date.now().toString().slice(-6)}`;

      bookingResult = {
        success: true,
        trackingNumber,
        courierName: validated.courierName || "Manual Courier",
        providerShipmentId: `MANUAL_${shipment.id}`,
        labelUrl: validated.manualTrackingUrl || null,
        rateCharged: validated.shippingCharge ?? shipment.shippingCharge.toNumber(),
        rawResponse: { mode: "MANUAL", bookedBy: userId },
      };
    } else {
      bookingResult = await provider.bookShipment(bookingRequest);
    }

    if (!bookingResult.success) {
      // Mark as booking failed without corrupting the order
      await prisma.shipment.update({
        where: { id: shipmentId },
        data: {
          status: ShipmentStatus.BOOKING_FAILED,
          failureReason: bookingResult.error || "Courier booking failed",
          trackingEvents: {
            create: {
              tenantId: context.tenantId,
              status: ShipmentStatus.BOOKING_FAILED,
              activity: `Booking failed: ${bookingResult.error || "Unknown provider error"}`,
              source:
                validated.providerType === CourierProviderType.MANUAL
                  ? TrackingSource.MANUAL
                  : TrackingSource.PROVIDER,
              performedBy: userId,
            },
          },
        },
      });

      throw new ShipmentStateError(
        `Courier booking failed: ${bookingResult.error || "Unknown error"}`
      );
    }

    // Booking succeeded: Update shipment & log tracking event
    const updatedShipment = await prisma.shipment.update({
      where: { id: shipmentId },
      data: {
        status: ShipmentStatus.BOOKED,
        providerType: validated.providerType,
        providerCourierName: bookingResult.courierName,
        providerShipmentId: bookingResult.providerShipmentId || null,
        providerOrderId: bookingResult.providerOrderId || null,
        trackingNumber: bookingResult.trackingNumber,
        trackingUrl: validated.manualTrackingUrl || null,
        labelUrl: bookingResult.labelUrl || null,
        manifestUrl: bookingResult.manifestUrl || null,
        bookedAt: new Date(),
        failureReason: null,
        shippingCharge: new Prisma.Decimal(
          (bookingResult.rateCharged ?? shipment.shippingCharge.toNumber()).toString()
        ),
        trackingEvents: {
          create: {
            tenantId: context.tenantId,
            status: ShipmentStatus.BOOKED,
            activity: `Booked with ${bookingResult.courierName}. AWB: ${bookingResult.trackingNumber}`,
            source:
              validated.providerType === CourierProviderType.MANUAL
                ? TrackingSource.MANUAL
                : TrackingSource.PROVIDER,
            performedBy: userId,
          },
        },
      },
      include: {
        items: true,
        trackingEvents: { orderBy: { eventTimestamp: "desc" } },
      },
    });

    return updatedShipment;
  } catch (error: unknown) {
    if (error instanceof ShipmentStateError) throw error;
    const errorMessage = error instanceof Error ? error.message : "Courier booking exception";

    await prisma.shipment.update({
      where: { id: shipmentId },
      data: {
        status: ShipmentStatus.BOOKING_FAILED,
        failureReason: errorMessage,
        trackingEvents: {
          create: {
            tenantId: context.tenantId,
            status: ShipmentStatus.BOOKING_FAILED,
            activity: `Booking error: ${errorMessage}`,
            source: TrackingSource.PROVIDER,
            performedBy: userId,
          },
        },
      },
    });

    throw new ShipmentStateError(`Courier booking failed: ${errorMessage}`);
  }
}

/**
 * Updates shipment tracking status and synchronizes with order lifecycle.
 */
export async function updateTrackingStatus(
  userId: string,
  tenantSlug: string,
  shipmentId: string,
  input: UpdateTrackingInput
) {
  const validated = updateTrackingSchema.parse(input);
  const context = await assertTenantAccess(userId, tenantSlug, [
    TenantRole.OWNER,
    TenantRole.ADMIN,
    TenantRole.AGENT,
  ]);

  const shipment = await prisma.shipment.findUnique({
    where: { id: shipmentId },
    include: {
      order: {
        include: {
          items: true,
          shipments: { include: { items: true } },
        },
      },
    },
  });

  if (!shipment || shipment.tenantId !== context.tenantId) {
    throw new ShipmentNotFoundError("Shipment not found in this workspace");
  }

  // Validate state transition
  if (!isShipmentTransitionAllowed(shipment.status, validated.status)) {
    throw new ShipmentStateError(
      `Invalid shipment status transition from '${shipment.status}' to '${validated.status}'`
    );
  }

  const eventTimestamp = validated.eventTimestamp
    ? new Date(validated.eventTimestamp)
    : new Date();

  // Update shipment timestamps based on target status
  const updateData: Prisma.ShipmentUpdateInput = {
    status: validated.status,
    ...(validated.trackingNumber ? { trackingNumber: validated.trackingNumber } : {}),
    ...(validated.trackingUrl ? { trackingUrl: validated.trackingUrl } : {}),
    trackingEvents: {
      create: {
        tenantId: context.tenantId,
        status: validated.status,
        activity: validated.activity,
        location: validated.location || null,
        source: TrackingSource.MANUAL,
        eventTimestamp,
        performedBy: userId,
      },
    },
  };

  if (validated.status === ShipmentStatus.DISPATCHED && !shipment.dispatchedAt) {
    updateData.dispatchedAt = eventTimestamp;
  }
  if (validated.status === ShipmentStatus.DELIVERED && !shipment.deliveredAt) {
    updateData.deliveredAt = eventTimestamp;
  }

  const updatedShipment = await prisma.shipment.update({
    where: { id: shipmentId },
    data: updateData,
    include: {
      items: true,
      trackingEvents: { orderBy: { eventTimestamp: "desc" } },
    },
  });

  // =========================================================================
  // Order Status Synchronization
  // =========================================================================
  const order = shipment.order;

  // 1. When shipment is dispatched / in-transit, move order to SHIPPED if currently READY_TO_SHIP or PROCESSING
  if (
    ([ShipmentStatus.DISPATCHED, ShipmentStatus.IN_TRANSIT] as ShipmentStatus[]).includes(validated.status) &&
    ([OrderStatus.PROCESSING, OrderStatus.READY_TO_SHIP] as OrderStatus[]).includes(order.orderStatus)
  ) {
    try {
      // If order is PROCESSING, transition to READY_TO_SHIP first, then SHIPPED
      if (order.orderStatus === OrderStatus.PROCESSING) {
        await transitionOrderStatus(
          userId,
          tenantSlug,
          order.id,
          OrderStatus.READY_TO_SHIP,
          { note: `Order ready for shipment ${shipment.shipmentNumber}` }
        );
      }
      await transitionOrderStatus(
        userId,
        tenantSlug,
        order.id,
        OrderStatus.SHIPPED,
        {
          trackingNumber: updatedShipment.trackingNumber || undefined,
          courier: updatedShipment.providerCourierName || undefined,
          note: `Shipment ${shipment.shipmentNumber} dispatched`,
        }
      );
    } catch (e) {
      // Non-fatal if state transition rules prevent direct step
      console.warn("Order status sync warning (SHIPPED):", e);
    }
  }

  // 2. When shipment is DELIVERED, evaluate if entire order is delivered
  if (validated.status === ShipmentStatus.DELIVERED && order.orderStatus === OrderStatus.SHIPPED) {
    const allShipments = order.shipments;
    // Check if every shipment of this order is delivered
    const otherShipments = allShipments.filter((s) => s.id !== shipment.id);
    const allOtherDelivered = otherShipments.every(
      (s) => s.status === ShipmentStatus.DELIVERED
    );

    if (allOtherDelivered) {
      try {
        await transitionOrderStatus(
          userId,
          tenantSlug,
          order.id,
          OrderStatus.DELIVERED,
          {
            trackingNumber: updatedShipment.trackingNumber || undefined,
            note: `All shipments delivered. Final delivery on ${shipment.shipmentNumber}.`,
          }
        );
      } catch (e) {
        console.warn("Order status sync warning (DELIVERED):", e);
      }
    }
  }

  return updatedShipment;
}

/**
 * Cancels a shipment if not already delivered or terminal.
 */
export async function cancelShipment(
  userId: string,
  tenantSlug: string,
  shipmentId: string,
  input: CancelShipmentInput
) {
  const validated = cancelShipmentSchema.parse(input);
  const context = await assertTenantAccess(userId, tenantSlug, [
    TenantRole.OWNER,
    TenantRole.ADMIN,
  ]);

  const shipment = await prisma.shipment.findUnique({
    where: { id: shipmentId },
  });

  if (!shipment || shipment.tenantId !== context.tenantId) {
    throw new ShipmentNotFoundError("Shipment not found in this workspace");
  }

  const uncancelableStatuses: ShipmentStatus[] = [
    ShipmentStatus.DELIVERED,
    ShipmentStatus.CANCELLED,
    ShipmentStatus.RTO_DELIVERED,
  ];
  if (uncancelableStatuses.includes(shipment.status)) {
    throw new ShipmentStateError(
      `Cannot cancel shipment '${shipment.shipmentNumber}' in status '${shipment.status}'`
    );
  }

  // Call provider cancellation if integrated
  if (
    shipment.providerType === CourierProviderType.SHIPROCKET &&
    shipment.trackingNumber
  ) {
    try {
      const provider = getCourierProvider(CourierProviderType.SHIPROCKET);
      await provider.cancelShipment(shipment.trackingNumber, validated.reason);
    } catch (e) {
      console.warn("Provider cancellation notice:", e);
    }
  }

  return await prisma.shipment.update({
    where: { id: shipmentId },
    data: {
      status: ShipmentStatus.CANCELLED,
      cancellationReason: validated.reason,
      cancelledAt: new Date(),
      trackingEvents: {
        create: {
          tenantId: context.tenantId,
          status: ShipmentStatus.CANCELLED,
          activity: `Shipment cancelled. Reason: ${validated.reason}`,
          source: TrackingSource.MANUAL,
          performedBy: userId,
        },
      },
    },
    include: {
      items: true,
      trackingEvents: { orderBy: { eventTimestamp: "desc" } },
    },
  });
}

/**
 * List shipments with filtering and pagination
 */
export async function listShipments(
  userId: string,
  tenantSlug: string,
  filters: {
    status?: ShipmentStatus;
    orderId?: string;
    search?: string;
    limit?: number;
    offset?: number;
  } = {}
) {
  const context = await assertTenantAccess(userId, tenantSlug);

  const where: Prisma.ShipmentWhereInput = {
    tenantId: context.tenantId,
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.orderId ? { orderId: filters.orderId } : {}),
    ...(filters.search
      ? {
          OR: [
            { shipmentNumber: { contains: filters.search, mode: "insensitive" } },
            { trackingNumber: { contains: filters.search, mode: "insensitive" } },
            { providerCourierName: { contains: filters.search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [total, shipments] = await Promise.all([
    prisma.shipment.count({ where }),
    prisma.shipment.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: filters.limit ?? 25,
      skip: filters.offset ?? 0,
      include: {
        order: {
          select: {
            id: true,
            orderNumber: true,
            orderStatus: true,
            paymentStatus: true,
            totalAmount: true,
            customer: {
              select: {
                id: true,
                name: true,
                phone: true,
              },
            },
          },
        },
        items: true,
        trackingEvents: {
          take: 1,
          orderBy: { eventTimestamp: "desc" },
        },
      },
    }),
  ]);

  return {
    shipments,
    total,
    limit: filters.limit ?? 25,
    offset: filters.offset ?? 0,
  };
}

/**
 * Get shipment details
 */
export async function getShipment(
  userId: string,
  tenantSlug: string,
  shipmentId: string
) {
  const context = await assertTenantAccess(userId, tenantSlug);

  const shipment = await prisma.shipment.findUnique({
    where: { id: shipmentId },
    include: {
      order: {
        include: {
          customer: true,
          items: true,
        },
      },
      items: true,
      trackingEvents: {
        orderBy: { eventTimestamp: "desc" },
      },
    },
  });

  if (!shipment || shipment.tenantId !== context.tenantId) {
    throw new ShipmentNotFoundError("Shipment not found in this workspace");
  }

  return shipment;
}
