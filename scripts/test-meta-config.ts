/**
 * Test Suite: Meta Developer Configuration & Safety Verification
 * Phase 6 - Prompt 41
 *
 * Verifies:
 * 1. Safe parsing of Meta environment variables when unconfigured (no runtime crash)
 * 2. Strict validation when values are provided
 * 3. Hexadecimal length check on TOKEN_ENCRYPTION_KEY (64 chars / 32 bytes)
 * 4. Permission scopes list definition (REQUIRED_INSTAGRAM_SCOPES)
 * 5. Webhook fields list definition (REQUIRED_WEBHOOK_FIELDS)
 */

import {
  MetaConfigSchema,
  REQUIRED_INSTAGRAM_SCOPES,
  REQUIRED_WEBHOOK_FIELDS,
  getMetaConfigStatus,
} from "../src/lib/instagram/config";

function assert(condition: boolean, message: string) {
  if (!condition) {
    console.error(`[FAIL] ${message}`);
    throw new Error(`Assertion failed: ${message}`);
  }
  console.log(`[PASS] ${message}`);
}

async function runMetaConfigTests() {
  console.log("==================================================================");
  console.log("      InstaPilot Meta Configuration Module Verification           ");
  console.log("==================================================================");

  let passed = 0;

  // 1. Scopes and Webhook Fields Definition
  console.log("\n--- 1. Scopes & Webhook Fields Verification ---");
  assert(REQUIRED_INSTAGRAM_SCOPES.includes("instagram_basic"), "Requires 'instagram_basic'");
  assert(REQUIRED_INSTAGRAM_SCOPES.includes("instagram_manage_messages"), "Requires 'instagram_manage_messages'");
  assert(REQUIRED_INSTAGRAM_SCOPES.includes("pages_show_list"), "Requires 'pages_show_list'");
  assert(REQUIRED_INSTAGRAM_SCOPES.includes("pages_read_engagement"), "Requires 'pages_read_engagement'");
  assert(REQUIRED_INSTAGRAM_SCOPES.includes("pages_manage_metadata"), "Requires 'pages_manage_metadata'");
  passed += 5;

  assert(REQUIRED_WEBHOOK_FIELDS.includes("messages"), "Requires 'messages' webhook field");
  assert(REQUIRED_WEBHOOK_FIELDS.includes("messaging_postbacks"), "Requires 'messaging_postbacks' webhook field");
  passed += 2;

  // 2. Safe Inspection without Crashing
  console.log("\n--- 2. Unconfigured Environment Inspection ---");
  const initialStatus = getMetaConfigStatus();
  assert(typeof initialStatus.isConfigured === "boolean", "Returns boolean configuration state");
  assert(Array.isArray(initialStatus.missingVariables), "Returns list of missing variables");
  passed += 2;

  // 3. Schema Validation with Valid Dummy Config
  console.log("\n--- 3. Schema Validation with Complete Mock Variables ---");
  const validMockData = {
    appId: "123456789012345",
    appSecret: "mock_app_secret_32_characters_long",
    redirectUri: "https://example.com/api/instagram/oauth/callback",
    webhookVerifyToken: "my_secure_verify_token_12345",
    graphApiVersion: "v22.0",
    tokenEncryptionKey: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
  };

  const parsed = MetaConfigSchema.safeParse(validMockData);
  assert(parsed.success, "Valid configuration passes schema validation");
  passed++;

  // 4. Schema Rejection of Invalid Encryption Key
  console.log("\n--- 4. Schema Rejection of Invalid Keys ---");
  const invalidKeyData = {
    ...validMockData,
    tokenEncryptionKey: "too_short_key",
  };
  const invalidParsed = MetaConfigSchema.safeParse(invalidKeyData);
  assert(!invalidParsed.success, "Rejects encryption key with invalid length/format");
  passed++;

  // 5. Schema Rejection of Invalid Redirect URI
  const invalidUriData = {
    ...validMockData,
    redirectUri: "not-a-valid-url",
  };
  const invalidUriParsed = MetaConfigSchema.safeParse(invalidUriData);
  assert(!invalidUriParsed.success, "Rejects malformed redirect URI");
  passed++;

  console.log("\n==================================================================");
  console.log(` Meta Configuration Test Results: ${passed} PASSED, 0 FAILED`);
  console.log("==================================================================");
}

runMetaConfigTests().catch((err) => {
  console.error("Test execution failed:", err);
  process.exit(1);
});

