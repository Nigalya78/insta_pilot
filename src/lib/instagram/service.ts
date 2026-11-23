import { prisma } from "@/lib/prisma";
import { assertTenantAccess } from "@/lib/tenant/context";
import { TenantRole, InstagramAccountStatus, type InstagramAccount } from "@prisma/client";
import { getMetaConfig, REQUIRED_INSTAGRAM_SCOPES } from "./config";
import { generateOAuthState, verifyOAuthState } from "./oauth-state";
import { encryptToken, decryptToken } from "./crypto";

export interface ConnectUrlResult {
  authorizationUrl: string;
  state: string;
}

export interface SanitizedInstagramAccount {
  id: string;
  instagramAccountId: string;
  pageId: string | null;
  username: string;
  displayName: string | null;
  accountType: string;
  status: InstagramAccountStatus;
  tokenExpiresAt: Date | null;
  grantedPermissions: string[];
  lastSyncAt: Date | null;
  connectedAt: Date;
  disconnectedAt: Date | null;
}

export function sanitizeAccount(account: InstagramAccount): SanitizedInstagramAccount {
  return {
    id: account.id,
    instagramAccountId: account.instagramAccountId,
    pageId: account.pageId,
    username: account.username,
    displayName: account.displayName,
    accountType: account.accountType,
    status: account.status,
    tokenExpiresAt: account.tokenExpiresAt,
    grantedPermissions: account.grantedPermissions,
    lastSyncAt: account.lastSyncAt,
    connectedAt: account.connectedAt,
    disconnectedAt: account.disconnectedAt,
  };
}

/**
 * Generates the Meta Facebook Login for Business OAuth URL.
 * Only OWNER or ADMIN may connect an Instagram account.
 */
export async function getConnectAuthorizationUrl(
  userId: string,
  slug: string
): Promise<ConnectUrlResult> {
  const context = await assertTenantAccess(userId, slug, [
    TenantRole.OWNER,
    TenantRole.ADMIN,
  ]);

  const config = getMetaConfig();
  const state = generateOAuthState(userId, context.tenant.slug);

  const params = new URLSearchParams({
    client_id: config.appId,
    redirect_uri: config.redirectUri,
    state,
    response_type: "code",
    scope: REQUIRED_INSTAGRAM_SCOPES.join(","),
  });

  const authorizationUrl = `https://www.facebook.com/${config.graphApiVersion}/dialog/oauth?${params.toString()}`;

  return { authorizationUrl, state };
}

export interface MetaOAuthExchangeInput {
  code: string;
  state: string;
  authenticatedUserId: string;
}

/**
 * Completes the OAuth callback:
 * 1. Validates cryptographic state and user session binding
 * 2. Exchanges authorization code for short-lived user token
 * 3. Exchanges user token for long-lived access token
 * 4. Resolves connected Facebook Page & linked Instagram Business Account
 * 5. Encrypts token with AES-256-GCM and persists account to workspace
 */
export async function handleOAuthCallback(
  input: MetaOAuthExchangeInput
): Promise<SanitizedInstagramAccount> {
  const statePayload = verifyOAuthState(input.state);

  if (statePayload.userId !== input.authenticatedUserId) {
    throw new Error("OAuth state does not match authenticated user session");
  }

  const context = await assertTenantAccess(input.authenticatedUserId, statePayload.workspaceSlug, [
    TenantRole.OWNER,
    TenantRole.ADMIN,
  ]);

  const config = getMetaConfig();

  // Exchange code for short-lived user token
  const tokenUrl = new URL(`https://graph.facebook.com/${config.graphApiVersion}/oauth/access_token`);
  tokenUrl.searchParams.set("client_id", config.appId);
  tokenUrl.searchParams.set("client_secret", config.appSecret);
  tokenUrl.searchParams.set("redirect_uri", config.redirectUri);
  tokenUrl.searchParams.set("code", input.code);

  const tokenRes = await fetch(tokenUrl.toString());
  if (!tokenRes.ok) {
    const errorBody = await tokenRes.text();
    throw new Error(`Meta token exchange failed: ${errorBody}`);
  }
  const tokenData = await tokenRes.json();
  const shortLivedToken: string = tokenData.access_token;

  // Exchange for long-lived user token
  const longLivedUrl = new URL(`https://graph.facebook.com/${config.graphApiVersion}/oauth/access_token`);
  longLivedUrl.searchParams.set("grant_type", "fb_exchange_token");
  longLivedUrl.searchParams.set("client_id", config.appId);
  longLivedUrl.searchParams.set("client_secret", config.appSecret);
  longLivedUrl.searchParams.set("fb_exchange_token", shortLivedToken);

  const longLivedRes = await fetch(longLivedUrl.toString());
  let userAccessToken = shortLivedToken;
  let tokenExpiresAt: Date | null = null;

  if (longLivedRes.ok) {
    const longLivedData = await longLivedRes.json();
    userAccessToken = longLivedData.access_token;
    if (longLivedData.expires_in) {
      tokenExpiresAt = new Date(Date.now() + longLivedData.expires_in * 1000);
    }
  }

  // Retrieve user's Facebook Pages and linked Instagram Business Accounts
  const pagesUrl = new URL(
    `https://graph.facebook.com/${config.graphApiVersion}/me/accounts?fields=id,name,access_token,instagram_business_account{id,username,name,profile_picture_url}`
  );
  pagesUrl.searchParams.set("access_token", userAccessToken);

  const pagesRes = await fetch(pagesUrl.toString());
  if (!pagesRes.ok) {
    throw new Error("Failed to retrieve Facebook Pages from Meta Graph API");
  }

  const pagesData = await pagesRes.json();
  const pages = pagesData.data || [];

  // Find page with linked Instagram Business Account
  const pageWithIg = pages.find(
    (p: { instagram_business_account?: { id: string } }) =>
      Boolean(p.instagram_business_account?.id)
  );

  if (!pageWithIg || !pageWithIg.instagram_business_account) {
    throw new Error(
      "No eligible Instagram Professional (Business/Creator) account linked to your Facebook Pages. Please link your Instagram account to a Facebook Page in Meta Business Suite."
    );
  }

  const pageId: string = pageWithIg.id;
  const pageAccessToken: string = pageWithIg.access_token || userAccessToken;
  const igAccount = pageWithIg.instagram_business_account;
  const igAccountId: string = igAccount.id;
  const username: string = igAccount.username || "unknown";
  const displayName: string | null = igAccount.name || null;

  // Encrypt page access token before storing
  const { encryptedAccessToken, tokenIV, tokenAuthTag } = encryptToken(pageAccessToken);

  // Check if this Instagram account is already connected to another tenant
  const existingOther = await prisma.instagramAccount.findFirst({
    where: {
      instagramAccountId: igAccountId,
      tenantId: { not: context.tenant.id },
    },
  });

  if (existingOther) {
    throw new Error(
      "This Instagram account is already connected to another workspace. Disconnect it there first."
    );
  }

  // Upsert account in tenant workspace
  const account = await prisma.instagramAccount.upsert({
    where: { instagramAccountId: igAccountId },
    update: {
      tenantId: context.tenant.id,
      pageId,
      username,
      displayName,
      encryptedAccessToken,
      tokenIV,
      tokenAuthTag,
      tokenExpiresAt,
      status: InstagramAccountStatus.CONNECTED,
      grantedPermissions: [...REQUIRED_INSTAGRAM_SCOPES],
      lastSyncAt: new Date(),
      disconnectedAt: null,
    },
    create: {
      tenantId: context.tenant.id,
      instagramAccountId: igAccountId,
      pageId,
      username,
      displayName,
      encryptedAccessToken,
      tokenIV,
      tokenAuthTag,
      tokenExpiresAt,
      status: InstagramAccountStatus.CONNECTED,
      grantedPermissions: [...REQUIRED_INSTAGRAM_SCOPES],
      lastSyncAt: new Date(),
    },
  });

  return sanitizeAccount(account);
}

/**
 * Lists connected accounts for a workspace (accessible to any workspace member).
 */
export async function listConnectedAccounts(
  userId: string,
  slug: string
): Promise<SanitizedInstagramAccount[]> {
  const context = await assertTenantAccess(userId, slug);

  const accounts = await prisma.instagramAccount.findMany({
    where: { tenantId: context.tenant.id },
    orderBy: { createdAt: "desc" },
  });

  return accounts.map(sanitizeAccount);
}

/**
 * Disconnects an Instagram account (OWNER or ADMIN only).
 * Purges stored encrypted tokens and marks the account DISCONNECTED.
 */
export async function disconnectInstagramAccount(
  userId: string,
  slug: string,
  accountId: string
): Promise<SanitizedInstagramAccount> {
  const context = await assertTenantAccess(userId, slug, [
    TenantRole.OWNER,
    TenantRole.ADMIN,
  ]);

  const account = await prisma.instagramAccount.findFirst({
    where: { id: accountId, tenantId: context.tenant.id },
  });

  if (!account) {
    throw new Error("Instagram account not found in workspace");
  }

  // Update status to DISCONNECTED and overwrite token with scrambled random bytes
  const dummyCipher = encryptToken("revoked_and_cleared_by_user");

  const updated = await prisma.instagramAccount.update({
    where: { id: account.id },
    data: {
      status: InstagramAccountStatus.DISCONNECTED,
      disconnectedAt: new Date(),
      encryptedAccessToken: dummyCipher.encryptedAccessToken,
      tokenIV: dummyCipher.tokenIV,
      tokenAuthTag: dummyCipher.tokenAuthTag,
    },
  });

  return sanitizeAccount(updated);
}

/**
 * Resolves decrypted page access token for internal server operations (e.g. Graph API calls).
 * Never exposed through API routes.
 */
export async function getDecryptedPageAccessToken(
  tenantId: string,
  instagramAccountId: string
): Promise<string> {
  const account = await prisma.instagramAccount.findFirst({
    where: {
      tenantId,
      instagramAccountId,
      status: InstagramAccountStatus.CONNECTED,
    },
  });

  if (!account) {
    throw new Error(
      `No active Instagram account connected for workspace with ID: ${instagramAccountId}`
    );
  }

  return decryptToken(
    account.encryptedAccessToken,
    account.tokenIV,
    account.tokenAuthTag
  );
}

