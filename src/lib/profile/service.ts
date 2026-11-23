import { prisma } from "@/lib/prisma";
import { assertTenantAccess, TenantNotFoundError } from "@/lib/tenant/context";
import { PolicyType, TenantRole } from "@prisma/client";
import {
  createProfileSchema,
  updateProfileSchema,
  createPolicySchema,
  updatePolicySchema,
  type CreateProfileInput,
  type UpdateProfileInput,
  type CreatePolicyInput,
  type UpdatePolicyInput,
} from "./validation";

export {
  createProfileSchema,
  updateProfileSchema,
  createPolicySchema,
  updatePolicySchema,
  type CreateProfileInput,
  type UpdateProfileInput,
  type CreatePolicyInput,
  type UpdatePolicyInput,
};

export class ProfileConflictError extends Error {
  constructor(message: string = "Business profile already exists for this workspace") {
    super(message);
    this.name = "ProfileConflictError";
  }
}

export class PolicyNotFoundError extends Error {
  constructor(message: string = "Policy not found in this workspace") {
    super(message);
    this.name = "PolicyNotFoundError";
  }
}

/**
 * Creates a business profile for an authorized workspace.
 * Requires OWNER or ADMIN role. Resolves active tenant from verified membership.
 */
export async function createBusinessProfile(
  userId: string,
  tenantSlug: string,
  input: CreateProfileInput
) {
  const validated = createProfileSchema.parse(input);

  const context = await assertTenantAccess(userId, tenantSlug, [
    TenantRole.OWNER,
    TenantRole.ADMIN,
  ]);

  const existing = await prisma.businessProfile.findUnique({
    where: { tenantId: context.tenantId },
  });

  if (existing) {
    throw new ProfileConflictError();
  }

  const profile = await prisma.businessProfile.create({
    data: {
      tenantId: context.tenantId,
      businessName: validated.businessName,
      businessDescription: validated.businessDescription,
      businessCategory: validated.businessCategory,
      businessEmail: validated.businessEmail || null,
      businessPhone: validated.businessPhone || null,
      website: validated.website || null,
      address: validated.address,
      city: validated.city,
      state: validated.state,
      country: validated.country,
      pincode: validated.pincode,
      currency: validated.currency,
      timezone: validated.timezone,
      defaultLanguage: validated.defaultLanguage,
    },
  });

  return profile;
}

/**
 * Retrieves the current business profile for an authorized workspace.
 * Resolves active tenant from verified membership.
 */
export async function getBusinessProfile(userId: string, tenantSlug: string) {
  const context = await assertTenantAccess(userId, tenantSlug);

  const profile = await prisma.businessProfile.findUnique({
    where: { tenantId: context.tenantId },
  });

  if (!profile) {
    throw new TenantNotFoundError("Business profile not found for this workspace");
  }

  return {
    profile,
    currentRole: context.role,
  };
}

/**
 * Updates business profile details for an authorized workspace.
 * Requires OWNER or ADMIN role. Never trusts client-supplied tenantId.
 */
export async function updateBusinessProfile(
  userId: string,
  tenantSlug: string,
  input: UpdateProfileInput
) {
  const validated = updateProfileSchema.parse(input);

  const context = await assertTenantAccess(userId, tenantSlug, [
    TenantRole.OWNER,
    TenantRole.ADMIN,
  ]);

  const updatedProfile = await prisma.businessProfile.upsert({
    where: { tenantId: context.tenantId },
    update: {
      ...validated,
      businessEmail: validated.businessEmail !== undefined ? (validated.businessEmail || null) : undefined,
      businessPhone: validated.businessPhone !== undefined ? (validated.businessPhone || null) : undefined,
      website: validated.website !== undefined ? (validated.website || null) : undefined,
    },
    create: {
      tenantId: context.tenantId,
      businessName: validated.businessName || context.tenant.name,
      businessCategory: validated.businessCategory || context.tenant.category,
      ...validated,
      businessEmail: validated.businessEmail || null,
      businessPhone: validated.businessPhone || null,
      website: validated.website || null,
    },
  });

  return updatedProfile;
}

/**
 * Retrieves business policies for an authorized workspace.
 */
export async function getBusinessPolicies(
  userId: string,
  tenantSlug: string,
  policyType?: PolicyType
) {
  const context = await assertTenantAccess(userId, tenantSlug);

  const policies = await prisma.businessPolicy.findMany({
    where: {
      tenantId: context.tenantId,
      ...(policyType ? { policyType } : {}),
    },
    orderBy: { createdAt: "asc" },
  });

  return {
    policies,
    currentRole: context.role,
  };
}

/**
 * Creates a business policy for an authorized workspace.
 * Requires OWNER or ADMIN role.
 */
export async function createBusinessPolicy(
  userId: string,
  tenantSlug: string,
  input: CreatePolicyInput
) {
  const validated = createPolicySchema.parse(input);

  const context = await assertTenantAccess(userId, tenantSlug, [
    TenantRole.OWNER,
    TenantRole.ADMIN,
  ]);

  const policy = await prisma.businessPolicy.create({
    data: {
      tenantId: context.tenantId,
      policyType: validated.policyType,
      title: validated.title,
      content: validated.content,
      isActive: validated.isActive,
    },
  });

  return policy;
}

/**
 * Updates a business policy for an authorized workspace.
 * Requires OWNER or ADMIN role. Enforces tenant boundary so policyId must belong to tenantId.
 */
export async function updateBusinessPolicy(
  userId: string,
  tenantSlug: string,
  policyId: string,
  input: UpdatePolicyInput
) {
  const validated = updatePolicySchema.parse(input);

  const context = await assertTenantAccess(userId, tenantSlug, [
    TenantRole.OWNER,
    TenantRole.ADMIN,
  ]);

  // Verify that policyId belongs to this specific tenant
  const existingPolicy = await prisma.businessPolicy.findFirst({
    where: {
      id: policyId,
      tenantId: context.tenantId,
    },
  });

  if (!existingPolicy) {
    throw new PolicyNotFoundError();
  }

  const updatedPolicy = await prisma.businessPolicy.update({
    where: { id: policyId },
    data: validated,
  });

  return updatedPolicy;
}
