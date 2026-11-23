import { hashPassword, verifyPassword } from "../src/lib/auth/password";
import { registerSchema, loginSchema } from "../src/lib/auth/validation";

async function runTestSuite() {
  console.log("=========================================");
  console.log("   InstaPilot Auth Verification Suite    ");
  console.log("=========================================\n");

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

  // 1. Password Hashing with Argon2id
  console.log("--- 1. Argon2id Password Hashing Tests ---");
  const plainPassword = "SuperSecurePassword123";
  const hashedPassword = await hashPassword(plainPassword);

  assert(
    typeof hashedPassword === "string" && hashedPassword.startsWith("$argon2id$"),
    "Argon2id produces standard $argon2id$ hash prefix"
  );

  assert(
    hashedPassword !== plainPassword,
    "Password is never stored in plaintext"
  );

  const isValidMatch = await verifyPassword(hashedPassword, plainPassword);
  assert(isValidMatch === true, "Argon2 verifies correct candidate password");

  const isInvalidMatch = await verifyPassword(hashedPassword, "WrongPassword456");
  assert(isInvalidMatch === false, "Argon2 rejects incorrect candidate password");

  const isTamperedMatch = await verifyPassword(hashedPassword + "corrupt", plainPassword);
  assert(isTamperedMatch === false, "Argon2 gracefully handles corrupt hash without crashing");

  // 2. Registration Validation Tests
  console.log("\n--- 2. Registration Validation Tests ---");
  const validReg = registerSchema.safeParse({
    name: "Aarav Sharma",
    email: "Owner@InstaShop.com",
    password: "Password123",
  });
  assert(validReg.success === true, "Accepts valid registration payload");
  if (validReg.success) {
    assert(validReg.data.email === "owner@instashop.com", "Normalizes email to lowercase");
  }

  const shortPassword = registerSchema.safeParse({
    name: "Aarav Sharma",
    email: "owner@instashop.com",
    password: "Pass1",
  });
  assert(
    shortPassword.success === false &&
      Boolean(shortPassword.error.flatten().fieldErrors.password?.[0]?.includes("at least 8 characters")),
    "Rejects passwords shorter than 8 characters"
  );

  const noUppercasePassword = registerSchema.safeParse({
    name: "Aarav Sharma",
    email: "owner@instashop.com",
    password: "password123",
  });
  assert(
    noUppercasePassword.success === false &&
      Boolean(noUppercasePassword.error.flatten().fieldErrors.password?.[0]?.includes("uppercase letter")),
    "Enforces at least one uppercase letter"
  );

  const noNumberPassword = registerSchema.safeParse({
    name: "Aarav Sharma",
    email: "owner@instashop.com",
    password: "PasswordUppercase",
  });
  assert(
    noNumberPassword.success === false &&
      Boolean(noNumberPassword.error.flatten().fieldErrors.password?.[0]?.includes("number")),
    "Enforces at least one digit"
  );

  const invalidEmail = registerSchema.safeParse({
    name: "Aarav Sharma",
    email: "not-an-email",
    password: "Password123",
  });
  assert(
    invalidEmail.success === false &&
      invalidEmail.error.flatten().fieldErrors.email !== undefined,
    "Rejects invalid email format"
  );

  // 3. Login Validation Tests
  console.log("\n--- 3. Login Validation Tests ---");
  const validLogin = loginSchema.safeParse({
    email: "Owner@InstaShop.com",
    password: "AnyPassword123",
  });
  assert(validLogin.success === true, "Accepts valid login payload");
  if (validLogin.success) {
    assert(validLogin.data.email === "owner@instashop.com", "Normalizes login email to lowercase");
  }

  const emptyPasswordLogin = loginSchema.safeParse({
    email: "owner@instashop.com",
    password: "",
  });
  assert(emptyPasswordLogin.success === false, "Rejects empty login password");

  // Summary
  console.log("\n=========================================");
  console.log(`Results: ${passed}/${total} tests passed (${Math.round((passed / total) * 100)}%)`);
  console.log("=========================================\n");

  if (passed !== total) {
    process.exit(1);
  }
}

runTestSuite().catch((err) => {
  console.error("Test suite runner failed:", err);
  process.exit(1);
});
