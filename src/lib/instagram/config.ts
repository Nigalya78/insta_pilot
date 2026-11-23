import { z } from "zod";

/**
 * Meta Instagram Configuration Schema
 *
 * Validates environment variables for Meta Developer App & Instagram Messaging API.
 * Designed to avoid crashing unrelated dashboard routes when Meta environment variables
 * are not yet configured during development.
 */

export const MetaConfigSchema = z.object({
  appId: z.string().min(1, "META_APP_ID is required for Instagram integration"),
  appSecret: z.string().min(1, "META_APP_SECRET is required for Instagram integration"),
  redirectUri: z.string().url("META_REDIRECT_URI must be a valid URL"),
  webhookVerifyToken: z.string().min(8, "META_WEBHOOK_VERIFY_TOKEN must be at least 8 characters"),
  graphApiVersion: z.string().default("v22.0"),
  tokenEncryptionKey: z
    .string()
    .length(64, "TOKEN_ENCRYPTION_KEY must be a 64-character (32-byte) hex string")
    .regex(/^[0-9a-fA-F]+$/, "TOKEN_ENCRYPTION_KEY must be a valid hexadecimal string"),
});

export type MetaConfig = z.infer<typeof MetaConfigSchema>;

/**
 * Meta Instagram Integration Permissions
 *
 * Scopes required for Facebook Login for Business to manage Instagram direct messaging:
 * 1. instagram_basic: Access basic Instagram account info, user ID, profile username
 * 2. instagram_manage_messages: Send, receive, and manage direct messages and story mentions
 * 3. pages_show_list: List Facebook Pages managed by the authenticated seller
 * 4. pages_read_engagement: Read engagement and metadata for linked Page
 * 5. pages_manage_metadata: Subscribe webhook applications to the connected Page
 */
export const REQUIRED_INSTAGRAM_SCOPES = [
  "instagram_basic",
  "instagram_manage_messages",
  "pages_show_list",
  "pages_read_engagement",
  "pages_manage_metadata",
] as const;

export type InstagramScope = (typeof REQUIRED_INSTAGRAM_SCOPES)[number];

/**
 * Instagram Webhook Fields
 *
 * Webhook subscriptions required for the 'instagram' object:
 */
export const REQUIRED_WEBHOOK_FIELDS = [
  "messages",
  "messaging_postbacks",
  "message_reactions",
  "messaging_seen",
] as const;

export type WebhookField = (typeof REQUIRED_WEBHOOK_FIELDS)[number];

export interface MetaConfigStatus {
  isConfigured: boolean;
  missingVariables: string[];
  config: MetaConfig | null;
}

/**
 * Safely inspects the availability of Meta environment variables without throwing errors.
 * Used by UI status badges and setup checks.
 */
export function getMetaConfigStatus(): MetaConfigStatus {
  const missing: string[] = [];

  if (!process.env.META_APP_ID) missing.push("META_APP_ID");
  if (!process.env.META_APP_SECRET) missing.push("META_APP_SECRET");
  if (!process.env.META_REDIRECT_URI) missing.push("META_REDIRECT_URI");
  if (!process.env.META_WEBHOOK_VERIFY_TOKEN) missing.push("META_WEBHOOK_VERIFY_TOKEN");
  if (!process.env.TOKEN_ENCRYPTION_KEY) missing.push("TOKEN_ENCRYPTION_KEY");

  if (missing.length > 0) {
    return {
      isConfigured: false,
      missingVariables: missing,
      config: null,
    };
  }

  const parseResult = MetaConfigSchema.safeParse({
    appId: process.env.META_APP_ID,
    appSecret: process.env.META_APP_SECRET,
    redirectUri: process.env.META_REDIRECT_URI,
    webhookVerifyToken: process.env.META_WEBHOOK_VERIFY_TOKEN,
    graphApiVersion: process.env.META_GRAPH_API_VERSION || "v22.0",
    tokenEncryptionKey: process.env.TOKEN_ENCRYPTION_KEY,
  });

  if (!parseResult.success) {
    return {
      isConfigured: false,
      missingVariables: parseResult.error.issues.map((e) => e.message),
      config: null,
    };
  }

  return {
    isConfigured: true,
    missingVariables: [],
    config: parseResult.data,
  };
}

/**
 * Strict getter that throws an explicit configuration error if Meta integration is invoked
 * when environment variables are not configured.
 */
export function getMetaConfig(): MetaConfig {
  const status = getMetaConfigStatus();
  if (!status.isConfigured || !status.config) {
    throw new Error(
      `Meta configuration error: Missing or invalid variables: ${status.missingVariables.join(", ")}`
    );
  }
  return status.config;
}
