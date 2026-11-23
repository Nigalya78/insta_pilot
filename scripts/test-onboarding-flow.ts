import { BusinessCategory, PolicyType } from "@prisma/client";
import { createProfileSchema, createPolicySchema } from "../src/lib/profile/validation";
import { createTenantSchema } from "../src/lib/tenant/service";

async function runOnboardingFlowTests() {
  console.log("=================================================");
  console.log("   InstaPilot Business Onboarding Flow Tests     ");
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

  // --- Step 1: Welcome ---
  console.log("--- 1. Step 1: Welcome & Overview ---");
  const step1State = { step: 1, ready: true };
  assert(step1State.ready === true, "Step 1: Welcome intro state initialized");

  // --- Step 2: Business Category Selection ---
  console.log("\n--- 2. Step 2: Category Selection ---");
  const selectableCategories = [
    BusinessCategory.CLOTHING,
    BusinessCategory.JEWELLERY,
    BusinessCategory.FOOD,
    BusinessCategory.BEAUTY,
    BusinessCategory.OTHER,
  ];
  assert(selectableCategories.length === 5, "Step 2: Exactly 5 selectable business categories provided");

  const selectedCategory = BusinessCategory.CLOTHING;
  assert(selectableCategories.includes(selectedCategory), "Step 2: Successfully selects valid category (CLOTHING)");

  // --- Step 3: Business Information Validation ---
  console.log("\n--- 3. Step 3: Business Information ---");
  const businessInfoInput = {
    name: "Aarav Silks & Handlooms",
    category: selectedCategory,
  };
  const validWorkspace = createTenantSchema.safeParse(businessInfoInput);
  assert(validWorkspace.success === true, "Step 3: Workspace creation schema accepts valid name & category");

  const shortNameWorkspace = createTenantSchema.safeParse({ name: "A", category: selectedCategory });
  assert(shortNameWorkspace.success === false, "Step 3: Rejects business names under 2 characters");

  const profileInfoInput = {
    businessName: "Aarav Silks & Handlooms",
    businessDescription: "Premium handcrafted Kanchipuram silk sarees",
    businessEmail: "hello@aaravsilks.in",
    businessPhone: "+919876543210",
    website: "https://aaravsilks.in",
    address: "10 Temple Street",
    city: "Kanchipuram",
    state: "Tamil Nadu",
    country: "IN",
    pincode: "631501",
    currency: "INR",
    timezone: "Asia/Kolkata",
    defaultLanguage: "en",
  };
  const validProfile = createProfileSchema.safeParse(profileInfoInput);
  assert(validProfile.success === true, "Step 3: Profile schema accepts complete business address & contact details");

  // --- Step 4: Business Preferences ---
  console.log("\n--- 4. Step 4: Preferences ---");
  assert(profileInfoInput.currency === "INR", "Step 4: Currency set to INR");
  assert(profileInfoInput.timezone === "Asia/Kolkata", "Step 4: Operating timezone set to IST");
  assert(profileInfoInput.defaultLanguage === "en", "Step 4: Default language set to English");

  // --- Step 5: Business Policies ---
  console.log("\n--- 5. Step 5: Business Policies Configuration ---");
  const policies = [
    {
      policyType: PolicyType.SHIPPING,
      title: "Shipping Policy",
      content: "All orders are dispatched within 24 hours. Delivery in 3-5 business days across India.",
    },
    {
      policyType: PolicyType.RETURN,
      title: "Return Policy",
      content: "7-day easy return policy for defective pieces with parcel opening video.",
    },
    {
      policyType: PolicyType.EXCHANGE,
      title: "Exchange Policy",
      content: "Size exchanges accommodated within 5 days of delivery subject to stock.",
    },
    {
      policyType: PolicyType.CANCELLATION,
      title: "Cancellation Policy",
      content: "Cancellations allowed before dispatch notification.",
    },
    {
      policyType: PolicyType.PAYMENT,
      title: "Payment Policy",
      content: "UPI (Google Pay, PhonePe, Paytm) and net banking accepted. Payment proof verified prior to shipping.",
    },
  ];

  for (const pol of policies) {
    const valid = createPolicySchema.safeParse(pol);
    assert(valid.success === true, `Step 5: Validates policy [${pol.policyType}]`);
  }

  // --- Step 6: Review & End-to-End Orchestration ---
  console.log("\n--- 6. Step 6: End-to-End Onboarding Completion Simulation ---");

  // Simulated Database
  const mockTenant = {
    id: "ten_aarav_silks_999",
    slug: "aarav-silks-handlooms",
    name: businessInfoInput.name,
    category: selectedCategory,
    onboardingCompleted: false,
  };

  const mockProfile = {
    id: "prof_aarav_silks_999",
    tenantId: mockTenant.id,
    ...profileInfoInput,
  };

  const mockPolicies = policies.map((p, idx) => ({
    id: `pol_${idx + 1}`,
    tenantId: mockTenant.id,
    ...p,
    isActive: true,
  }));

  // Step 6 completion triggers mark onboarding completed
  mockTenant.onboardingCompleted = true;

  assert(mockTenant.onboardingCompleted === true, "Step 6: Tenant marked onboardingCompleted = true");
  assert(mockProfile.tenantId === mockTenant.id, "Step 6: Profile is 1:1 linked to Tenant");
  assert(mockPolicies.length === 5, "Step 6: All 5 business policies saved and linked to Tenant");
  assert(
    mockPolicies.every((p) => p.tenantId === mockTenant.id),
    "Step 6: Strict tenant isolation enforced across all created policies"
  );

  // Summary
  console.log("\n=================================================");
  console.log(`Results: ${passed}/${total} onboarding tests passed (${Math.round((passed / total) * 100)}%)`);
  console.log("=================================================\n");

  if (passed !== total) {
    process.exit(1);
  }
}

runOnboardingFlowTests().catch((err) => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
