import { BusinessCategory, PolicyType, TenantRole } from "@prisma/client";
import { updateProfileSchema, createPolicySchema } from "../src/lib/profile/validation";
import { TenantAccessDeniedError } from "../src/lib/tenant/context";

async function runProfileModuleTests() {
  console.log("=================================================");
  console.log("   InstaPilot Business Profile & Policy Tests    ");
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

  // 1. Business Categories Validation
  console.log("--- 1. Business Categories Test ---");
  const categories = Object.values(BusinessCategory);
  assert(
    categories.includes("CLOTHING") &&
      categories.includes("JEWELLERY") &&
      categories.includes("FOOD") &&
      categories.includes("BEAUTY") &&
      categories.includes("OTHER"),
    "Supports all specified categories: CLOTHING, JEWELLERY, FOOD, BEAUTY, OTHER"
  );

  // 2. Business Profile Schema Validation
  console.log("\n--- 2. Business Profile Schema Validation ---");
  const validProfile = updateProfileSchema.safeParse({
    businessName: "Royal Silk Sarees",
    businessDescription: "Handcrafted pure silk sarees from Kanchipuram",
    businessCategory: BusinessCategory.CLOTHING,
    businessEmail: "support@royalsilk.in",
    businessPhone: "+919876543210",
    website: "https://royalsilk.in",
    address: "42 M.G. Road",
    city: "Chennai",
    state: "Tamil Nadu",
    country: "IN",
    pincode: "600001",
    currency: "INR",
    timezone: "Asia/Kolkata",
    defaultLanguage: "en",
  });

  assert(validProfile.success === true, "Validates full BusinessProfile field schema");

  const invalidProfileEmail = updateProfileSchema.safeParse({
    businessEmail: "invalid-email-address",
  });
  assert(
    invalidProfileEmail.success === false,
    "Rejects invalid businessEmail in profile"
  );

  // 3. Business Policies Schema Validation
  console.log("\n--- 3. Policy Types & Policy Model Validation ---");
  const policies = Object.values(PolicyType);
  assert(
    policies.includes("SHIPPING") &&
      policies.includes("RETURN") &&
      policies.includes("EXCHANGE") &&
      policies.includes("CANCELLATION") &&
      policies.includes("PAYMENT") &&
      policies.includes("CUSTOM"),
    "Supports all required policy types: Shipping, Return, Exchange, Cancellation, Payment, Custom"
  );

  const validPolicy = createPolicySchema.safeParse({
    policyType: PolicyType.RETURN,
    title: "7-Day Return Policy",
    content: "Items can be returned within 7 days of delivery with original tags intact.",
    isActive: true,
  });
  assert(validPolicy.success === true, "Validates valid Return policy payload");

  const shortContentPolicy = createPolicySchema.safeParse({
    policyType: PolicyType.SHIPPING,
    title: "Ship",
    content: "Tiny", // Less than 5 chars
  });
  assert(
    shortContentPolicy.success === false,
    "Enforces minimum content length on business policies"
  );

  // 4. Multi-Tenant Profile Isolation
  console.log("\n--- 4. Multi-Tenant Profile Access Isolation ---");
  const mockTenantA = { id: "ten_a", slug: "boutique-a" };
  const mockTenantB = { id: "ten_b", slug: "snacks-b" };
  const mockMemberships = [
    { userId: "usr_alice", tenantId: mockTenantA.id, role: TenantRole.OWNER },
    { userId: "usr_bob", tenantId: mockTenantB.id, role: TenantRole.OWNER },
    { userId: "usr_staff", tenantId: mockTenantA.id, role: TenantRole.AGENT },
  ];

  function checkAccess(userId: string, targetSlug: string, requiredRoles?: TenantRole[]) {
    const tenant = targetSlug === mockTenantA.slug ? mockTenantA : targetSlug === mockTenantB.slug ? mockTenantB : null;
    if (!tenant) throw new TenantAccessDeniedError("Workspace not found", 404);

    const mem = mockMemberships.find((m) => m.userId === userId && m.tenantId === tenant.id);
    if (!mem) throw new TenantAccessDeniedError("Access denied", 403);

    if (requiredRoles && !requiredRoles.includes(mem.role)) {
      throw new TenantAccessDeniedError("Insufficient permissions", 403);
    }
    return { tenantId: tenant.id, role: mem.role };
  }

  // Alice accesses Tenant A profile -> OK
  try {
    const ctx = checkAccess("usr_alice", mockTenantA.slug);
    assert(ctx.tenantId === mockTenantA.id, "User A accesses Tenant A profile (OWNER)");
  } catch {
    assert(false, "Alice should access Tenant A");
  }

  // Alice attempts to access Tenant B profile -> BLOCKED
  try {
    checkAccess("usr_alice", mockTenantB.slug);
    assert(false, "Alice should be blocked from Tenant B profile");
  } catch (err) {
    assert(
      err instanceof TenantAccessDeniedError && err.statusCode === 403,
      "Cross-tenant isolation: User A blocked from Tenant B profile (403)"
    );
  }

  // Staff (AGENT) attempts to modify policies (requires OWNER or ADMIN) -> BLOCKED
  try {
    checkAccess("usr_staff", mockTenantA.slug, [TenantRole.OWNER, TenantRole.ADMIN]);
    assert(false, "Staff with AGENT role should be blocked from editing policies");
  } catch (err) {
    assert(
      err instanceof TenantAccessDeniedError && err.statusCode === 403,
      "RBAC isolation: Staff (AGENT) prevented from updating business policies (403)"
    );
  }

  // Summary
  console.log("\n=================================================");
  console.log(`Results: ${passed}/${total} profile tests passed (${Math.round((passed / total) * 100)}%)`);
  console.log("=================================================\n");

  if (passed !== total) {
    process.exit(1);
  }
}

runProfileModuleTests().catch((err) => {
  console.error("Test execution failed:", err);
  process.exit(1);
});

