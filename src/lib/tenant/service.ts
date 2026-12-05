import { cache } from "react";
import { prisma } from "@/lib/prisma";
import { BusinessCategory, TenantRole } from "@prisma/client";
import { assertTenantAccess, TenantAccessDeniedError } from "./context";
import { z } from "zod";

export const createTenantSchema = z.object({
  name: z
    .string()
    .min(2, "Workspace name must be at least 2 characters")
    .max(50, "Workspace name cannot exceed 50 characters")
    .trim(),
  slug: z
    .string()
    .min(2, "Workspace slug must be at least 2 characters")
    .max(40, "Workspace slug cannot exceed 40 characters")
    .regex(/^[a-z0-9-]+$/, "Slug can only contain lowercase letters, numbers, and hyphens")
    .optional(),
  category: z.nativeEnum(BusinessCategory).default(BusinessCategory.OTHER),
});

export const addMemberSchema = z.object({
  email: z.string().email("Valid email required").toLowerCase().trim(),
  role: z.nativeEnum(TenantRole).default(TenantRole.AGENT),
});

export type CreateTenantInput = z.infer<typeof createTenantSchema>;
export type AddMemberInput = z.infer<typeof addMemberSchema>;

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, "")
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Creates a new business workspace and assigns the calling user as OWNER.
 * Wrapped in a database transaction to guarantee atomic ownership.
 */
export async function createTenantWorkspace(
  userId: string,
  input: CreateTenantInput
) {
  const validated = createTenantSchema.parse(input);
  let baseSlug = validated.slug ? slugify(validated.slug) : slugify(validated.name);

  if (!baseSlug) {
    baseSlug = `shop-${Math.random().toString(36).substring(2, 7)}`;
  }

  // Ensure unique slug
  let finalSlug = baseSlug;
  let counter = 1;
  while (await prisma.tenant.findUnique({ where: { slug: finalSlug } })) {
    finalSlug = `${baseSlug}-${counter}`;
    counter++;
  }

  return prisma.$transaction(async (tx) => {
    const tenant = await tx.tenant.create({
      data: {
        name: validated.name,
        slug: finalSlug,
        category: validated.category,
      },
    });

    const membership = await tx.tenantMembership.create({
      data: {
        userId,
        tenantId: tenant.id,
        role: TenantRole.OWNER,
      },
    });

    await tx.businessProfile.create({
      data: {
        tenantId: tenant.id,
        businessName: validated.name,
        businessCategory: validated.category,
      },
    });

    return {
      tenant,
      membership,
    };
  });
}

/**
 * Lightweight workspace options for navigation shell / switcher (no count subqueries).
 * Memoized per server request via React.cache.
 */
export const getUserWorkspaceOptions = cache(async (userId: string) => {
  const memberships = await prisma.tenantMembership.findMany({
    where: { userId },
    select: {
      role: true,
      tenant: {
        select: {
          id: true,
          name: true,
          slug: true,
          category: true,
        },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  return memberships.map((m) => ({
    id: m.tenant.id,
    name: m.tenant.name,
    slug: m.tenant.slug,
    category: m.tenant.category,
    role: m.role,
  }));
});

/**
 * Retrieves all business workspaces accessible by the authenticated user.
 */
export async function getUserWorkspaces(userId: string) {
  const memberships = await prisma.tenantMembership.findMany({
    where: { userId },
    include: {
      tenant: {
        select: {
          id: true,
          name: true,
          slug: true,
          category: true,
          createdAt: true,
          _count: {
            select: {
              memberships: true,
              products: true,
            },
          },
        },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  return memberships.map((m) => ({
    id: m.tenant.id,
    name: m.tenant.name,
    slug: m.tenant.slug,
    category: m.tenant.category,
    role: m.role,
    createdAt: m.tenant.createdAt,
    stats: {
      membersCount: m.tenant._count.memberships,
      productsCount: m.tenant._count.products,
    },
  }));
}

/**
 * Retrieves single workspace details verifying user membership on the server.
 */
export async function getWorkspaceDetails(userId: string, slug: string) {
  const context = await assertTenantAccess(userId, slug);

  const members = await prisma.tenantMembership.findMany({
    where: { tenantId: context.tenantId },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          image: true,
        },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  return {
    workspace: context.tenant,
    currentRole: context.role,
    members: members.map((m) => ({
      id: m.id,
      userId: m.user.id,
      name: m.user.name,
      email: m.user.email,
      role: m.role,
      joinedAt: m.createdAt,
    })),
  };
}

/**
 * Invites or attaches a staff member to an existing workspace.
 * Requires OWNER or ADMIN role.
 */
export async function addStaffMember(
  actingUserId: string,
  workspaceSlug: string,
  input: AddMemberInput
) {
  const validated = addMemberSchema.parse(input);

  // Require OWNER or ADMIN to invite members
  const context = await assertTenantAccess(actingUserId, workspaceSlug, [
    TenantRole.OWNER,
    TenantRole.ADMIN,
  ]);

  const targetUser = await prisma.user.findUnique({
    where: { email: validated.email },
    select: { id: true, name: true, email: true },
  });

  if (!targetUser) {
    throw new TenantAccessDeniedError(
      `No user found with email ${validated.email}. User must register first.`,
      404
    );
  }

  // Check if target user is already a member
  const existingMembership = await prisma.tenantMembership.findUnique({
    where: {
      userId_tenantId: {
        userId: targetUser.id,
        tenantId: context.tenantId,
      },
    },
  });

  if (existingMembership) {
    throw new TenantAccessDeniedError(
      "User is already a member of this workspace",
      409
    );
  }

  const newMembership = await prisma.tenantMembership.create({
    data: {
      userId: targetUser.id,
      tenantId: context.tenantId,
      role: validated.role,
    },
    include: {
      user: {
        select: { id: true, name: true, email: true },
      },
    },
  });

  return newMembership;
}

