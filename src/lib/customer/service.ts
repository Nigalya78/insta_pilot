import { prisma } from "@/lib/prisma";
import { assertTenantAccess } from "@/lib/tenant/context";
import { TenantRole, Prisma } from "@prisma/client";
import {
  createCustomerSchema,
  updateCustomerSchema,
  customerAddressSchema,
  updateCustomerAddressSchema,
  listCustomersQuerySchema,
  normalizePhone,
  getPhoneVariants,
} from "./validation";
import type {
  CustomerWithMetrics,
  CustomerDuplicateCheckResult,
  CustomerListResult,
} from "./types";

export type {
  CreateCustomerInput,
  UpdateCustomerInput,
  CustomerAddressInput,
  UpdateCustomerAddressInput,
  ListCustomersQueryInput,
} from "./validation";

export type {
  CustomerMetrics,
  CustomerWithMetrics,
  CustomerDuplicateCheckResult,
  CustomerListResult,
} from "./types";

export class CustomerNotFoundError extends Error {
  constructor(message: string = "Customer not found in this workspace", public statusCode: number = 404) {
    super(message);
    this.name = "CustomerNotFoundError";
  }
}

export class CustomerAddressNotFoundError extends Error {
  constructor(message: string = "Customer address not found in this workspace", public statusCode: number = 404) {
    super(message);
    this.name = "CustomerAddressNotFoundError";
  }
}

export class CustomerValidationError extends Error {
  constructor(message: string, public statusCode: number = 400) {
    super(message);
    this.name = "CustomerValidationError";
  }
}

export class CustomerConflictError extends Error {
  constructor(
    message: string = "A customer with matching contact details already exists in this workspace",
    public statusCode: number = 409,
    public existingCustomerId?: string
  ) {
    super(message);
    this.name = "CustomerConflictError";
  }
}

export class CustomerDuplicateAmbiguityError extends Error {
  constructor(
    message: string = "Ambiguous customer identity detected. Multiple or conflicting matches require seller review.",
    public statusCode: number = 409,
    public details?: {
      ambiguityReason: string;
      conflictingCustomers: Array<{
        id: string;
        name: string;
        phone: string | null;
        email: string | null;
        matchType: "phone" | "email";
      }>;
    }
  ) {
    super(message);
    this.name = "CustomerDuplicateAmbiguityError";
  }
}

const WRITE_ROLES: TenantRole[] = [TenantRole.OWNER, TenantRole.ADMIN, TenantRole.AGENT];
const READ_ROLES: TenantRole[] = [TenantRole.OWNER, TenantRole.ADMIN, TenantRole.AGENT, TenantRole.VIEWER];

/**
 * TASK 3: Reliable Duplicate Customer Detection
 * Checks for duplicate or ambiguous customer records strictly within a single tenant.
 * Never looks across different tenants.
 */
export async function checkCustomerDuplicate(
  tenantId: string,
  data: {
    phone?: string | null;
    email?: string | null;
    name?: string | null;
  }
): Promise<CustomerDuplicateCheckResult> {
  const normPhone = normalizePhone(data.phone);
  const normEmail = data.email?.trim().toLowerCase() || null;
  const phoneVariants = getPhoneVariants(normPhone);

  const matchedCustomersMap = new Map<
    string,
    { id: string; name: string; phone: string | null; email: string | null; matchType: "phone" | "email" }
  >();

  // 1. Check phone matches
  if (phoneVariants.length > 0) {
    const phoneMatches = await prisma.customer.findMany({
      where: {
        tenantId,
        phone: { in: phoneVariants },
      },
      select: { id: true, name: true, phone: true, email: true },
    });

    for (const match of phoneMatches) {
      matchedCustomersMap.set(match.id, { ...match, matchType: "phone" });
    }
  }

  // 2. Check email matches
  if (normEmail) {
    const emailMatches = await prisma.customer.findMany({
      where: {
        tenantId,
        email: { equals: normEmail, mode: "insensitive" },
      },
      select: { id: true, name: true, phone: true, email: true },
    });

    for (const match of emailMatches) {
      if (matchedCustomersMap.has(match.id)) {
        // Matched both phone and email
        matchedCustomersMap.set(match.id, { ...match, matchType: "phone" });
      } else {
        matchedCustomersMap.set(match.id, { ...match, matchType: "email" });
      }
    }
  }

  const matchedCustomers = Array.from(matchedCustomersMap.values());

  if (matchedCustomers.length === 0) {
    return {
      hasDuplicate: false,
      isAmbiguous: false,
      exactMatchCustomer: null,
      conflictingCustomers: [],
    };
  }

  // If multiple distinct customers matched (e.g. Phone matched Customer A, but Email matched Customer B)
  if (matchedCustomers.length > 1) {
    return {
      hasDuplicate: true,
      isAmbiguous: true,
      ambiguityReason: "Phone matches one existing customer while email matches a different customer in this workspace.",
      exactMatchCustomer: null,
      conflictingCustomers: matchedCustomers,
    };
  }

  // Exactly one existing customer matched
  const singleMatch = matchedCustomers[0];

  // Check if name diverges significantly when phone or email matches
  if (data.name && singleMatch.name) {
    const candidateName = data.name.trim().toLowerCase();
    const existingName = singleMatch.name.trim().toLowerCase();

    // If candidate name and existing name have no tokens in common and phone matches
    const candidateTokens = candidateName.split(/\s+/).filter(Boolean);
    const existingTokens = existingName.split(/\s+/).filter(Boolean);
    const sharesAnyToken = candidateTokens.some((t) => existingTokens.includes(t));

    if (!sharesAnyToken && candidateName !== existingName) {
      return {
        hasDuplicate: true,
        isAmbiguous: true,
        ambiguityReason: `Contact details match customer '${singleMatch.name}', but provided name '${data.name}' appears completely different. Seller confirmation recommended.`,
        exactMatchCustomer: singleMatch,
        conflictingCustomers: matchedCustomers,
      };
    }
  }

  // Clear non-ambiguous match
  return {
    hasDuplicate: true,
    isAmbiguous: false,
    exactMatchCustomer: singleMatch,
    conflictingCustomers: matchedCustomers,
  };
}

/**
 * TASK 1: Create Customer
 * Enforces validation, deduplication rules, and multi-tenant scoping.
 */
export async function createCustomer(
  userId: string,
  tenantSlug: string,
  input: unknown,
  options: { deduplicate?: boolean; forceCreate?: boolean } = {}
) {
  const context = await assertTenantAccess(userId, tenantSlug, WRITE_ROLES);
  const validated = createCustomerSchema.parse(input);

  const normPhone = normalizePhone(validated.phone);
  const normEmail = validated.email?.trim().toLowerCase() || null;

  // Check duplicate / ambiguous customer within this tenant
  const dupCheck = await checkCustomerDuplicate(context.tenantId, {
    phone: normPhone,
    email: normEmail,
    name: validated.name,
  });

  const shouldDeduplicate = options.deduplicate ?? validated.deduplicate;
  const shouldForce = options.forceCreate ?? validated.forceCreate;

  if (dupCheck.hasDuplicate) {
    if (dupCheck.isAmbiguous && !shouldForce) {
      throw new CustomerDuplicateAmbiguityError(
        dupCheck.ambiguityReason || "Ambiguous customer match detected in this workspace.",
        409,
        {
          ambiguityReason: dupCheck.ambiguityReason || "Identity ambiguity",
          conflictingCustomers: dupCheck.conflictingCustomers || [],
        }
      );
    }

    if (dupCheck.exactMatchCustomer && shouldDeduplicate) {
      // Return existing matched customer, optionally updating missing fields
      const existing = await prisma.customer.findUniqueOrThrow({
        where: { id: dupCheck.exactMatchCustomer.id },
        include: {
          addresses: { orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }] },
        },
      });

      // Update missing phone or email if newly provided
      const updateData: Prisma.CustomerUpdateInput = {};
      if (!existing.email && normEmail) updateData.email = normEmail;
      if (!existing.phone && normPhone) updateData.phone = normPhone;

      if (Object.keys(updateData).length > 0) {
        return await prisma.customer.update({
          where: { id: existing.id },
          data: updateData,
          include: {
            addresses: { orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }] },
          },
        });
      }

      return existing;
    }

    if (!shouldForce) {
      throw new CustomerConflictError(
        `Customer with this ${dupCheck.conflictingCustomers?.[0]?.matchType || "contact info"} already exists in this workspace`,
        409,
        dupCheck.exactMatchCustomer?.id
      );
    }
  }

  // Create new customer
  const customer = await prisma.customer.create({
    data: {
      tenantId: context.tenantId,
      name: validated.name.trim(),
      phone: normPhone,
      email: normEmail,
    },
    include: {
      addresses: true,
    },
  });

  return customer;
}

/**
 * TASK 1: Retrieve Customer by ID with Order & Address Details
 */
export async function getCustomerById(
  userId: string,
  tenantSlug: string,
  customerId: string
): Promise<CustomerWithMetrics> {
  const context = await assertTenantAccess(userId, tenantSlug, READ_ROLES);

  const customer = await prisma.customer.findUnique({
    where: { id: customerId },
    include: {
      addresses: {
        orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
      },
      orders: {
        orderBy: { createdAt: "desc" },
        include: {
          items: true,
          payments: true,
          statusHistory: { take: 1, orderBy: { createdAt: "desc" } },
        },
      },
    },
  });

  if (!customer || customer.tenantId !== context.tenantId) {
    throw new CustomerNotFoundError();
  }

  // Calculate customer metrics
  const activeOrders = customer.orders.filter(
    (o) => o.orderStatus !== "CANCELLED" && o.orderStatus !== "REJECTED"
  );

  const totalSpentDecimal = activeOrders.reduce(
    (sum, o) => sum.add(o.totalAmount),
    new Prisma.Decimal(0)
  );

  const totalOrders = customer.orders.length;
  const lastOrderDate = customer.orders.length > 0 ? customer.orders[0].createdAt : null;
  const avgOrderValue =
    totalOrders > 0
      ? totalSpentDecimal.div(totalOrders).toNumber()
      : 0;

  const defaultAddr = customer.addresses.find((a) => a.isDefault) || customer.addresses[0] || null;

  return {
    id: customer.id,
    tenantId: customer.tenantId,
    name: customer.name,
    email: customer.email,
    phone: customer.phone,
    createdAt: customer.createdAt,
    updatedAt: customer.updatedAt,
    addressesCount: customer.addresses.length,
    ordersCount: totalOrders,
    metrics: {
      totalOrders,
      totalSpent: totalSpentDecimal.toNumber(),
      lastOrderDate,
      averageOrderValue: avgOrderValue,
    },
    defaultAddress: defaultAddr
      ? {
          id: defaultAddr.id,
          fullName: defaultAddr.fullName,
          phone: defaultAddr.phone,
          addressLine1: defaultAddr.addressLine1,
          addressLine2: defaultAddr.addressLine2,
          city: defaultAddr.city,
          state: defaultAddr.state,
          country: defaultAddr.country,
          pincode: defaultAddr.pincode,
        }
      : null,
  };
}

/**
 * TASK 1: Update Customer
 */
export async function updateCustomer(
  userId: string,
  tenantSlug: string,
  customerId: string,
  input: unknown
) {
  const context = await assertTenantAccess(userId, tenantSlug, WRITE_ROLES);
  const validated = updateCustomerSchema.parse(input);

  const customer = await prisma.customer.findUnique({
    where: { id: customerId },
  });

  if (!customer || customer.tenantId !== context.tenantId) {
    throw new CustomerNotFoundError();
  }

  const normPhone = validated.phone !== undefined ? normalizePhone(validated.phone) : customer.phone;
  const normEmail = validated.email !== undefined ? validated.email?.trim().toLowerCase() || null : customer.email;

  // If contact info changed, verify no collisions
  if (
    (normPhone !== customer.phone || normEmail !== customer.email) &&
    !validated.forceUpdate
  ) {
    const dupCheck = await checkCustomerDuplicate(context.tenantId, {
      phone: normPhone,
      email: normEmail,
      name: validated.name || customer.name,
    });

    const conflictingOther = dupCheck.conflictingCustomers?.find((c) => c.id !== customerId);
    if (conflictingOther) {
      throw new CustomerConflictError(
        `Another customer with this ${conflictingOther.matchType} already exists in this workspace`,
        409,
        conflictingOther.id
      );
    }
  }

  const updated = await prisma.customer.update({
    where: { id: customerId },
    data: {
      name: validated.name !== undefined ? validated.name.trim() : undefined,
      phone: normPhone,
      email: normEmail,
    },
    include: {
      addresses: { orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }] },
    },
  });

  return updated;
}

/**
 * TASK 1: List and Search Customers with Pagination & Metrics
 */
export async function listCustomers(
  userId: string,
  tenantSlug: string,
  queryParams: unknown
): Promise<CustomerListResult> {
  const context = await assertTenantAccess(userId, tenantSlug, READ_ROLES);
  const validated = listCustomersQuerySchema.parse(queryParams || {});

  const whereClause: Prisma.CustomerWhereInput = {
    tenantId: context.tenantId,
  };

  if (validated.search) {
    const term = validated.search.trim();
    const phoneVariants = getPhoneVariants(term);

    whereClause.OR = [
      { name: { contains: term, mode: "insensitive" } },
      { email: { contains: term, mode: "insensitive" } },
      { phone: { contains: term, mode: "insensitive" } },
      ...(phoneVariants.length > 0 ? [{ phone: { in: phoneVariants } }] : []),
    ];
  }

  const total = await prisma.customer.count({ where: whereClause });
  const totalPages = Math.ceil(total / validated.limit) || 1;
  const skip = (validated.page - 1) * validated.limit;

  // Query customers with their addresses and orders for metric aggregation
  const customers = await prisma.customer.findMany({
    where: whereClause,
    skip,
    take: validated.limit,
    orderBy: { createdAt: validated.sortOrder },
    include: {
      addresses: {
        orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
      },
      orders: {
        select: {
          id: true,
          orderStatus: true,
          totalAmount: true,
          createdAt: true,
        },
      },
    },
  });

  // Calculate metrics per customer
  const enrichedCustomers: CustomerWithMetrics[] = customers.map((c) => {
    const activeOrders = c.orders.filter(
      (o) => o.orderStatus !== "CANCELLED" && o.orderStatus !== "REJECTED"
    );
    const totalSpent = activeOrders.reduce(
      (acc, o) => acc.add(o.totalAmount),
      new Prisma.Decimal(0)
    );
    const totalOrders = c.orders.length;
    const lastOrderDate = c.orders.length > 0
      ? c.orders.reduce((latest, o) => (o.createdAt > latest ? o.createdAt : latest), c.orders[0].createdAt)
      : null;

    const defaultAddr = c.addresses.find((a) => a.isDefault) || c.addresses[0] || null;

    return {
      id: c.id,
      tenantId: c.tenantId,
      name: c.name,
      email: c.email,
      phone: c.phone,
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
      addressesCount: c.addresses.length,
      ordersCount: totalOrders,
      metrics: {
        totalOrders,
        totalSpent: totalSpent.toNumber(),
        lastOrderDate,
        averageOrderValue: totalOrders > 0 ? totalSpent.div(totalOrders).toNumber() : 0,
      },
      defaultAddress: defaultAddr
        ? {
            id: defaultAddr.id,
            fullName: defaultAddr.fullName,
            phone: defaultAddr.phone,
            addressLine1: defaultAddr.addressLine1,
            addressLine2: defaultAddr.addressLine2,
            city: defaultAddr.city,
            state: defaultAddr.state,
            country: defaultAddr.country,
            pincode: defaultAddr.pincode,
          }
        : null,
    };
  });

  // Sort if requested by calculated metrics
  if (validated.sortBy === "name") {
    enrichedCustomers.sort((a, b) =>
      validated.sortOrder === "asc" ? a.name.localeCompare(b.name) : b.name.localeCompare(a.name)
    );
  } else if (validated.sortBy === "ordersCount") {
    enrichedCustomers.sort((a, b) =>
      validated.sortOrder === "asc"
        ? a.metrics.totalOrders - b.metrics.totalOrders
        : b.metrics.totalOrders - a.metrics.totalOrders
    );
  } else if (validated.sortBy === "totalSpent") {
    enrichedCustomers.sort((a, b) => {
      const spentA = Number(a.metrics.totalSpent);
      const spentB = Number(b.metrics.totalSpent);
      return validated.sortOrder === "asc" ? spentA - spentB : spentB - spentA;
    });
  }

  // Workspace-level Customer KPI summary
  const allWorkspaceCustomers = await prisma.customer.findMany({
    where: { tenantId: context.tenantId },
    select: {
      id: true,
      orders: {
        select: {
          orderStatus: true,
          totalAmount: true,
        },
      },
    },
  });

  const totalWorkspaceCustomers = allWorkspaceCustomers.length;
  let activeCustomersWithOrders = 0;
  let totalRevenueDecimal = new Prisma.Decimal(0);

  for (const c of allWorkspaceCustomers) {
    if (c.orders.length > 0) activeCustomersWithOrders++;
    for (const o of c.orders) {
      if (o.orderStatus !== "CANCELLED" && o.orderStatus !== "REJECTED") {
        totalRevenueDecimal = totalRevenueDecimal.add(o.totalAmount);
      }
    }
  }

  return {
    customers: enrichedCustomers,
    pagination: {
      page: validated.page,
      limit: validated.limit,
      total,
      totalPages,
      hasMore: validated.page < totalPages,
    },
    summary: {
      totalCustomers: totalWorkspaceCustomers,
      activeCustomersWithOrders,
      totalRevenue: totalRevenueDecimal.toFixed(2),
    },
  };
}

/**
 * TASK 1: Retrieve Customer Order History
 */
export async function getCustomerOrderHistory(
  userId: string,
  tenantSlug: string,
  customerId: string,
  pagination?: { page?: number; limit?: number }
) {
  const context = await assertTenantAccess(userId, tenantSlug, READ_ROLES);

  const customer = await prisma.customer.findUnique({
    where: { id: customerId },
  });

  if (!customer || customer.tenantId !== context.tenantId) {
    throw new CustomerNotFoundError();
  }

  const page = Math.max(1, pagination?.page || 1);
  const limit = Math.min(100, Math.max(1, pagination?.limit || 20));
  const skip = (page - 1) * limit;

  const total = await prisma.order.count({
    where: {
      customerId,
      tenantId: context.tenantId,
    },
  });

  const orders = await prisma.order.findMany({
    where: {
      customerId,
      tenantId: context.tenantId,
    },
    skip,
    take: limit,
    orderBy: { createdAt: "desc" },
    include: {
      items: true,
      payments: true,
      statusHistory: { orderBy: { createdAt: "desc" }, take: 3 },
    },
  });

  return {
    orders,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
      hasMore: page * limit < total,
    },
  };
}

/**
 * TASK 4: Retrieve Customer Addresses
 */
export async function getCustomerAddresses(
  userId: string,
  tenantSlug: string,
  customerId: string
) {
  const context = await assertTenantAccess(userId, tenantSlug, READ_ROLES);

  const customer = await prisma.customer.findUnique({
    where: { id: customerId },
  });

  if (!customer || customer.tenantId !== context.tenantId) {
    throw new CustomerNotFoundError();
  }

  const addresses = await prisma.customerAddress.findMany({
    where: {
      customerId,
      tenantId: context.tenantId,
    },
    orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
  });

  return addresses;
}

/**
 * TASK 4: Add Address to Customer
 * If this is the customer's first address, or if isDefault is true,
 * atomically ensures default uniqueness.
 */
export async function addCustomerAddress(
  userId: string,
  tenantSlug: string,
  customerId: string,
  input: unknown
) {
  const context = await assertTenantAccess(userId, tenantSlug, WRITE_ROLES);
  const validated = customerAddressSchema.parse(input);

  const customer = await prisma.customer.findUnique({
    where: { id: customerId },
    include: { addresses: { select: { id: true } } },
  });

  if (!customer || customer.tenantId !== context.tenantId) {
    throw new CustomerNotFoundError();
  }

  const isFirstAddress = customer.addresses.length === 0;
  const shouldBeDefault = validated.isDefault || isFirstAddress;

  return await prisma.$transaction(async (tx) => {
    if (shouldBeDefault) {
      await tx.customerAddress.updateMany({
        where: { customerId, tenantId: context.tenantId },
        data: { isDefault: false },
      });
    }

    const created = await tx.customerAddress.create({
      data: {
        tenantId: context.tenantId,
        customerId,
        fullName: validated.fullName.trim(),
        phone: validated.phone,
        addressLine1: validated.addressLine1.trim(),
        addressLine2: validated.addressLine2 ? validated.addressLine2.trim() : null,
        city: validated.city.trim(),
        state: validated.state.trim(),
        country: validated.country.trim() || "IN",
        pincode: validated.pincode.trim(),
        addressType: validated.addressType || "SHIPPING",
        isDefault: shouldBeDefault,
      },
    });

    return created;
  });
}

/**
 * TASK 4: Edit Customer Address
 * Historical orders snapshot delivery address; editing this address
 * never alters existing orders.
 */
export async function updateCustomerAddress(
  userId: string,
  tenantSlug: string,
  customerId: string,
  addressId: string,
  input: unknown
) {
  const context = await assertTenantAccess(userId, tenantSlug, WRITE_ROLES);
  const validated = updateCustomerAddressSchema.parse(input);

  const address = await prisma.customerAddress.findUnique({
    where: { id: addressId },
  });

  if (
    !address ||
    address.customerId !== customerId ||
    address.tenantId !== context.tenantId
  ) {
    throw new CustomerAddressNotFoundError();
  }

  return await prisma.$transaction(async (tx) => {
    if (validated.isDefault === true) {
      await tx.customerAddress.updateMany({
        where: { customerId, tenantId: context.tenantId, id: { not: addressId } },
        data: { isDefault: false },
      });
    }

    const updated = await tx.customerAddress.update({
      where: { id: addressId },
      data: {
        fullName: validated.fullName?.trim(),
        phone: validated.phone,
        addressLine1: validated.addressLine1?.trim(),
        addressLine2: validated.addressLine2 !== undefined ? (validated.addressLine2 ? validated.addressLine2.trim() : null) : undefined,
        city: validated.city?.trim(),
        state: validated.state?.trim(),
        country: validated.country?.trim(),
        pincode: validated.pincode?.trim(),
        addressType: validated.addressType,
        isDefault: validated.isDefault,
      },
    });

    return updated;
  });
}

/**
 * TASK 4: Safe Delete Address
 * If deleted address was default and other addresses remain, sets the most recent
 * remaining address as default.
 */
export async function deleteCustomerAddress(
  userId: string,
  tenantSlug: string,
  customerId: string,
  addressId: string
) {
  const context = await assertTenantAccess(userId, tenantSlug, WRITE_ROLES);

  const address = await prisma.customerAddress.findUnique({
    where: { id: addressId },
  });

  if (
    !address ||
    address.customerId !== customerId ||
    address.tenantId !== context.tenantId
  ) {
    throw new CustomerAddressNotFoundError();
  }

  return await prisma.$transaction(async (tx) => {
    await tx.customerAddress.delete({
      where: { id: addressId },
    });

    // If it was default, reassign default to most recent remaining address
    if (address.isDefault) {
      const remaining = await tx.customerAddress.findFirst({
        where: { customerId, tenantId: context.tenantId },
        orderBy: { createdAt: "desc" },
      });

      if (remaining) {
        await tx.customerAddress.update({
          where: { id: remaining.id },
          data: { isDefault: true },
        });
      }
    }

    return { success: true, deletedAddressId: addressId };
  });
}

/**
 * TASK 4: Set Default Address
 */
export async function setDefaultCustomerAddress(
  userId: string,
  tenantSlug: string,
  customerId: string,
  addressId: string
) {
  const context = await assertTenantAccess(userId, tenantSlug, WRITE_ROLES);

  const address = await prisma.customerAddress.findUnique({
    where: { id: addressId },
  });

  if (
    !address ||
    address.customerId !== customerId ||
    address.tenantId !== context.tenantId
  ) {
    throw new CustomerAddressNotFoundError();
  }

  return await prisma.$transaction(async (tx) => {
    await tx.customerAddress.updateMany({
      where: { customerId, tenantId: context.tenantId },
      data: { isDefault: false },
    });

    const updated = await tx.customerAddress.update({
      where: { id: addressId },
      data: { isDefault: true },
    });

    return updated;
  });
}
