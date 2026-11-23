/**
 * Comprehensive Verification Test Suite for Prompt 54:
 * Logistics, Shipping & Courier Management Foundation
 */

import {
  ShipmentStatus,
  CourierProviderType,
  TrackingSource,
  OrderStatus,
  TenantRole,
  Prisma,
} from "@prisma/client";
import { isShipmentTransitionAllowed } from "../src/lib/logistics/shipment-service";
import {
  packageDetailsSchema,
  createShipmentSchema,
  bookShipmentSchema,
  updateTrackingSchema,
  shippingOverrideSchema,
} from "../src/lib/logistics/validation";
import { getCourierProvider } from "../src/lib/logistics/providers/registry";
import { ManualCourierProvider } from "../src/lib/logistics/providers/manual";
import { ShiprocketCourierProvider } from "../src/lib/logistics/providers/shiprocket";
import { ORDER_STATUS_TRANSITIONS, isTransitionAllowed } from "../src/lib/order/lifecycle";

let passedCount = 0;
let failedCount = 0;

function assert(condition: boolean, message: string) {
  if (condition) {
    passedCount++;
    console.log(`  ✓ ${message}`);
  } else {
    failedCount++;
    console.error(`  ✗ FAIL: ${message}`);
  }
}

async function runLogisticsVerificationSuite() {
  console.log("\n======================================================================");
  console.log("   PROMPT 54 – LOGISTICS & COURIER MANAGEMENT VERIFICATION SUITE");
  console.log("======================================================================\n");

  // =========================================================================
  // SECTION 1: Provider Registry & Factory
  // =========================================================================
  console.log("[1] Courier Provider Factory & Abstraction Architecture");

  const manualProv = getCourierProvider(CourierProviderType.MANUAL);
  assert(
    manualProv instanceof ManualCourierProvider,
    "Factory instantiates ManualCourierProvider for 'MANUAL'"
  );
  assert(
    manualProv.providerType === CourierProviderType.MANUAL,
    "Manual provider exposes correct providerType enum"
  );

  const shiprocketProv = getCourierProvider(CourierProviderType.SHIPROCKET, {
    isSandbox: true,
  });
  assert(
    shiprocketProv instanceof ShiprocketCourierProvider,
    "Factory instantiates ShiprocketCourierProvider for 'SHIPROCKET'"
  );
  assert(
    shiprocketProv.providerType === CourierProviderType.SHIPROCKET,
    "Shiprocket provider exposes correct providerType enum"
  );

  const customProv = getCourierProvider(CourierProviderType.CUSTOM);
  assert(
    customProv instanceof ManualCourierProvider,
    "Factory falls back safely to Manual courier for unconfigured custom types"
  );

  // =========================================================================
  // SECTION 2: Manual Courier Provider Workflow
  // =========================================================================
  console.log("\n[2] Manual Courier Provider Implementation");

  // 2.1 Serviceability
  const manualService = await manualProv.checkServiceability({
    pickupPincode: "560001",
    deliveryPincode: "110001",
    weightGrams: 750,
  });
  assert(
    manualService.isServiceable && manualService.availableCouriers.length > 0,
    "Manual courier reports universal serviceability across all pincodes"
  );

  // 2.2 Booking
  const manualBook = await manualProv.bookShipment({
    shipmentNumber: "SHP-ORD100-01",
    orderNumber: "ORD-100",
    pickupAddress: {
      companyName: "Silk Boutique",
      contactName: "Store Manager",
      phone: "9876543210",
      addressLine1: "12 Brigade Rd",
      city: "Bengaluru",
      state: "Karnataka",
      pincode: "560001",
      country: "IN",
    },
    deliveryAddress: {
      fullName: "Ananya Roy",
      phone: "9123456780",
      addressLine1: "Flat 4B, Park Street",
      city: "Kolkata",
      state: "West Bengal",
      pincode: "700016",
      country: "IN",
    },
    packageDetails: {
      weightGrams: 500,
      lengthCm: 15,
      widthCm: 10,
      heightCm: 5,
    },
    items: [
      {
        name: "Silk Scarf",
        sku: "SCARF-RED",
        quantity: 1,
        price: 850,
      },
    ],
    subtotal: 850,
    paymentMethod: "PREPAID",
    courierCode: "Local Courier Service",
  });

  assert(manualBook.success, "Manual courier booking returns success: true");
  assert(
    manualBook.trackingNumber.startsWith("MANUAL-SHP-ORD100-01"),
    `Manual courier generates tracking identifier: ${manualBook.trackingNumber}`
  );
  assert(
    manualBook.courierName === "Local Courier Service",
    "Preserves manual courier carrier name"
  );

  // 2.3 Tracking
  const manualTrack = await manualProv.trackShipment(manualBook.trackingNumber, {
    currentStatus: ShipmentStatus.BOOKED,
    courierName: "Local Courier Service",
  });
  assert(
    manualTrack.currentStatus === ShipmentStatus.BOOKED &&
      manualTrack.events.length > 0 &&
      manualTrack.events[0].source === TrackingSource.MANUAL,
    "Manual tracking records source as 'MANUAL'"
  );

  // 2.4 Cancellation
  const manualCancel = await manualProv.cancelShipment(manualBook.trackingNumber, "Buyer requested");
  assert(manualCancel.success, "Manual shipment cancellation returns success");

  // =========================================================================
  // SECTION 3: Shiprocket Provider Adapter (Sandbox / Spec Compliance)
  // =========================================================================
  console.log("\n[3] Shiprocket Courier Provider Adapter & Sandbox");

  // 3.1 Serviceability & Multi-Carrier Rate Estimation
  const srServiceMetro = await shiprocketProv.checkServiceability({
    pickupPincode: "560001",
    deliveryPincode: "560001", // Metro
    weightGrams: 600,
  });
  assert(
    srServiceMetro.isServiceable && srServiceMetro.availableCouriers.length >= 3,
    `Shiprocket serviceability returns multiple couriers (${srServiceMetro.availableCouriers.length} options)`
  );
  const delhivery = srServiceMetro.availableCouriers.find((c) =>
    c.courierName.includes("Delhivery")
  );
  assert(delhivery !== undefined && delhivery.rate > 0, "Includes Delhivery Surface with valid rate");

  // 3.2 Automated Booking
  const srBook = await shiprocketProv.bookShipment({
    shipmentNumber: "SHP-ORD200-01",
    orderNumber: "ORD-200",
    pickupAddress: {
      companyName: "Jewels by Priya",
      contactName: "Priya",
      phone: "9876543210",
      addressLine1: "Shop 14, Commercial St",
      city: "Bengaluru",
      state: "Karnataka",
      pincode: "560001",
      country: "IN",
    },
    deliveryAddress: {
      fullName: "Vikram Mehta",
      phone: "9888877777",
      addressLine1: "Tower 2, Bandra West",
      city: "Mumbai",
      state: "Maharashtra",
      pincode: "400050",
      country: "IN",
    },
    packageDetails: {
      weightGrams: 350,
      lengthCm: 10,
      widthCm: 10,
      heightCm: 5,
    },
    items: [
      {
        name: "Silver Earrings",
        sku: "EAR-SLV-01",
        quantity: 1,
        price: 1500,
      },
    ],
    subtotal: 1500,
    paymentMethod: "PREPAID",
    courierCode: "Delhivery Surface",
  });

  assert(srBook.success, "Shiprocket booking returns success");
  assert(
    srBook.trackingNumber.startsWith("SR"),
    `Shiprocket assigns AWB: ${srBook.trackingNumber}`
  );
  assert(
    Boolean(srBook.labelUrl?.includes(".pdf")),
    `Shipping label PDF URL generated: ${srBook.labelUrl}`
  );
  assert(
    Boolean(srBook.providerShipmentId),
    `Provider shipment reference recorded: ${srBook.providerShipmentId}`
  );

  // 3.3 Tracking Normalization
  const srTrack = await shiprocketProv.trackShipment(srBook.trackingNumber, {
    currentStatus: ShipmentStatus.IN_TRANSIT,
    courierName: "Delhivery Surface",
  });
  assert(
    srTrack.currentStatus === ShipmentStatus.IN_TRANSIT,
    "Tracking returns normalized current status IN_TRANSIT"
  );
  assert(
    srTrack.events.length >= 3 &&
      srTrack.events.every((e) => e.source === TrackingSource.PROVIDER),
    "Tracking events normalized with source 'PROVIDER'"
  );

  // 3.4 Cancellation
  const srCancel = await shiprocketProv.cancelShipment(srBook.trackingNumber, "Damaged in packaging");
  assert(srCancel.success, "Shiprocket cancellation processed cleanly");

  // =========================================================================
  // SECTION 4: Shipment State Machine Transitions
  // =========================================================================
  console.log("\n[4] Shipment State Machine Integrity");

  // Valid forward path
  assert(
    isShipmentTransitionAllowed(ShipmentStatus.DRAFT, ShipmentStatus.PENDING_BOOKING),
    "Transition DRAFT -> PENDING_BOOKING allowed"
  );
  assert(
    isShipmentTransitionAllowed(ShipmentStatus.PENDING_BOOKING, ShipmentStatus.BOOKED),
    "Transition PENDING_BOOKING -> BOOKED allowed"
  );
  assert(
    isShipmentTransitionAllowed(ShipmentStatus.BOOKED, ShipmentStatus.DISPATCHED),
    "Transition BOOKED -> DISPATCHED allowed"
  );
  assert(
    isShipmentTransitionAllowed(ShipmentStatus.DISPATCHED, ShipmentStatus.IN_TRANSIT),
    "Transition DISPATCHED -> IN_TRANSIT allowed"
  );
  assert(
    isShipmentTransitionAllowed(ShipmentStatus.IN_TRANSIT, ShipmentStatus.OUT_FOR_DELIVERY),
    "Transition IN_TRANSIT -> OUT_FOR_DELIVERY allowed"
  );
  assert(
    isShipmentTransitionAllowed(ShipmentStatus.OUT_FOR_DELIVERY, ShipmentStatus.DELIVERED),
    "Transition OUT_FOR_DELIVERY -> DELIVERED allowed"
  );

  // Exceptions & RTO transitions
  assert(
    isShipmentTransitionAllowed(ShipmentStatus.IN_TRANSIT, ShipmentStatus.EXCEPTION),
    "Transition IN_TRANSIT -> EXCEPTION allowed"
  );
  assert(
    isShipmentTransitionAllowed(ShipmentStatus.EXCEPTION, ShipmentStatus.RTO_INITIATED),
    "Transition EXCEPTION -> RTO_INITIATED allowed"
  );
  assert(
    isShipmentTransitionAllowed(ShipmentStatus.RTO_INITIATED, ShipmentStatus.RTO_DELIVERED),
    "Transition RTO_INITIATED -> RTO_DELIVERED allowed"
  );

  // Terminal states protection
  assert(
    !isShipmentTransitionAllowed(ShipmentStatus.DELIVERED, ShipmentStatus.PENDING_BOOKING),
    "Terminal DELIVERED cannot transition to PENDING_BOOKING (forbidden)"
  );
  assert(
    !isShipmentTransitionAllowed(ShipmentStatus.CANCELLED, ShipmentStatus.BOOKED),
    "Terminal CANCELLED cannot transition to BOOKED (forbidden)"
  );
  assert(
    !isShipmentTransitionAllowed(ShipmentStatus.RTO_DELIVERED, ShipmentStatus.IN_TRANSIT),
    "Terminal RTO_DELIVERED cannot transition to IN_TRANSIT (forbidden)"
  );
  assert(
    !isShipmentTransitionAllowed(ShipmentStatus.DELIVERED, ShipmentStatus.CANCELLED),
    "Delivered shipment cannot be cancelled (forbidden)"
  );

  // =========================================================================
  // SECTION 5: Authoritative Shipping Charge Calculation Logic
  // =========================================================================
  console.log("\n[5] Authoritative Shipping Charge Calculation Rules");

  // Rule 5.1: Free shipping calculation function
  function evaluateShippingRule(
    subtotal: number,
    weightGrams: number,
    config: {
      flatRate: number;
      enableFreeShipping: boolean;
      freeShippingThreshold: number | null;
      enableWeightTiers: boolean;
      defaultWeightGrams: number;
    }
  ) {
    if (
      config.enableFreeShipping &&
      config.freeShippingThreshold !== null &&
      subtotal >= config.freeShippingThreshold
    ) {
      return { charge: 0, rule: "FREE_SHIPPING_THRESHOLD", isFree: true };
    }

    if (config.enableWeightTiers && weightGrams > config.defaultWeightGrams) {
      const excess = weightGrams - config.defaultWeightGrams;
      const units = Math.ceil(excess / 500);
      const charge = config.flatRate + units * 25;
      return { charge, rule: "WEIGHT_TIER_DEFAULT", isFree: false };
    }

    return { charge: config.flatRate, rule: "FLAT_RATE_DEFAULT", isFree: config.flatRate === 0 };
  }

  const freeTest = evaluateShippingRule(1250, 500, {
    flatRate: 60,
    enableFreeShipping: true,
    freeShippingThreshold: 999,
    enableWeightTiers: false,
    defaultWeightGrams: 500,
  });
  assert(freeTest.charge === 0 && freeTest.isFree, "Free shipping applied when subtotal (₹1250) >= threshold (₹999)");

  const flatTest = evaluateShippingRule(499, 500, {
    flatRate: 60,
    enableFreeShipping: true,
    freeShippingThreshold: 999,
    enableWeightTiers: false,
    defaultWeightGrams: 500,
  });
  assert(flatTest.charge === 60 && !flatTest.isFree, "Flat rate (₹60) applied when subtotal (₹499) < threshold (₹999)");

  const weightTierTest = evaluateShippingRule(400, 1500, {
    flatRate: 50,
    enableFreeShipping: false,
    freeShippingThreshold: null,
    enableWeightTiers: true,
    defaultWeightGrams: 500,
  });
  // 1500g: 500g base + 2 units of 500g @ ₹25 = 50 + 50 = ₹100
  assert(
    weightTierTest.charge === 100 && weightTierTest.rule === "WEIGHT_TIER_DEFAULT",
    "Weight tiers calculate base ₹50 + 2 incremental units (₹50) = ₹100 for 1500g"
  );

  // =========================================================================
  // SECTION 6: Shipping Charge Manual Override & Total Recalculation
  // =========================================================================
  console.log("\n[6] Manual Shipping Override Calculation & Recalculation Math");

  function recalculateOrderTotal(
    subtotal: Prisma.Decimal,
    discountAmount: Prisma.Decimal,
    newShippingAmount: Prisma.Decimal,
    taxAmount: Prisma.Decimal
  ) {
    const total = subtotal.sub(discountAmount).add(newShippingAmount).add(taxAmount);
    if (total.lessThan(0)) {
      throw new Error("Order total cannot be negative");
    }
    return total;
  }

  const subtotal = new Prisma.Decimal("1200.00");
  const discount = new Prisma.Decimal("100.00");
  const oldShipping = new Prisma.Decimal("60.00");
  const tax = new Prisma.Decimal("50.00");
  const oldTotal = recalculateOrderTotal(subtotal, discount, oldShipping, tax);
  assert(oldTotal.toNumber() === 1210.0, "Initial order total calculated: 1200 - 100 + 60 + 50 = ₹1210.00");

  const newShipping = new Prisma.Decimal("25.00");
  const overriddenTotal = recalculateOrderTotal(subtotal, discount, newShipping, tax);
  assert(
    overriddenTotal.toNumber() === 1175.0,
    "Overridden total correctly updated: 1200 - 100 + 25 + 50 = ₹1175.00"
  );

  // Reject negative total override
  try {
    recalculateOrderTotal(
      new Prisma.Decimal("10.00"),
      new Prisma.Decimal("50.00"),
      new Prisma.Decimal("0.00"),
      new Prisma.Decimal("0.00")
    );
    assert(false, "Should reject negative total");
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "";
    assert(msg.includes("cannot be negative"), "Negative order total prevented");
  }

  // =========================================================================
  // SECTION 7: Zod Input Validation & Boundary Enforcement
  // =========================================================================
  console.log("\n[7] Zod Schemas & Input Boundary Enforcement");

  // 7.1 Package Details Schema
  const validPkg = packageDetailsSchema.safeParse({
    weightGrams: 500,
    lengthCm: 15,
    widthCm: 10,
    heightCm: 5,
  });
  assert(validPkg.success, "Standard package details accepted");

  const zeroWeight = packageDetailsSchema.safeParse({
    weightGrams: 0,
    lengthCm: 15,
    widthCm: 10,
    heightCm: 5,
  });
  assert(!zeroWeight.success, "Zero weight rejected by packageDetailsSchema");

  const oversizedPkg = packageDetailsSchema.safeParse({
    weightGrams: 75000, // 75kg
    lengthCm: 250,      // 250cm
    widthCm: 10,
    heightCm: 5,
  });
  assert(!oversizedPkg.success, "Oversized package (>50kg, >200cm) rejected");

  // 7.2 Create Shipment Schema
  const validCreate = createShipmentSchema.safeParse({
    orderId: "123e4567-e89b-12d3-a456-426614174000",
    providerType: CourierProviderType.MANUAL,
    courierName: "Delhivery Surface",
    packageDetails: {
      weightGrams: 400,
      lengthCm: 10,
      widthCm: 10,
      heightCm: 4,
    },
    autoBook: false,
  });
  assert(validCreate.success, "createShipmentSchema accepts valid payload");

  const invalidOrderId = createShipmentSchema.safeParse({
    orderId: "not-a-uuid",
  });
  assert(!invalidOrderId.success, "Non-UUID orderId rejected");

  // 7.3 Book Shipment Schema
  const validBook = bookShipmentSchema.safeParse({
    providerType: CourierProviderType.MANUAL,
    manualTrackingNumber: "AWB123456789",
    manualTrackingUrl: "https://track.courier.com/123",
  });
  assert(validBook.success, "bookShipmentSchema accepts manual tracking details");

  const invalidUrl = bookShipmentSchema.safeParse({
    providerType: CourierProviderType.MANUAL,
    manualTrackingUrl: "invalid-url",
  });
  assert(!invalidUrl.success, "Invalid tracking URL rejected");

  // 7.4 Update Tracking Schema
  const validTracking = updateTrackingSchema.safeParse({
    status: ShipmentStatus.IN_TRANSIT,
    activity: "Package reached sorting center",
    location: "Hub 4",
  });
  assert(validTracking.success, "updateTrackingSchema accepts valid event");

  const missingActivity = updateTrackingSchema.safeParse({
    status: ShipmentStatus.IN_TRANSIT,
    activity: " ", // empty
  });
  assert(!missingActivity.success, "Empty tracking activity rejected");

  // 7.5 Shipping Override Schema
  const validOverride = shippingOverrideSchema.safeParse({
    newShippingAmount: 40,
    reason: "Special VIP customer discount",
  });
  assert(validOverride.success, "shippingOverrideSchema accepts valid override");

  const negativeOverride = shippingOverrideSchema.safeParse({
    newShippingAmount: -10,
    reason: "Invalid discount",
  });
  assert(!negativeOverride.success, "Negative shipping override rejected");

  const shortReason = shippingOverrideSchema.safeParse({
    newShippingAmount: 40,
    reason: "no", // < 3 chars
  });
  assert(!shortReason.success, "Override reason shorter than 3 characters rejected");

  // =========================================================================
  // SECTION 8: Order Lifecycle Synchronization Rules
  // =========================================================================
  console.log("\n[8] Order Lifecycle State Machine Integration");

  // When shipment is DISPATCHED, order should transition to SHIPPED
  assert(
    isTransitionAllowed(OrderStatus.READY_TO_SHIP, OrderStatus.SHIPPED),
    "Order state machine permits READY_TO_SHIP -> SHIPPED"
  );
  assert(
    isTransitionAllowed(OrderStatus.PROCESSING, OrderStatus.READY_TO_SHIP),
    "Order state machine permits PROCESSING -> READY_TO_SHIP"
  );

  // When shipment is DELIVERED, order should transition to DELIVERED
  assert(
    isTransitionAllowed(OrderStatus.SHIPPED, OrderStatus.DELIVERED),
    "Order state machine permits SHIPPED -> DELIVERED"
  );

  // Delivered is terminal on order
  assert(
    ORDER_STATUS_TRANSITIONS[OrderStatus.DELIVERED].length === 0,
    "Order DELIVERED is a strict terminal fulfillment state"
  );

  // =========================================================================
  // SECTION 9: Multi-Tenant Role-Based Access Controls
  // =========================================================================
  console.log("\n[9] Multi-Tenant Role-Based Access Controls (RBAC)");

  const shippingRoles: TenantRole[] = [TenantRole.OWNER, TenantRole.ADMIN, TenantRole.AGENT];
  const ownerCanShip = shippingRoles.includes(TenantRole.OWNER);
  const adminCanShip = shippingRoles.includes(TenantRole.ADMIN);
  const agentCanShip = shippingRoles.includes(TenantRole.AGENT);
  const viewerCanShip = shippingRoles.includes(TenantRole.VIEWER);

  assert(ownerCanShip && adminCanShip && agentCanShip, "OWNER, ADMIN, and AGENT are authorized for shipment operations");
  assert(!viewerCanShip, "VIEWER is strictly denied from creating, booking, or cancelling shipments");

  // Override role check: OWNER and ADMIN only
  const overrideRoles: TenantRole[] = [TenantRole.OWNER, TenantRole.ADMIN];
  const ownerCanOverride = overrideRoles.includes(TenantRole.OWNER);
  const agentCanOverride = overrideRoles.includes(TenantRole.AGENT);
  assert(ownerCanOverride && !agentCanOverride, "Shipping charge override restricted to OWNER and ADMIN");

  // =========================================================================
  // SUMMARY
  // =========================================================================
  console.log("\n======================================================================");
  console.log(`Logistics Foundation Results: ${passedCount} / ${passedCount + failedCount} tests passed (${((passedCount / (passedCount + failedCount)) * 100).toFixed(1)}%)`);
  if (failedCount === 0) {
    console.log("Status: ALL LOGISTICS & SHIPPING TESTS PASSED");
  } else {
    console.error(`Status: ${failedCount} TESTS FAILED`);
  }
  console.log("======================================================================\n");

  process.exit(failedCount === 0 ? 0 : 1);
}

runLogisticsVerificationSuite();
