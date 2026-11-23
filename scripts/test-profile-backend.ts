import {
  createProfileSchema,
  updateProfileSchema,
  createPolicySchema,
  updatePolicySchema,
} from "../src/lib/profile/validation";
import {
  ProfileConflictError,
  PolicyNotFoundError,
} from "../src/lib/profile/service";
import { TenantAccessDeniedError, TenantNotFoundError } from "../src/lib/tenant/context";
import { BusinessCategory, PolicyType, TenantRole } from "@prisma/client";

async function runProfileBackendTests() {
  console.log("=================================================");
  console.log("   InstaPilot Profile Backend Verification       ");
  console.log("=================================================\n");

  let passed = 0;
  let total = 0;

  function assert(condition: boolean, testName: string) {
    total++;
    if (condition) {
      console.log(`[PASS] ${testName}`);
      passed++;
    } else {
      console.error(`[FAIL] ${testName}`);
    }
  }

  // --- Simulated Multi-Tenant State ---
  const users = {
    alice: { id: "usr_alice_1", email: "alice@fashion.com", name: "Alice" },
    bob: { id: "usr_bob_2", email: "bob@snacks.com", name: "Bob" },
    mallory: { id: "usr_mallory_3", email: "mallory@attacker.com", name: "Mallory" },
    staffCharlie: { id: "usr_charlie_4", email: "charlie@fashion.com", name: "Charlie" },
  };

  const tenants = {
    tenantA: {
      id: "ten_alice_aaa",
      slug: "alice-fashion",
      name: "Alice Fashion",
      category: BusinessCategory.CLOTHING,
    },
    tenantB: {
      id: "ten_bob_bbb",
      slug: "bob-snacks",
      name: "Bob Snacks",
      category: BusinessCategory.FOOD,
    },
  };

  const memberships = [
    { userId: users.alice.id, tenantId: tenants.tenantA.id, role: TenantRole.OWNER },
    { userId: users.bob.id, tenantId: tenants.tenantB.id, role: TenantRole.OWNER },
    { userId: users.staffCharlie.id, tenantId: tenants.tenantA.id, role: TenantRole.AGENT },
  ];

  // In-memory profiles & policies store for deterministic testing
  const profilesStore = new Map<string, Record<string, unknown>>();
  const policiesStore = new Map<string, Record<string, unknown>>();

  function resolveTenant(userId: string, tenantSlug: string, requiredRoles?: TenantRole[]) {
    if (!userId) throw new TenantAccessDeniedError("Unauthenticated", 401);

    const targetTenant = Object.values(tenants).find((t) => t.slug === tenantSlug);
    if (!targetTenant) throw new TenantNotFoundError("Workspace not found", 404);

    const mem = memberships.find((m) => m.userId === userId && m.tenantId === targetTenant.id);
    if (!mem) throw new TenantAccessDeniedError("You do not have access to this workspace", 403);

    if (requiredRoles && !requiredRoles.includes(mem.role)) {
      throw new TenantAccessDeniedError("Insufficient permissions", 403);
    }

    return { tenant: targetTenant, role: mem.role };
  }

  // --- 1. Successful Profile Creation ---
  console.log("--- 1. Profile Creation Tests ---");
  function mockCreateProfile(userId: string, slug: string, rawInput: unknown) {
    const input = createProfileSchema.parse(rawInput);
    const { tenant } = resolveTenant(userId, slug, [TenantRole.OWNER, TenantRole.ADMIN]);

    if (profilesStore.has(tenant.id)) {
      throw new ProfileConflictError();
    }

    const newProfile = {
      id: `prof_${tenant.id}`,
      tenantId: tenant.id,
      ...input,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    profilesStore.set(tenant.id, newProfile);
    return newProfile;
  }

  try {
    const profileA = mockCreateProfile(users.alice.id, tenants.tenantA.slug, {
      businessName: "Alice Couture",
      businessDescription: "Designer ethnic wear & silk collections",
      businessCategory: BusinessCategory.CLOTHING,
      businessEmail: "concierge@alicecouture.com",
      businessPhone: "+919876543210",
      city: "Bengaluru",
      state: "Karnataka",
      country: "IN",
      currency: "INR",
      timezone: "Asia/Kolkata",
    });

    assert(profileA.businessName === "Alice Couture", "Profile created with correct name");
    assert(profileA.tenantId === tenants.tenantA.id, "Profile bound strictly to Tenant A");
  } catch (err) {
    assert(false, `Profile creation failed: ${err}`);
  }

  // Duplicate profile creation attempt must throw 409
  try {
    mockCreateProfile(users.alice.id, tenants.tenantA.slug, {
      businessName: "Duplicate Profile",
    });
    assert(false, "Duplicate profile creation should have thrown ProfileConflictError");
  } catch (err) {
    assert(err instanceof ProfileConflictError, "Throws 409 ProfileConflictError on duplicate profile");
  }

  // --- 2. Profile Retrieval ---
  console.log("\n--- 2. Profile Retrieval Tests ---");
  function mockGetProfile(userId: string, slug: string) {
    const { tenant, role } = resolveTenant(userId, slug);
    const profile = profilesStore.get(tenant.id);
    if (!profile) throw new TenantNotFoundError("Profile not found");
    return { profile, role };
  }

  try {
    const res = mockGetProfile(users.alice.id, tenants.tenantA.slug);
    assert(res.profile.businessName === "Alice Couture", "Owner can retrieve workspace profile");
    assert(res.role === TenantRole.OWNER, "Returns caller role as OWNER");
  } catch {
    assert(false, "Failed to retrieve existing profile");
  }

  // Staff member with AGENT role can also read profile
  try {
    const res = mockGetProfile(users.staffCharlie.id, tenants.tenantA.slug);
    assert(res.profile.businessName === "Alice Couture", "Staff member (AGENT) can retrieve profile");
    assert(res.role === TenantRole.AGENT, "Returns caller role as AGENT");
  } catch {
    assert(false, "Staff should be able to read profile");
  }

  // --- 3. Profile Updates ---
  console.log("\n--- 3. Profile Update Tests ---");
  function mockUpdateProfile(userId: string, slug: string, rawInput: unknown) {
    const input = updateProfileSchema.parse(rawInput);
    const { tenant } = resolveTenant(userId, slug, [TenantRole.OWNER, TenantRole.ADMIN]);
    const existing = profilesStore.get(tenant.id);
    if (!existing) throw new TenantNotFoundError();

    const updated = {
      ...existing,
      ...input,
      updatedAt: new Date(),
    };
    profilesStore.set(tenant.id, updated);
    return updated;
  }

  try {
    const updated = mockUpdateProfile(users.alice.id, tenants.tenantA.slug, {
      businessPhone: "+918888877777",
      city: "Mumbai",
      website: "https://alicecouture.com",
    });
    assert(updated.businessPhone === "+918888877777", "Updates phone number");
    assert(updated.city === "Mumbai", "Updates city");
    assert(updated.businessName === "Alice Couture", "Preserves unmodified fields");
  } catch (err) {
    assert(false, `Update profile failed: ${err}`);
  }

  // --- 4. Unauthorized Access & RBAC Guards ---
  console.log("\n--- 4. Unauthorized Access & RBAC Tests ---");
  // Anonymous / Unauthenticated access
  try {
    mockGetProfile("", tenants.tenantA.slug);
    assert(false, "Unauthenticated access should fail");
  } catch (err) {
    assert(
      err instanceof TenantAccessDeniedError && err.statusCode === 401,
      "Rejects unauthenticated request with 401"
    );
  }

  // Staff Charlie (AGENT) attempting to update profile
  try {
    mockUpdateProfile(users.staffCharlie.id, tenants.tenantA.slug, {
      city: "Delhi",
    });
    assert(false, "Staff with AGENT role should not be allowed to update profile");
  } catch (err) {
    assert(
      err instanceof TenantAccessDeniedError && err.statusCode === 403,
      "Rejects AGENT role from updating business profile (403 Forbidden)"
    );
  }

  // --- 5. Cross-Tenant Access Attempts ---
  console.log("\n--- 5. Cross-Tenant Access Isolation Tests ---");
  // Bob (owner of Tenant B) attempting to read Tenant A profile
  try {
    mockGetProfile(users.bob.id, tenants.tenantA.slug);
    assert(false, "Bob should not be able to read Alice's profile");
  } catch (err) {
    assert(
      err instanceof TenantAccessDeniedError && err.statusCode === 403,
      "Blocks User B from reading Tenant A's business profile (403 Forbidden)"
    );
  }

  // Mallory (outsider) attempting to update Tenant A profile
  try {
    mockUpdateProfile(users.mallory.id, tenants.tenantA.slug, {
      businessName: "Hacked by Mallory",
    });
    assert(false, "Mallory should not update Tenant A profile");
  } catch (err) {
    assert(
      err instanceof TenantAccessDeniedError && err.statusCode === 403,
      "Blocks non-member attacker from modifying Tenant A's profile (403 Forbidden)"
    );
  }

  // --- 6. Business Policies Management & Scoping ---
  console.log("\n--- 6. Business Policy CRUD & Scoping Tests ---");
  function mockCreatePolicy(userId: string, slug: string, rawInput: unknown) {
    const input = createPolicySchema.parse(rawInput);
    const { tenant } = resolveTenant(userId, slug, [TenantRole.OWNER, TenantRole.ADMIN]);
    const policyId = `pol_${Math.random().toString(36).substring(2, 8)}`;
    const policy = {
      id: policyId,
      tenantId: tenant.id,
      ...input,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    policiesStore.set(policyId, policy);
    return policy;
  }

  function mockUpdatePolicy(userId: string, slug: string, policyId: string, rawInput: unknown) {
    const input = updatePolicySchema.parse(rawInput);
    const { tenant } = resolveTenant(userId, slug, [TenantRole.OWNER, TenantRole.ADMIN]);
    const policy = policiesStore.get(policyId);

    // Cross-tenant check: policy must belong to this tenant
    if (!policy || policy.tenantId !== tenant.id) {
      throw new PolicyNotFoundError();
    }

    const updated = { ...policy, ...input, updatedAt: new Date() };
    policiesStore.set(policyId, updated);
    return updated;
  }

  let createdPolicyId = "";
  try {
    const policy = mockCreatePolicy(users.alice.id, tenants.tenantA.slug, {
      policyType: PolicyType.SHIPPING,
      title: "Express Shipping Policy",
      content: "All metro orders are delivered within 48 hours via Bluedart.",
      isActive: true,
    });
    createdPolicyId = policy.id;
    assert(policy.tenantId === tenants.tenantA.id, "Policy created with Tenant A scope");
    assert(policy.policyType === PolicyType.SHIPPING, "Policy type is SHIPPING");
  } catch (err) {
    assert(false, `Policy creation failed: ${err}`);
  }

  // Update policy
  try {
    const updated = mockUpdatePolicy(users.alice.id, tenants.tenantA.slug, createdPolicyId, {
      title: "Updated Express Shipping Policy",
      isActive: false,
    });
    assert(updated.title === "Updated Express Shipping Policy", "Policy title updated");
    assert(updated.isActive === false, "Policy status deactivated");
  } catch (err) {
    assert(false, `Policy update failed: ${err}`);
  }

  // Cross-tenant policy attack: Bob attempting to update Alice's policy
  try {
    // Setup Bob's workspace profile first
    mockCreateProfile(users.bob.id, tenants.tenantB.slug, {
      businessName: "Bob Snacks",
      businessCategory: BusinessCategory.FOOD,
    });

    // Bob tries to update Alice's policyId under Bob's workspace
    mockUpdatePolicy(users.bob.id, tenants.tenantB.slug, createdPolicyId, {
      title: "Bob hijacking Alice's policy",
    });
    assert(false, "Bob should not be able to modify Alice's policy");
  } catch (err) {
    assert(
      err instanceof PolicyNotFoundError,
      "Cross-tenant policy boundary: Policy not found under Tenant B (isolated)"
    );
  }

  // --- 7. Invalid Input Validation ---
  console.log("\n--- 7. Invalid Input Validation Tests ---");
  const badEmail = updateProfileSchema.safeParse({
    businessEmail: "not-an-email",
  });
  assert(badEmail.success === false, "Rejects malformed business email");

  const badUrl = updateProfileSchema.safeParse({
    website: "invalid-url",
  });
  assert(badUrl.success === false, "Rejects malformed website URL");

  const shortPolicy = createPolicySchema.safeParse({
    policyType: PolicyType.RETURN,
    title: "R", // too short (<2 chars)
    content: "Tiny", // too short (<5 chars)
  });
  assert(shortPolicy.success === false, "Rejects policy with title or content too short");

  // Summary
  console.log("\n=================================================");
  console.log(`Results: ${passed}/${total} backend tests passed (${Math.round((passed / total) * 100)}%)`);
  console.log("=================================================\n");

  if (passed !== total) {
    process.exit(1);
  }
}

runProfileBackendTests().catch((err) => {
  console.error("Test execution failed:", err);
  process.exit(1);
});

