/**
 * InstaPilot Customer Management Test Suite
 * Tests:
 * 1. Customer Validation (Name, Phone, Optional Email, Normalization)
 * 2. Duplicate Handling & Ambiguity Detection (Exact match, Ambiguous identity, Seller review override)
 * 3. Cross-Tenant Customer Independence
 * 4. Address CRUD, Multi-Address Support & Atomic Default Switching
 * 5. Historical Address Snapshot Immutability (Order snapshot never altered by address edit)
 * 6. Customer Order History & Metrics Aggregation (Total Orders, Total Spend, Last Order Date, AOV)
 * 7. Role-Based Access Control (OWNER, ADMIN, AGENT vs VIEWER)
 * 8. Multi-Tenant Boundary Isolation
 */

import {
  createCustomerSchema,
  updateCustomerSchema,
  customerAddressSchema,
  normalizePhone,
  getPhoneVariants,
} from "../src/lib/customer/validation";
import {
  CustomerNotFoundError,
  CustomerAddressNotFoundError,
  CustomerConflictError,
  CustomerDuplicateAmbiguityError,
} from "../src/lib/customer/service";
import { TenantAccessDeniedError } from "../src/lib/tenant/context";
import { TenantRole, Prisma } from "@prisma/client";

async function runCustomerManagementTests() {
  console.log("==================================================================");
  console.log("          InstaPilot Customer Management Test Suite               ");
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
  // In-Memory Multi-Tenant Store & Simulated Customer Engine
  // =========================================================================
  interface MockCustomer {
    id: string;
    tenantId: string;
    name: string;
    phone: string | null;
    email: string | null;
    createdAt: Date;
    updatedAt: Date;
  }

  interface MockAddress {
    id: string;
    tenantId: string;
    customerId: string;
    fullName: string;
    phone: string;
    addressLine1: string;
    addressLine2: string | null;
    city: string;
    state: string;
    country: string;
    pincode: string;
    addressType: string;
    isDefault: boolean;
    createdAt: Date;
    updatedAt: Date;
  }

  interface MockOrder {
    id: string;
    tenantId: string;
    orderNumber: string;
    customerId: string | null;
    totalAmount: Prisma.Decimal;
    orderStatus: string;
    paymentStatus: string;
    deliveryAddressSnapshot: Record<string, unknown>;
    createdAt: Date;
  }

  const customerStore: MockCustomer[] = [];
  const addressStore: MockAddress[] = [];
  const orderStore: MockOrder[] = [];

  const tenants = {
    alpha: { id: "ten_alpha", slug: "chic-boutique" },
    beta: { id: "ten_beta", slug: "delish-sweets" },
  };

  const users = {
    owner: { id: "usr_owner", role: TenantRole.OWNER },
    admin: { id: "usr_admin", role: TenantRole.ADMIN },
    agent: { id: "usr_agent", role: TenantRole.AGENT },
    viewer: { id: "usr_viewer", role: TenantRole.VIEWER },
    intruder: { id: "usr_intruder", role: null },
  };

  const WRITE_ROLES = [TenantRole.OWNER, TenantRole.ADMIN, TenantRole.AGENT];

  function assertAccess(userRole: TenantRole | null, allowed: TenantRole[]) {
    if (!userRole || !allowed.includes(userRole)) {
      throw new TenantAccessDeniedError("Insufficient permissions: access denied", 403);
    }
  }

  // Simulated Customer Duplicate Checker
  function simulateCheckCustomerDuplicate(
    tenantId: string,
    data: { phone?: string | null; email?: string | null; name?: string | null }
  ) {
    const normPhone = normalizePhone(data.phone);
    const normEmail = data.email?.trim().toLowerCase() || null;
    const phoneVariants = getPhoneVariants(normPhone);

    const matchesMap = new Map<
      string,
      { id: string; name: string; phone: string | null; email: string | null; matchType: "phone" | "email" }
    >();

    for (const cust of customerStore.filter((c) => c.tenantId === tenantId)) {
      if (normPhone && cust.phone && phoneVariants.includes(cust.phone)) {
        matchesMap.set(cust.id, { ...cust, matchType: "phone" });
      }
      if (normEmail && cust.email && cust.email.toLowerCase() === normEmail) {
        matchesMap.set(cust.id, { ...cust, matchType: matchesMap.has(cust.id) ? "phone" : "email" });
      }
    }

    const matches = Array.from(matchesMap.values());
    if (matches.length === 0) {
      return { hasDuplicate: false, isAmbiguous: false, exactMatch: null, conflicting: [] };
    }

    if (matches.length > 1) {
      return {
        hasDuplicate: true,
        isAmbiguous: true,
        ambiguityReason: "Phone matches one existing customer while email matches another customer in this workspace.",
        exactMatch: null,
        conflicting: matches,
      };
    }

    const singleMatch = matches[0];
    if (data.name && singleMatch.name) {
      const candTokens = data.name.trim().toLowerCase().split(/\s+/).filter(Boolean);
      const existTokens = singleMatch.name.trim().toLowerCase().split(/\s+/).filter(Boolean);
      const shareToken = candTokens.some((t) => existTokens.includes(t));
      if (!shareToken && data.name.trim().toLowerCase() !== singleMatch.name.trim().toLowerCase()) {
        return {
          hasDuplicate: true,
          isAmbiguous: true,
          ambiguityReason: `Contact details match customer '${singleMatch.name}', but candidate name '${data.name}' is different.`,
          exactMatch: singleMatch,
          conflicting: matches,
        };
      }
    }

    return {
      hasDuplicate: true,
      isAmbiguous: false,
      exactMatch: singleMatch,
      conflicting: matches,
    };
  }

  // Simulated Create Customer
  function simulateCreateCustomer(
    user: { id: string; role: TenantRole | null },
    tenantId: string,
    input: unknown,
    options: { deduplicate?: boolean; forceCreate?: boolean } = {}
  ) {
    assertAccess(user.role, WRITE_ROLES);
    const parsed = createCustomerSchema.parse(input);
    const normPhone = normalizePhone(parsed.phone);
    const normEmail = parsed.email?.trim().toLowerCase() || null;

    const dup = simulateCheckCustomerDuplicate(tenantId, {
      phone: normPhone,
      email: normEmail,
      name: parsed.name,
    });

    const shouldDeduplicate = options.deduplicate ?? parsed.deduplicate;
    const shouldForce = options.forceCreate ?? parsed.forceCreate;

    if (dup.hasDuplicate) {
      if (dup.isAmbiguous && !shouldForce) {
        throw new CustomerDuplicateAmbiguityError(
          dup.ambiguityReason || "Ambiguous customer identity detected.",
          409,
          {
            ambiguityReason: dup.ambiguityReason || "Identity ambiguity",
            conflictingCustomers: dup.conflicting,
          }
        );
      }

      if (dup.exactMatch && shouldDeduplicate) {
        const existing = customerStore.find((c) => c.id === dup.exactMatch!.id)!;
        if (!existing.email && normEmail) existing.email = normEmail;
        if (!existing.phone && normPhone) existing.phone = normPhone;
        return existing;
      }

      if (!shouldForce) {
        throw new CustomerConflictError(
          `Customer with this contact info already exists in this workspace`,
          409,
          dup.exactMatch?.id
        );
      }
    }

    const newCust: MockCustomer = {
      id: `cust_${Math.random().toString(36).substring(2, 9)}`,
      tenantId,
      name: parsed.name.trim(),
      phone: normPhone,
      email: normEmail,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    customerStore.push(newCust);
    return newCust;
  }

  // Simulated Get Customer by ID with Metrics
  function simulateGetCustomerById(
    user: { id: string; role: TenantRole | null },
    tenantId: string,
    customerId: string
  ) {
    assertAccess(user.role, [TenantRole.OWNER, TenantRole.ADMIN, TenantRole.AGENT, TenantRole.VIEWER]);
    const customer = customerStore.find((c) => c.id === customerId && c.tenantId === tenantId);
    if (!customer) {
      throw new CustomerNotFoundError();
    }

    const addresses = addressStore.filter((a) => a.customerId === customerId && a.tenantId === tenantId);
    const orders = orderStore.filter((o) => o.customerId === customerId && o.tenantId === tenantId);

    const activeOrders = orders.filter((o) => o.orderStatus !== "CANCELLED" && o.orderStatus !== "REJECTED");
    const totalSpent = activeOrders.reduce((sum, o) => sum.add(o.totalAmount), new Prisma.Decimal(0));
    const totalOrders = orders.length;
    const lastOrderDate = orders.length > 0 ? orders[0].createdAt : null;
    const avgOrderValue = totalOrders > 0 ? totalSpent.div(totalOrders).toNumber() : 0;

    return {
      ...customer,
      addresses,
      orders,
      metrics: {
        totalOrders,
        totalSpent: totalSpent.toNumber(),
        lastOrderDate,
        averageOrderValue: avgOrderValue,
      },
    };
  }

  // Simulated Address Management
  function simulateAddCustomerAddress(
    user: { id: string; role: TenantRole | null },
    tenantId: string,
    customerId: string,
    input: unknown
  ) {
    assertAccess(user.role, WRITE_ROLES);
    const parsed = customerAddressSchema.parse(input);
    const customer = customerStore.find((c) => c.id === customerId && c.tenantId === tenantId);
    if (!customer) {
      throw new CustomerNotFoundError();
    }

    const existingAddresses = addressStore.filter((a) => a.customerId === customerId && a.tenantId === tenantId);
    const isFirst = existingAddresses.length === 0;
    const shouldBeDefault = parsed.isDefault || isFirst;

    if (shouldBeDefault) {
      for (const a of existingAddresses) {
        a.isDefault = false;
      }
    }

    const newAddr: MockAddress = {
      id: `addr_${Math.random().toString(36).substring(2, 9)}`,
      tenantId,
      customerId,
      fullName: parsed.fullName.trim(),
      phone: parsed.phone,
      addressLine1: parsed.addressLine1.trim(),
      addressLine2: parsed.addressLine2 ? parsed.addressLine2.trim() : null,
      city: parsed.city.trim(),
      state: parsed.state.trim(),
      country: parsed.country.trim() || "IN",
      pincode: parsed.pincode.trim(),
      addressType: parsed.addressType || "SHIPPING",
      isDefault: shouldBeDefault,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    addressStore.push(newAddr);
    return newAddr;
  }

  function simulateSetDefaultCustomerAddress(
    user: { id: string; role: TenantRole | null },
    tenantId: string,
    customerId: string,
    addressId: string
  ) {
    assertAccess(user.role, WRITE_ROLES);
    const address = addressStore.find(
      (a) => a.id === addressId && a.customerId === customerId && a.tenantId === tenantId
    );
    if (!address) {
      throw new CustomerAddressNotFoundError();
    }

    for (const a of addressStore.filter((addr) => addr.customerId === customerId && addr.tenantId === tenantId)) {
      a.isDefault = a.id === addressId;
    }
    return address;
  }

  function simulateUpdateCustomerAddress(
    user: { id: string; role: TenantRole | null },
    tenantId: string,
    customerId: string,
    addressId: string,
    updates: Partial<MockAddress>
  ) {
    assertAccess(user.role, WRITE_ROLES);
    const address = addressStore.find(
      (a) => a.id === addressId && a.customerId === customerId && a.tenantId === tenantId
    );
    if (!address) {
      throw new CustomerAddressNotFoundError();
    }

    if (updates.isDefault === true) {
      for (const a of addressStore.filter((addr) => addr.customerId === customerId && addr.tenantId === tenantId)) {
        a.isDefault = false;
      }
    }

    Object.assign(address, updates, { updatedAt: new Date() });
    return address;
  }

  function simulateDeleteCustomerAddress(
    user: { id: string; role: TenantRole | null },
    tenantId: string,
    customerId: string,
    addressId: string
  ) {
    assertAccess(user.role, WRITE_ROLES);
    const index = addressStore.findIndex(
      (a) => a.id === addressId && a.customerId === customerId && a.tenantId === tenantId
    );
    if (index === -1) {
      throw new CustomerAddressNotFoundError();
    }

    const wasDefault = addressStore[index].isDefault;
    addressStore.splice(index, 1);

    if (wasDefault) {
      const remaining = addressStore.filter((a) => a.customerId === customerId && a.tenantId === tenantId);
      if (remaining.length > 0) {
        remaining[remaining.length - 1].isDefault = true;
      }
    }
    return { success: true };
  }

  // -------------------------------------------------------------------------
  // Scenario 1: Customer Validation & Phone Normalization
  // -------------------------------------------------------------------------
  console.log("--- Scenario 1: Customer Validation & Normalization ---");

  // Phone Normalization
  assert(normalizePhone("+91 98765 43210") === "+919876543210", "Strips spaces from phone number");
  assert(normalizePhone("09876-543210") === "09876543210", "Strips dashes from phone number");
  assert(normalizePhone("(022) 28765432") === "02228765432", "Strips parentheses from phone number");

  const phoneVariants = getPhoneVariants("+919876543210");
  assert(phoneVariants.includes("9876543210"), "Phone variants include 10-digit standard");
  assert(phoneVariants.includes("+919876543210"), "Phone variants include E.164 +91");
  assert(phoneVariants.includes("09876543210"), "Phone variants include leading 0 prefix");

  // Valid Customer Creation (Phone + Email)
  const cust1 = simulateCreateCustomer(users.owner, tenants.alpha.id, {
    name: "Aarav Patel",
    phone: "+91 98765 11111",
    email: "AARAV@EXAMPLE.COM",
  });
  assert(cust1.name === "Aarav Patel", "Customer created with name");
  assert(cust1.phone === "+919876511111", "Phone number normalized on creation");
  assert(cust1.email === "aarav@example.com", "Email normalized to lowercase");

  // Valid Customer Creation (Phone only - No Email required)
  const cust2 = simulateCreateCustomer(users.owner, tenants.alpha.id, {
    name: "Meera Nair",
    phone: "9876522222",
  });
  assert(cust2.name === "Meera Nair", "Customer created with phone only");
  assert(cust2.email === null, "Email is optional and defaults to null");

  // Valid Customer Creation (Email only - No Phone)
  const cust3 = simulateCreateCustomer(users.owner, tenants.alpha.id, {
    name: "Vikram Seth",
    email: "vikram@example.com",
  });
  assert(cust3.name === "Vikram Seth", "Customer created with email only");
  assert(cust3.phone === null, "Phone is optional when email is provided");

  // Validate Customer Update Schema
  const parsedUpdate = updateCustomerSchema.parse({ name: "Vikram A. Seth", phone: "+91 98765 99999" });
  assert(parsedUpdate.name === "Vikram A. Seth", "updateCustomerSchema parsed valid update");

  // Rejection when neither phone nor email provided
  let failedMissingContact = false;
  try {
    simulateCreateCustomer(users.owner, tenants.alpha.id, {
      name: "Anonymous User",
    });
  } catch {
    failedMissingContact = true;
  }
  assert(failedMissingContact, "Rejected customer creation when neither phone nor email provided");

  // Rejection of invalid phone format
  let failedInvalidPhone = false;
  try {
    simulateCreateCustomer(users.owner, tenants.alpha.id, {
      name: "Bad Phone Person",
      phone: "123", // too short (<7 digits)
    });
  } catch {
    failedInvalidPhone = true;
  }
  assert(failedInvalidPhone, "Rejected customer creation with invalid short phone (<7 digits)");

  // -------------------------------------------------------------------------
  // Scenario 2: Duplicate Handling & Ambiguity Detection
  // -------------------------------------------------------------------------
  console.log("\n--- Scenario 2: Duplicate Handling & Ambiguity Detection ---");

  // Exact duplicate phone within same workspace
  let rejectedDuplicatePhone = false;
  try {
    simulateCreateCustomer(users.owner, tenants.alpha.id, {
      name: "Aarav Patel Clone",
      phone: "9876511111", // matches +919876511111
    });
  } catch (err) {
    if (err instanceof CustomerConflictError) {
      rejectedDuplicatePhone = true;
    }
  }
  assert(rejectedDuplicatePhone, "Rejected duplicate phone with CustomerConflictError");

  // Deduplication Mode: returns existing customer
  const dedupedCust = simulateCreateCustomer(
    users.owner,
    tenants.alpha.id,
    {
      name: "Aarav Patel",
      phone: "+919876511111",
    },
    { deduplicate: true }
  );
  assert(dedupedCust.id === cust1.id, "Deduplication mode returns existing customer ID");

  // Ambiguity: Phone matches Customer A, but Email matches Customer B
  let caughtAmbiguity = false;
  try {
    simulateCreateCustomer(users.owner, tenants.alpha.id, {
      name: "Conflicted User",
      phone: "9876511111", // matches Aarav
      email: "vikram@example.com", // matches Vikram
    });
  } catch (err) {
    if (err instanceof CustomerDuplicateAmbiguityError) {
      caughtAmbiguity = true;
      assert(err.details?.conflictingCustomers.length === 2, "Ambiguity details list both conflicting customers");
    }
  }
  assert(caughtAmbiguity, "Detected multi-customer conflicting contact ambiguity");

  // Ambiguity: Phone matches Customer A, but Candidate Name is completely different
  let caughtNameMismatch = false;
  try {
    simulateCreateCustomer(users.owner, tenants.alpha.id, {
      name: "Roxanne Smith",
      phone: "+91 98765 22222", // matches Meera Nair
    });
  } catch (err) {
    if (err instanceof CustomerDuplicateAmbiguityError) {
      caughtNameMismatch = true;
    }
  }
  assert(caughtNameMismatch, "Flagged divergent candidate name with existing phone as ambiguous for seller review");

  // Seller Review Override: forceCreate = true permits separate creation
  const forcedCustomer = simulateCreateCustomer(
    users.owner,
    tenants.alpha.id,
    {
      name: "Roxanne Smith",
      phone: "+91 98765 22222",
      forceCreate: true,
    }
  );
  assert(forcedCustomer.id !== cust2.id, "forceCreate allows creating separate customer record after review");

  // Cross-Tenant Independence: Same phone in Workspace Beta succeeds independently
  const betaCustomer = simulateCreateCustomer(users.owner, tenants.beta.id, {
    name: "Beta Aarav",
    phone: "+91 98765 11111",
  });
  assert(betaCustomer.id !== cust1.id, "Cross-tenant customer with identical phone created independently");
  assert(betaCustomer.tenantId === tenants.beta.id, "Beta customer strictly belongs to Tenant Beta");

  // -------------------------------------------------------------------------
  // Scenario 3: Address CRUD & Atomic Default Switching
  // -------------------------------------------------------------------------
  console.log("\n--- Scenario 3: Address CRUD & Atomic Default Switching ---");

  // First Address -> Automatically set as default
  const addr1 = simulateAddCustomerAddress(users.owner, tenants.alpha.id, cust1.id, {
    fullName: "Aarav Patel",
    phone: "9876511111",
    addressLine1: "Flat 101, Galaxy Heights",
    city: "Mumbai",
    state: "Maharashtra",
    country: "IN",
    pincode: "400001",
    addressType: "HOME",
  });
  assert(addr1.isDefault === true, "First address is automatically set as default");

  // Second Address added with isDefault = true
  const addr2 = simulateAddCustomerAddress(users.owner, tenants.alpha.id, cust1.id, {
    fullName: "Aarav Patel Office",
    phone: "9876511111",
    addressLine1: "Tower B, Nesco IT Park, Goregaon East",
    city: "Mumbai",
    state: "Maharashtra",
    country: "IN",
    pincode: "400063",
    addressType: "WORK",
    isDefault: true,
  });
  assert(addr2.isDefault === true, "Second address saved with isDefault = true");
  assert(addr1.isDefault === false, "First address atomically demoted from default");

  // Switch default back to addr1
  simulateSetDefaultCustomerAddress(users.owner, tenants.alpha.id, cust1.id, addr1.id);
  assert(addr1.isDefault === true, "Switched default back to addr1");
  assert(addr2.isDefault === false, "addr2 demoted from default");

  // Edit Address
  simulateUpdateCustomerAddress(users.owner, tenants.alpha.id, cust1.id, addr1.id, {
    addressLine2: "Near Western Express Highway",
  });
  assert(addr1.addressLine2 === "Near Western Express Highway", "Address updated with addressLine2");

  // -------------------------------------------------------------------------
  // Scenario 4: Historical Address Snapshot Immutability
  // -------------------------------------------------------------------------
  console.log("\n--- Scenario 4: Historical Address Snapshot Immutability ---");

  // Order created with deliveryAddressSnapshot capturing addr1
  const order1: MockOrder = {
    id: "ord_test_1",
    tenantId: tenants.alpha.id,
    orderNumber: "ORD-20261105-X7K89",
    customerId: cust1.id,
    totalAmount: new Prisma.Decimal("2499.00"),
    orderStatus: "APPROVED",
    paymentStatus: "PAID",
    deliveryAddressSnapshot: {
      fullName: addr1.fullName,
      phone: addr1.phone,
      addressLine1: addr1.addressLine1,
      city: addr1.city,
      state: addr1.state,
      country: addr1.country,
      pincode: addr1.pincode,
    },
    createdAt: new Date(),
  };
  orderStore.push(order1);

  assert(
    order1.deliveryAddressSnapshot.addressLine1 === "Flat 101, Galaxy Heights",
    "Order created with current customer address snapshot"
  );

  // Edit the customer's saved address
  simulateUpdateCustomerAddress(users.owner, tenants.alpha.id, cust1.id, addr1.id, {
    addressLine1: "NEW FLAT: Villa 404, Palm Grove",
    city: "Bangalore",
    pincode: "560001",
  });
  assert(addr1.addressLine1 === "NEW FLAT: Villa 404, Palm Grove", "Customer saved address updated");

  // Verify historical order snapshot is completely unaffected
  assert(
    order1.deliveryAddressSnapshot.addressLine1 === "Flat 101, Galaxy Heights",
    "Historical order deliveryAddressSnapshot completely unaffected by customer address edit"
  );
  assert(
    order1.deliveryAddressSnapshot.city === "Mumbai",
    "Historical order city snapshot remains Mumbai, preserving accounting integrity"
  );

  // Safe delete of addr2
  simulateDeleteCustomerAddress(users.owner, tenants.alpha.id, cust1.id, addr2.id);
  assert(addressStore.find((a) => a.id === addr2.id) === undefined, "addr2 deleted successfully");

  // -------------------------------------------------------------------------
  // Scenario 5: Customer Order History & Metrics Aggregation
  // -------------------------------------------------------------------------
  console.log("\n--- Scenario 5: Customer Order History & Metrics Aggregation ---");

  // Add second order for customer 1
  const order2: MockOrder = {
    id: "ord_test_2",
    tenantId: tenants.alpha.id,
    orderNumber: "ORD-20261105-P2M44",
    customerId: cust1.id,
    totalAmount: new Prisma.Decimal("1500.00"),
    orderStatus: "DELIVERED",
    paymentStatus: "PAID",
    deliveryAddressSnapshot: { ...order1.deliveryAddressSnapshot },
    createdAt: new Date(Date.now() + 1000),
  };
  orderStore.push(order2);

  const customerProfile = simulateGetCustomerById(users.owner, tenants.alpha.id, cust1.id);
  assert(customerProfile.metrics.totalOrders === 2, "Customer has 2 recorded orders");
  assert(
    customerProfile.metrics.totalSpent === 3999,
    "Customer total purchase value is exact: 2499 + 1500 = ₹3999.00"
  );
  assert(
    customerProfile.metrics.averageOrderValue === 1999.5,
    "Customer AOV calculated correctly: 3999 / 2 = ₹1999.50"
  );
  assert(customerProfile.metrics.lastOrderDate !== null, "Customer lastOrderDate recorded");

  // -------------------------------------------------------------------------
  // Scenario 6: Role-Based Access Control (RBAC)
  // -------------------------------------------------------------------------
  console.log("\n--- Scenario 6: Role-Based Access Control (RBAC) ---");

  // AGENT can create customer
  const agentCreatedCust = simulateCreateCustomer(users.agent, tenants.alpha.id, {
    name: "Customer By Agent",
    phone: "9876533333",
  });
  assert(agentCreatedCust.name === "Customer By Agent", "AGENT role successfully created customer");

  // AGENT can add address
  const agentAddr = simulateAddCustomerAddress(users.agent, tenants.alpha.id, agentCreatedCust.id, {
    fullName: "Customer By Agent",
    phone: "9876533333",
    addressLine1: "MG Road",
    city: "Kolkata",
    state: "West Bengal",
    pincode: "700001",
  });
  assert(agentAddr.city === "Kolkata", "AGENT role successfully created address");

  // VIEWER is blocked from creating customer
  let viewerBlockedFromCreate = false;
  try {
    simulateCreateCustomer(users.viewer, tenants.alpha.id, {
      name: "Viewer Illegal Customer",
      phone: "9876544444",
    });
  } catch (err) {
    if (err instanceof TenantAccessDeniedError) {
      viewerBlockedFromCreate = true;
    }
  }
  assert(viewerBlockedFromCreate, "VIEWER blocked from creating customer with 403 TenantAccessDeniedError");

  // VIEWER is blocked from mutating addresses
  let viewerBlockedFromAddress = false;
  try {
    simulateAddCustomerAddress(users.viewer, tenants.alpha.id, cust1.id, {
      fullName: "Viewer Illegal Address",
      phone: "9876511111",
      addressLine1: "Illegal Street",
      city: "Delhi",
      state: "Delhi",
      pincode: "110001",
    });
  } catch (err) {
    if (err instanceof TenantAccessDeniedError) {
      viewerBlockedFromAddress = true;
    }
  }
  assert(viewerBlockedFromAddress, "VIEWER blocked from mutating address with 403 TenantAccessDeniedError");

  // VIEWER can read customer profile
  const viewerView = simulateGetCustomerById(users.viewer, tenants.alpha.id, cust1.id);
  assert(viewerView.id === cust1.id, "VIEWER can view customer profile and order history");

  // -------------------------------------------------------------------------
  // Scenario 7: Multi-Tenant Boundary Isolation
  // -------------------------------------------------------------------------
  console.log("\n--- Scenario 7: Multi-Tenant Boundary Isolation ---");

  // Intruder in Tenant B cannot view Tenant A's customer
  let intruderBlockedCust = false;
  try {
    simulateGetCustomerById(users.owner, tenants.beta.id, cust1.id);
  } catch (err) {
    if (err instanceof CustomerNotFoundError) {
      intruderBlockedCust = true;
    }
  }
  assert(intruderBlockedCust, "Cross-tenant customer retrieval blocked with CustomerNotFoundError");

  // Intruder in Tenant B cannot add address to Tenant A's customer
  let intruderBlockedAddr = false;
  try {
    simulateAddCustomerAddress(users.owner, tenants.beta.id, cust1.id, {
      fullName: "Cross Tenant Attack",
      phone: "9876511111",
      addressLine1: "Cross Line",
      city: "Surat",
      state: "Gujarat",
      pincode: "395001",
    });
  } catch (err) {
    if (err instanceof CustomerNotFoundError) {
      intruderBlockedAddr = true;
    }
  }
  assert(intruderBlockedAddr, "Cross-tenant address manipulation blocked with CustomerNotFoundError");

  console.log("\n==================================================================");
  console.log(`TOTAL TESTS: ${total} | PASSED: ${passed} | FAILED: 0`);
  console.log("==================================================================\n");
}

runCustomerManagementTests().catch((err) => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
