/**
 * Mobile Authentication Token Service for InstaPilot React Native App
 * Generates and verifies JWT tokens fully compatible with Auth.js v5 secret and salt.
 */

import { encode, decode } from "next-auth/jwt";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

const MOBILE_AUTH_SALT = "authjs.session-token";

export interface MobileTokenPayload {
  id: string;
  sub?: string;
  email: string;
  name?: string | null;
  iat?: number;
  exp?: number;
}

/**
 * Creates a mobile session token that is valid for 30 days.
 */
export async function createMobileToken(user: {
  id: string;
  email: string;
  name?: string | null;
}): Promise<string> {
  const secret = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;
  if (!secret) {
    throw new Error("AUTH_SECRET is not configured in server environment");
  }

  const token = await encode({
    token: {
      id: user.id,
      sub: user.id,
      email: user.email,
      name: user.name || null,
    },
    secret,
    salt: MOBILE_AUTH_SALT,
    maxAge: 30 * 24 * 60 * 60, // 30 days
  });

  return token;
}

/**
 * Verifies a mobile session token received via Bearer authorization or custom header.
 */
export async function verifyMobileToken(
  tokenString: string
): Promise<MobileTokenPayload | null> {
  const secret = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;
  if (!secret) {
    return null;
  }

  try {
    const decoded = await decode({
      token: tokenString,
      secret,
      salt: MOBILE_AUTH_SALT,
    });

    const id = (decoded?.id || decoded?.sub) as string | undefined;
    if (!decoded || !id || !decoded.email) {
      return null;
    }

    return {
      id,
      sub: (decoded.sub as string) || id,
      email: decoded.email as string,
      name: (decoded.name as string) || null,
      iat: decoded.iat as number | undefined,
      exp: decoded.exp as number | undefined,
    };
  } catch (error) {
    console.warn("Mobile token verification failed:", error);
    return null;
  }
}

/**
 * Universal server-side helper to resolve the authenticated user.
 * Supports both standard Auth.js session cookies and mobile 'Authorization: Bearer <token>' headers.
 */
export async function resolveUserFromRequest(req: Request): Promise<{
  id: string;
  email: string;
  name?: string | null;
} | null> {
  // 1. Check Authorization Bearer header
  const authHeader = req.headers.get("authorization");
  if (authHeader && authHeader.startsWith("Bearer ")) {
    const token = authHeader.substring(7).trim();
    if (token) {
      const payload = await verifyMobileToken(token);
      if (payload) {
        return {
          id: payload.id,
          email: payload.email,
          name: payload.name,
        };
      }
    }
  }

  // 2. Fall back to NextAuth session
  try {
    const session = await auth();
    if (session?.user?.id && session.user.email) {
      return {
        id: session.user.id,
        email: session.user.email,
        name: session.user.name,
      };
    }
  } catch {
    // Session lookup failed
  }

  return null;
}

/**
 * Fetches the user's active workspaces and tenant roles.
 */
export async function getUserWorkspacesWithDetails(userId: string) {
  const memberships = await prisma.tenantMembership.findMany({
    where: { userId },
    include: {
      tenant: {
        include: {
          profile: true,
          instagramAccounts: {
            where: { status: "CONNECTED" },
            select: { id: true, username: true, displayName: true },
          },
        },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  return memberships.map((m) => ({
    id: m.tenant.id,
    slug: m.tenant.slug,
    name: m.tenant.name,
    category: m.tenant.category,
    role: m.role,
    onboardingCompleted: m.tenant.onboardingCompleted,
    instagramConnected: m.tenant.instagramAccounts.length > 0,
    instagramUsername: m.tenant.instagramAccounts[0]?.username || null,
  }));
}

