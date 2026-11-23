import { prisma } from "@/lib/prisma";
import { TenantRole, type Tenant, type TenantMembership } from "@prisma/client";

export class TenantAccessDeniedError extends Error {
  constructor(message: string = "Access to workspace denied", public statusCode: number = 403) {
    super(message);
    this.name = "TenantAccessDeniedError";
  }
}

export class TenantNotFoundError extends Error {
  constructor(message: string = "Workspace not found", public statusCode: number = 404) {
    super(message);
    this.name = "TenantNotFoundError";
  }
}

export interface VerifiedTenantContext {
  tenant: Tenant;
  membership: TenantMembership;
  tenantId: string;
  role: TenantRole;
}

/**
 * Validates and resolves active tenant access based on the authenticated user's
 * database-verified membership. Never trusts client-supplied tenant_id.
 *
 * @param userId - ID of authenticated user (from validated JWT session)
 * @param tenantIdOrSlug - Identifier or URL slug of the targeted workspace
 * @param allowedRoles - Optional list of authorized roles (defaults to any active member)
 */
export async function assertTenantAccess(
  userId: string,
  tenantIdOrSlug: string,
  allowedRoles?: TenantRole[]
): Promise<VerifiedTenantContext> {
  if (!userId) {
    throw new TenantAccessDeniedError("User must be authenticated", 401);
  }

  if (!tenantIdOrSlug) {
    throw new TenantNotFoundError("Workspace identifier must be provided", 400);
  }

  // Find membership linking user to tenant (lookup by tenantId or unique slug)
  const membership = await prisma.tenantMembership.findFirst({
    where: {
      userId,
      tenant: {
        OR: [{ id: tenantIdOrSlug }, { slug: tenantIdOrSlug }],
      },
    },
    include: {
      tenant: true,
    },
  });

  if (!membership || !membership.tenant) {
    // Return 403 to prevent enumeration and cross-tenant leakage
    throw new TenantAccessDeniedError("You do not have access to this workspace", 403);
  }

  // Enforce Role-Based Access Control if specified
  if (allowedRoles && allowedRoles.length > 0) {
    if (!allowedRoles.includes(membership.role)) {
      throw new TenantAccessDeniedError(
        `Insufficient permissions: required ${allowedRoles.join(" or ")}, but your role is ${membership.role}`,
        403
      );
    }
  }

  return {
    tenant: membership.tenant,
    membership,
    tenantId: membership.tenant.id,
    role: membership.role,
  };
}

/**
 * Factory for creating a tenant-scoped Prisma query client.
 * Enforces `tenantId` in every query and mutation to prevent cross-tenant data leakage.
 */
export function getTenantPrisma(verifiedTenantId: string) {
  if (!verifiedTenantId) {
    throw new Error("Cannot instantiate Tenant Prisma without a verified tenantId");
  }

  return prisma.$extends({
    query: {
      product: {
        async $allOperations({ args, query }) {
          (args as Record<string, unknown>).where = {
            ...((args as Record<string, unknown>).where as object),
            tenantId: verifiedTenantId,
          };
          return query(args);
        },
      },
      productVariant: {
        async $allOperations({ args, query }) {
          (args as Record<string, unknown>).where = {
            ...((args as Record<string, unknown>).where as object),
            tenantId: verifiedTenantId,
          };
          return query(args);
        },
      },
      productImage: {
        async $allOperations({ args, query }) {
          (args as Record<string, unknown>).where = {
            ...((args as Record<string, unknown>).where as object),
            tenantId: verifiedTenantId,
          };
          return query(args);
        },
      },
      businessProfile: {
        async $allOperations({ args, query }) {
          (args as Record<string, unknown>).where = {
            ...((args as Record<string, unknown>).where as object),
            tenantId: verifiedTenantId,
          };
          return query(args);
        },
      },
      businessPolicy: {
        async $allOperations({ args, query }) {
          (args as Record<string, unknown>).where = {
            ...((args as Record<string, unknown>).where as object),
            tenantId: verifiedTenantId,
          };
          return query(args);
        },
      },
      tenantMembership: {
        async $allOperations({ args, query }) {
          (args as Record<string, unknown>).where = {
            ...((args as Record<string, unknown>).where as object),
            tenantId: verifiedTenantId,
          };
          return query(args);
        },
      },
      customer: {
        async $allOperations({ args, query }) {
          (args as Record<string, unknown>).where = {
            ...((args as Record<string, unknown>).where as object),
            tenantId: verifiedTenantId,
          };
          return query(args);
        },
      },
      customerAddress: {
        async $allOperations({ args, query }) {
          (args as Record<string, unknown>).where = {
            ...((args as Record<string, unknown>).where as object),
            tenantId: verifiedTenantId,
          };
          return query(args);
        },
      },
      order: {
        async $allOperations({ args, query }) {
          (args as Record<string, unknown>).where = {
            ...((args as Record<string, unknown>).where as object),
            tenantId: verifiedTenantId,
          };
          return query(args);
        },
      },
      orderItem: {
        async $allOperations({ args, query }) {
          (args as Record<string, unknown>).where = {
            ...((args as Record<string, unknown>).where as object),
            tenantId: verifiedTenantId,
          };
          return query(args);
        },
      },
      orderStatusHistory: {
        async $allOperations({ args, query }) {
          (args as Record<string, unknown>).where = {
            ...((args as Record<string, unknown>).where as object),
            tenantId: verifiedTenantId,
          };
          return query(args);
        },
      },
      orderPayment: {
        async $allOperations({ args, query }) {
          (args as Record<string, unknown>).where = {
            ...((args as Record<string, unknown>).where as object),
            tenantId: verifiedTenantId,
          };
          return query(args);
        },
      },
      orderReservationLink: {
        async $allOperations({ args, query }) {
          (args as Record<string, unknown>).where = {
            ...((args as Record<string, unknown>).where as object),
            tenantId: verifiedTenantId,
          };
          return query(args);
        },
      },
    },
  });
}

