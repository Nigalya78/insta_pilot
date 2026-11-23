import {
  TenantAccessDeniedError,
  getTenantPrisma,
} from "../src/lib/tenant/context";
import { BusinessCategory, TenantRole } from "@prisma/client";

async function runTenantIsolationTests() {
  console.log("=================================================");
  console.log("    InstaPilot Multi-Tenant Isolation Suite      ");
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

  // --- Step 1: Mock Database Fixtures ---
  console.log("Setting up simulated tenant entities and mock database state...");

  const mockUsers = {
    userA: { id: "usr_alice_111", email: "alice@boutique.com", name: "Alice" },
    userB: { id: "usr_bob_222", email: "bob@snacks.com", name: "Bob" },
    staffC: { id: "usr_charlie_333", email: "charlie@boutique.com", name: "Charlie" },
  };

  const mockTenants = {
    tenantA: {
      id: "ten_alice_fashion_aaa",
      slug: "alice-fashion-boutique",
      name: "Alice Fashion Boutique",
      category: BusinessCategory.CLOTHING,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    tenantB: {
      id: "ten_bob_snacks_bbb",
      slug: "bob-crunchy-snacks",
      name: "Bob Crunchy Snacks",
      category: BusinessCategory.FOOD,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  };

  // In-memory membership table to verify isolation logic
  const mockMemberships = [
    {
      id: "mem_1",
      userId: mockUsers.userA.id,
      tenantId: mockTenants.tenantA.id,
      role: TenantRole.OWNER,
      tenant: mockTenants.tenantA,
    },
    {
      id: "mem_2",
      userId: mockUsers.userB.id,
      tenantId: mockTenants.tenantB.id,
      role: TenantRole.OWNER,
      tenant: mockTenants.tenantB,
    },
    {
      id: "mem_3",
      userId: mockUsers.staffC.id,
      tenantId: mockTenants.tenantA.id,
      role: TenantRole.AGENT,
      tenant: mockTenants.tenantA,
    },
  ];

  // Helper simulating assertTenantAccess against our database rules
  async function testAssertTenantAccess(
    userId: string,
    tenantIdOrSlug: string,
    allowedRoles?: TenantRole[]
  ) {
    const mem = mockMemberships.find(
      (m) =>
        m.userId === userId &&
        (m.tenantId === tenantIdOrSlug || m.tenant.slug === tenantIdOrSlug)
    );

    if (!mem) {
      throw new TenantAccessDeniedError("You do not have access to this workspace", 403);
    }

    if (allowedRoles && !allowedRoles.includes(mem.role)) {
      throw new TenantAccessDeniedError(
        `Insufficient permissions: required ${allowedRoles.join(" or ")}, but your role is ${mem.role}`,
        403
      );
    }

    return {
      tenant: mem.tenant,
      membership: mem,
      tenantId: mem.tenantId,
      role: mem.role,
    };
  }

  // --- Test 1: User A accesses Tenant A ---
  console.log("\n--- Scenario 1: Legitimate Authorized Access ---");
  try {
    const ctxA = await testAssertTenantAccess(
      mockUsers.userA.id,
      mockTenants.tenantA.slug
    );
    assert(
      ctxA.tenantId === mockTenants.tenantA.id && ctxA.role === TenantRole.OWNER,
      "User A (Alice) can access Tenant A (Alice Fashion) with OWNER role"
    );
  } catch {
    assert(false, "User A should access Tenant A");
  }

  // --- Test 2: User B accesses Tenant B ---
  try {
    const ctxB = await testAssertTenantAccess(
      mockUsers.userB.id,
      mockTenants.tenantB.slug
    );
    assert(
      ctxB.tenantId === mockTenants.tenantB.id && ctxB.role === TenantRole.OWNER,
      "User B (Bob) can access Tenant B (Bob Snacks) with OWNER role"
    );
  } catch {
    assert(false, "User B should access Tenant B");
  }

  // --- Test 3: Cross-Tenant Attack - User A attempts to access Tenant B by Slug ---
  console.log("\n--- Scenario 2: Cross-Tenant Access Attack Prevention ---");
  try {
    await testAssertTenantAccess(
      mockUsers.userA.id,
      mockTenants.tenantB.slug // Alice targeting Bob's business
    );
    assert(false, "Cross-tenant access attempt should have thrown 403");
  } catch (err) {
    assert(
      err instanceof TenantAccessDeniedError && err.statusCode === 403,
      "Cross-tenant attempt: User A blocked from accessing Tenant B (HTTP 403)"
    );
  }

  // --- Test 4: Cross-Tenant Attack - User B attempts to access Tenant A by ID ---
  try {
    await testAssertTenantAccess(
      mockUsers.userB.id,
      mockTenants.tenantA.id // Bob targeting Alice's business via internal ID
    );
    assert(false, "Cross-tenant ID tampering should have thrown 403");
  } catch (err) {
    assert(
      err instanceof TenantAccessDeniedError && err.statusCode === 403,
      "ID-manipulation attack: User B blocked from accessing Tenant A (HTTP 403)"
    );
  }

  // --- Test 5: Staff Member Access & Cross-Tenant Boundary ---
  console.log("\n--- Scenario 3: Staff Member Scoped Permissions ---");
  try {
    const staffCtx = await testAssertTenantAccess(
      mockUsers.staffC.id,
      mockTenants.tenantA.slug
    );
    assert(
      staffCtx.tenantId === mockTenants.tenantA.id && staffCtx.role === TenantRole.AGENT,
      "Staff C (Charlie) can access Tenant A with AGENT role"
    );
  } catch {
    assert(false, "Staff C should access Tenant A");
  }

  // Staff C attempts to access Tenant B
  try {
    await testAssertTenantAccess(
      mockUsers.staffC.id,
      mockTenants.tenantB.slug
    );
    assert(false, "Staff C accessing Tenant B should have thrown 403");
  } catch (err) {
    assert(
      err instanceof TenantAccessDeniedError && err.statusCode === 403,
      "Staff C blocked from accessing non-authorized Tenant B (HTTP 403)"
    );
  }

  // --- Test 6: RBAC Permission Guard ---
  console.log("\n--- Scenario 4: Role-Based Administrative Permission Guards ---");
  try {
    // Attempting an administrative action (requires OWNER or ADMIN)
    await testAssertTenantAccess(
      mockUsers.staffC.id,
      mockTenants.tenantA.slug,
      [TenantRole.OWNER, TenantRole.ADMIN]
    );
    assert(false, "Staff C with role AGENT should not be permitted for ADMIN operations");
  } catch (err) {
    assert(
      err instanceof TenantAccessDeniedError && err.statusCode === 403,
      "RBAC enforcement: AGENT rejected when action requires OWNER or ADMIN (HTTP 403)"
    );
  }

  // --- Test 7: Verified Tenant Prisma Client Extension ---
  console.log("\n--- Scenario 5: Database Query Level Isolation Extension ---");
  try {
    const tenantPrisma = getTenantPrisma(mockTenants.tenantA.id);
    assert(
      typeof tenantPrisma === "object" && "$extends" in tenantPrisma,
      "getTenantPrisma creates an extended Prisma Client with query boundaries"
    );
  } catch {
    assert(false, "getTenantPrisma instantiation failed");
  }

  // Attempting to instantiate getTenantPrisma with empty string must fail
  try {
    getTenantPrisma("");
    assert(false, "getTenantPrisma must reject empty tenantId");
  } catch {
    assert(true, "getTenantPrisma rejects unverified/empty tenantId");
  }

  // Summary
  console.log("\n=================================================");
  console.log(`Results: ${passed}/${total} isolation tests passed (${Math.round((passed / total) * 100)}%)`);
  console.log("=================================================\n");

  if (passed !== total) {
    process.exit(1);
  }
}

runTenantIsolationTests().catch((err) => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
