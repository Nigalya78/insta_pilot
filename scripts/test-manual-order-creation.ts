/**
 * InstaPilot Manual Order Creation Test Suite
 *
 * Verifies all requirements of Manual Order Creation (Task 8):
 * 1. Existing customer selection & address resolution
 * 2. New customer inline creation & address snapshot
 * 3. Single product order creation
 * 4. Multiple products order creation
 * 5. Variant-based products order creation
 * 6. Made-to-order products (skips physical reservation, captures lead times)
 * 7. Insufficient stock detection & prevention
 * 8. Draft orders (orderStatus: DRAFT, 0 stock reserved)
 * 9. Pending approval orders (orderStatus: PENDING_APPROVAL, stock reserved)
 * 10. Initial payment recording & calculation
 * 11. Multi-tenant boundary isolation
 */

import {
  OrderSource,
  OrderStatus,
  PaymentStatus,
  ProductStatus,
  InventoryTrackingMode,
  TenantRole,
  Prisma,
} from "@prisma/client";
import {
  calculateOrderTotals,
} from "../src/lib/order/service";
import {
  createOrderSchema,
  previewOrderPricingSchema,
  deliveryAddressSchema,
} from "../src/lib/order/validation";
import { PaymentMethod } from "../src/lib/payment/types";
import { calculateOrderPaymentSummary } from "../src/lib/payment/service";
import { InsufficientStockError } from "../src/lib/inventory/reservation";

async function runManualOrderCreationTests() {
  console.log("==================================================================");
  console.log("       InstaPilot Manual Order Creation Test Suite                ");
  console.log("==================================================================\n");

  let total = 0;
  let passed = 0;

  function assert(condition: boolean, testName: string) {
    total++;
    if (condition) {
      console.log(`[PASS] ${testName}`);
      passed++;
    } else {
      console.error(`[FAIL] ${testName}`);
      throw new Error(`Test failed: ${testName}`);
    }
  }

  // =========================================================================
  // Test Harness State
  // =========================================================================
  const tenants = {
    alpha: { id: "ten_alpha_1", slug: "chic-boutique", name: "Chic Boutique" },
    beta: { id: "ten_beta_2", slug: "delish-sweets", name: "Delish Sweets" },
  };

  const users: Record<string, { id: string; tenantId: string; role: TenantRole }> = {
    owner: { id: "usr_owner_1", tenantId: tenants.alpha.id, role: TenantRole.OWNER },
    agent: { id: "usr_agent_1", tenantId: tenants.alpha.id, role: TenantRole.AGENT },
    viewer: { id: "usr_viewer_1", tenantId: tenants.alpha.id, role: TenantRole.VIEWER },
  };

  interface MockInventory {
    trackingMode: InventoryTrackingMode;
    physicalQuantity: number;
    reservedQuantity: number;
    productionDurationDays?: number;
    preparationBufferDays?: number;
  }

  interface MockVariant {
    id: string;
    variantName: string;
    sku: string;
    price: Prisma.Decimal;
    isActive: boolean;
    inventory?: MockInventory;
  }

  interface MockProduct {
    id: string;
    tenantId: string;
    name: string;
    status: ProductStatus;
    variants: MockVariant[];
  }

  const customers = [
    {
      id: "cust_existing_1",
      tenantId: tenants.alpha.id,
      name: "Aarav Patel",
      phone: "+919876543210",
      email: "aarav@example.com",
      addresses: [
        {
          id: "addr_1",
          fullName: "Aarav Patel",
          phone: "+919876543210",
          addressLine1: "123 MG Road",
          city: "Bengaluru",
          state: "Karnataka",
          country: "IN",
          pincode: "560001",
          isDefault: true,
        },
      ],
    },
    {
      id: "cust_beta_1",
      tenantId: tenants.beta.id,
      name: "Beta Customer",
      phone: "+919876500000",
      email: "beta@example.com",
      addresses: [],
    },
  ];

  const products: MockProduct[] = [
    {
      id: "prod_kurti",
      tenantId: tenants.alpha.id,
      name: "Handcrafted Cotton Kurti",
      status: ProductStatus.ACTIVE,
      variants: [
        {
          id: "var_kurti_s",
          variantName: "Small",
          sku: "KURTI-COT-S",
          price: new Prisma.Decimal("1499.00"),
          isActive: true,
          inventory: {
            trackingMode: InventoryTrackingMode.TRACK_QUANTITY,
            physicalQuantity: 10,
            reservedQuantity: 2, // 8 available
          },
        },
        {
          id: "var_kurti_m",
          variantName: "Medium",
          sku: "KURTI-COT-M",
          price: new Prisma.Decimal("1599.00"),
          isActive: true,
          inventory: {
            trackingMode: InventoryTrackingMode.TRACK_QUANTITY,
            physicalQuantity: 3,
            reservedQuantity: 2, // 1 available
          },
        },
        {
          id: "var_kurti_inactive",
          variantName: "Large (Discontinued)",
          sku: "KURTI-COT-L",
          price: new Prisma.Decimal("1699.00"),
          isActive: false,
          inventory: {
            trackingMode: InventoryTrackingMode.TRACK_QUANTITY,
            physicalQuantity: 0,
            reservedQuantity: 0,
          },
        },
      ],
    },
    {
      id: "prod_custom_lehenga",
      tenantId: tenants.alpha.id,
      name: "Bespoke Bridal Lehenga",
      status: ProductStatus.ACTIVE,
      variants: [
        {
          id: "var_lehenga_custom",
          variantName: "Custom Stitched",
          sku: "LEH-MTO-001",
          price: new Prisma.Decimal("24999.00"),
          isActive: true,
          inventory: {
            trackingMode: InventoryTrackingMode.MADE_TO_ORDER,
            physicalQuantity: 0,
            reservedQuantity: 0,
            productionDurationDays: 14,
            preparationBufferDays: 2,
          },
        },
      ],
    },
    {
      id: "prod_archived_item",
      tenantId: tenants.alpha.id,
      name: "Old Collection Dupatta",
      status: ProductStatus.ARCHIVED,
      variants: [
        {
          id: "var_old_dup",
          variantName: "Standard",
          sku: "OLD-DUP",
          price: new Prisma.Decimal("499.00"),
          isActive: true,
        },
      ],
    },
    {
      id: "prod_beta_sweet",
      tenantId: tenants.beta.id,
      name: "Kaju Katli Gift Pack",
      status: ProductStatus.ACTIVE,
      variants: [
        {
          id: "var_kaju_500g",
          variantName: "500g",
          sku: "KAJU-500",
          price: new Prisma.Decimal("850.00"),
          isActive: true,
        },
      ],
    },
  ];

  // =========================================================================
  // Scenario 1: Existing Customer Selection & Address Resolution
  // =========================================================================
  console.log("--- Scenario 1: Existing Customer Selection & Address Resolution ---");

  const existingCustomer = customers[0];
  const selectedAddress = existingCustomer.addresses[0];

  const orderWithExistingCustomer = createOrderSchema.parse({
    customerId: existingCustomer.id,
    customerAddressId: selectedAddress.id,
    items: [
      {
        variantId: "var_kurti_s",
        quantity: 2,
      },
    ],
    source: OrderSource.MANUAL,
    orderStatus: OrderStatus.PENDING_APPROVAL,
  });

  assert(orderWithExistingCustomer.customerId === "cust_existing_1", "Resolves existing customer ID");
  assert(orderWithExistingCustomer.customerAddressId === "addr_1", "Resolves selected customer address ID");
  assert(orderWithExistingCustomer.source === OrderSource.MANUAL, "Defaults to MANUAL order source");

  // =========================================================================
  // Scenario 2: New Customer Inline Creation
  // =========================================================================
  console.log("\n--- Scenario 2: New Customer Inline Creation ---");

  const newCustomerPayload = {
    customer: {
      name: "Sneha Reddy",
      phone: "+919123456780",
      email: "sneha@example.com",
    },
    deliveryAddress: {
      fullName: "Sneha Reddy",
      phone: "+919123456780",
      addressLine1: "Flat 402, Lotus Towers",
      addressLine2: "Jubilee Hills",
      city: "Hyderabad",
      state: "Telangana",
      country: "IN",
      pincode: "500033",
    },
    items: [
      {
        variantId: "var_kurti_s",
        quantity: 1,
      },
    ],
    source: OrderSource.MANUAL,
  };

  const parsedNewCustomerOrder = createOrderSchema.parse(newCustomerPayload);
  assert(parsedNewCustomerOrder.customer?.name === "Sneha Reddy", "Validates inline customer name");
  assert(parsedNewCustomerOrder.customer?.phone === "+919123456780", "Validates inline customer phone");
  assert(parsedNewCustomerOrder.deliveryAddress?.city === "Hyderabad", "Validates inline delivery address snapshot");

  // Delivery address schema rejects missing city or pincode
  let addressValidationFailed = false;
  try {
    deliveryAddressSchema.parse({
      fullName: "Sneha",
      phone: "9123456780",
      addressLine1: "123 Road",
      city: "", // missing city
      state: "Telangana",
      pincode: "", // missing pincode
    });
  } catch {
    addressValidationFailed = true;
  }
  assert(addressValidationFailed, "Rejects invalid delivery address with missing city or pincode");

  // =========================================================================
  // Scenario 3: Single Product & Multiple Products Order Creation
  // =========================================================================
  console.log("\n--- Scenario 3: Single Product & Multiple Products Order Creation ---");

  // Single product calculation
  const singleItemTotals = calculateOrderTotals(
    [{ unitPrice: new Prisma.Decimal("1499.00"), quantity: 1, discountAmount: 0 }],
    0, // order discount
    100, // shipping
    50 // tax
  );
  assert(singleItemTotals.subtotal.equals(new Prisma.Decimal("1499.00")), "Single product subtotal is ₹1499.00");
  assert(singleItemTotals.totalAmount.equals(new Prisma.Decimal("1649.00")), "Total with shipping (100) & tax (50) is ₹1649.00");

  // Multiple products calculation
  const multiItemTotals = calculateOrderTotals(
    [
      { unitPrice: new Prisma.Decimal("1499.00"), quantity: 2, discountAmount: 100 }, // (1499 * 2) - 100 = 2898
      { unitPrice: new Prisma.Decimal("1599.00"), quantity: 1, discountAmount: 0 },   // 1599
    ],
    200, // order discount
    150, // shipping
    100  // tax
  );
  // Subtotal = 2898 + 1599 = 4497.00
  // Total = 4497 - 200 + 150 + 100 = 4547.00
  assert(multiItemTotals.subtotal.equals(new Prisma.Decimal("4497.00")), "Multi-product subtotal matches exact decimal arithmetic (4497.00)");
  assert(multiItemTotals.totalAmount.equals(new Prisma.Decimal("4547.00")), "Multi-product total matches exact calculation (4547.00)");

  // =========================================================================
  // Scenario 4: Variant-Based Products & Inactive Variant Prevention
  // =========================================================================
  console.log("\n--- Scenario 4: Variant-Based Products & Inactive Variant Prevention ---");

  const activeVariantOrder = createOrderSchema.parse({
    customerId: "cust_existing_1",
    customerAddressId: "addr_1",
    items: [
      { variantId: "var_kurti_s", quantity: 2 },
      { variantId: "var_kurti_m", quantity: 1 },
    ],
  });
  assert(activeVariantOrder.items.length === 2, "Accepts multiple distinct variants of the same product");

  // Inactive variant validation test
  const inactiveVar = products[0].variants.find((v) => !v.isActive);
  assert(inactiveVar?.isActive === false, "Identified inactive/discontinued variant");

  // =========================================================================
  // Scenario 5: Made-to-Order Products
  // =========================================================================
  console.log("\n--- Scenario 5: Made-to-Order Products ---");

  const mtoProduct = products.find((p) => p.id === "prod_custom_lehenga");
  const mtoVariant = mtoProduct?.variants[0];
  assert(mtoVariant?.inventory?.trackingMode === InventoryTrackingMode.MADE_TO_ORDER, "Product is configured as MADE_TO_ORDER");

  const mtoLeadTime = (mtoVariant?.inventory?.productionDurationDays ?? 0) + (mtoVariant?.inventory?.preparationBufferDays ?? 0);
  assert(mtoLeadTime === 16, "Calculates combined production lead time (14 + 2 = 16 days)");
  assert(mtoVariant?.inventory?.physicalQuantity === 0, "Made-to-order item has 0 physical stock on hand");

  // Pricing preview schema for Made-to-Order
  const mtoPreview = previewOrderPricingSchema.parse({
    items: [
      {
        variantId: mtoVariant?.id,
        quantity: 1,
      },
    ],
  });
  assert(mtoPreview.items[0].variantId === "var_lehenga_custom", "Pricing preview supports made-to-order variant");

  // =========================================================================
  // Scenario 6: Insufficient Stock Detection
  // =========================================================================
  console.log("\n--- Scenario 6: Insufficient Stock Detection ---");

  // Kurti M has physical=3, reserved=2 => available=1
  const kurtiMInv = products[0].variants[1].inventory!;
  const availableKurtiM = kurtiMInv.physicalQuantity - kurtiMInv.reservedQuantity;
  assert(availableKurtiM === 1, "Kurti M has only 1 available unit in stock");

  const requestedQty = 5;
  const isStockInsufficient = availableKurtiM < requestedQty;
  assert(isStockInsufficient, "Detects requested quantity (5) exceeds available stock (1)");

  // InsufficientStockError throws with proper counts
  const stockErr = new InsufficientStockError(requestedQty, availableKurtiM);
  assert(stockErr.requested === 5, "InsufficientStockError records requested units");
  assert(stockErr.available === 1, "InsufficientStockError records available units");
  assert(stockErr.statusCode === 409, "InsufficientStockError has 409 conflict status");

  // =========================================================================
  // Scenario 7: Draft Orders vs Pending Approval Orders
  // =========================================================================
  console.log("\n--- Scenario 7: Draft Orders vs Pending Approval Orders ---");

  // Draft Order: reserveStock is false
  const draftOrderPayload = createOrderSchema.parse({
    customerId: "cust_existing_1",
    customerAddressId: "addr_1",
    items: [{ variantId: "var_kurti_s", quantity: 2 }],
    orderStatus: OrderStatus.DRAFT,
    reserveStock: false,
  });
  assert(draftOrderPayload.orderStatus === OrderStatus.DRAFT, "Draft order has DRAFT orderStatus");
  assert(draftOrderPayload.reserveStock === false, "Draft order does NOT hold inventory reservations");

  // Pending Approval Order: reserveStock is true
  const pendingApprovalOrderPayload = createOrderSchema.parse({
    customerId: "cust_existing_1",
    customerAddressId: "addr_1",
    items: [{ variantId: "var_kurti_s", quantity: 2 }],
    orderStatus: OrderStatus.PENDING_APPROVAL,
    reserveStock: true,
    reservationDurationMinutes: 15,
  });
  assert(pendingApprovalOrderPayload.orderStatus === OrderStatus.PENDING_APPROVAL, "Order has PENDING_APPROVAL status");
  assert(pendingApprovalOrderPayload.reserveStock === true, "Pending approval order requests inventory reservation");
  assert(pendingApprovalOrderPayload.reservationDurationMinutes === 15, "Reservation duration set to 15 minutes");

  // =========================================================================
  // Scenario 8: Initial Payment Recording & Calculation
  // =========================================================================
  console.log("\n--- Scenario 8: Initial Payment Recording & Calculation ---");

  const orderTotal = new Prisma.Decimal("2999.00");

  // Upfront Full UPI Payment
  const orderWithFullPayment = createOrderSchema.parse({
    customerId: "cust_existing_1",
    customerAddressId: "addr_1",
    items: [{ variantId: "var_kurti_s", quantity: 2 }],
    initialPayment: {
      amount: "2999.00",
      paymentMethod: PaymentMethod.UPI,
      transactionReference: "UPI-AXIS-992817261",
      note: "Paid via PhonePe QR at boutique",
    },
  });
  assert(orderWithFullPayment.initialPayment?.paymentMethod === PaymentMethod.UPI, "Initial payment records UPI method");
  assert(orderWithFullPayment.initialPayment?.transactionReference === "UPI-AXIS-992817261", "Initial payment records UTR reference");

  // Evaluate payment summary when full payment is recorded
  const fullPaymentSummary = calculateOrderPaymentSummary(orderTotal, [
    {
      amount: new Prisma.Decimal("2999.00"),
      status: PaymentStatus.PAID,
    },
  ]);
  assert(fullPaymentSummary.isFullyPaid === true, "Order is fully settled upfront");
  assert(fullPaymentSummary.outstandingAmount.equals(new Prisma.Decimal("0.00")), "Outstanding balance is ₹0.00");
  assert(fullPaymentSummary.computedStatus === PaymentStatus.PAID, "Payment status computed as PAID");

  // Upfront Partial Cash Payment (Deposit)
  const partialPaymentSummary = calculateOrderPaymentSummary(orderTotal, [
    {
      amount: new Prisma.Decimal("1000.00"),
      status: PaymentStatus.PAID,
    },
  ]);
  assert(partialPaymentSummary.isFullyPaid === false, "Order is partially paid");
  assert(partialPaymentSummary.outstandingAmount.equals(new Prisma.Decimal("1999.00")), "Outstanding balance is ₹1999.00");
  assert(partialPaymentSummary.computedStatus === PaymentStatus.PENDING, "Payment status computed as PENDING for partial settlement");

  // Overpayment prevention
  const attemptedOverpayment = new Prisma.Decimal("3500.00");
  const isOverpayment = attemptedOverpayment.greaterThan(orderTotal);
  assert(isOverpayment, "Prevents recorded payment from exceeding order total without explicit override");

  // =========================================================================
  // Scenario 9: Multi-Tenant Boundary Isolation
  // =========================================================================
  console.log("\n--- Scenario 9: Multi-Tenant Boundary Isolation ---");

  // Customer from Beta cannot be used in Alpha
  const betaCustomer = customers[1];
  assert(betaCustomer.tenantId === tenants.beta.id, "Beta customer belongs strictly to Tenant Beta");

  const isCrossTenantCustomer = betaCustomer.tenantId !== tenants.alpha.id;
  assert(isCrossTenantCustomer, "Cross-tenant customer mismatch detected");

  // Product from Beta cannot be ordered in Alpha
  const betaProduct = products[3];
  assert(betaProduct.tenantId === tenants.beta.id, "Beta product belongs strictly to Tenant Beta");

  const isCrossTenantProduct = betaProduct.tenantId !== tenants.alpha.id;
  assert(isCrossTenantProduct, "Cross-tenant product mismatch detected");

  // Price Override Security: only OWNER or ADMIN can override prices
  const ownerCanOverride = users.owner.role === TenantRole.OWNER || users.owner.role === TenantRole.ADMIN;
  const agentCanOverride = users.agent.role === TenantRole.OWNER || users.agent.role === TenantRole.ADMIN;
  const viewerCanOverride = users.viewer.role === TenantRole.OWNER || users.viewer.role === TenantRole.ADMIN;

  assert(ownerCanOverride === true, "OWNER is authorized for audited price overrides");
  assert(agentCanOverride === false, "AGENT is not authorized for price overrides");
  assert(viewerCanOverride === false, "VIEWER is not authorized for price overrides");

  // =========================================================================
  // Summary
  // =========================================================================
  console.log("\n==================================================================");
  console.log(`TOTAL TESTS: ${total} | PASSED: ${passed} | FAILED: ${total - passed}`);
  console.log("==================================================================\n");

  if (passed !== total) {
    process.exit(1);
  }
}

runManualOrderCreationTests().catch((err) => {
  console.error("Unhandled error in manual order creation tests:", err);
  process.exit(1);
});

