import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { authConfig } from "@/auth.config";
import { getUserByEmail } from "@/lib/auth/service";
import { verifyPassword } from "@/lib/auth/password";
import { loginSchema } from "@/lib/auth/validation";

const { handlers, signIn, signOut, auth: nextAuthInternal } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      name: "credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const parsed = loginSchema.safeParse(credentials);
        if (!parsed.success) {
          return null;
        }

        const { email, password } = parsed.data;
        const user = await getUserByEmail(email);

        if (!user || !user.passwordHash) {
          return null;
        }

        const isValid = await verifyPassword(user.passwordHash, password);
        if (!isValid) {
          return null;
        }

        return {
          id: user.id,
          name: user.name,
          email: user.email,
        };
      },
    }),
  ],
  trustHost: true,
});

export { handlers, signIn, signOut };

/**
 * Universal Auth Resolver
 * Bridges Auth.js cookie sessions and mobile 'Authorization: Bearer <token>' headers.
 * Seamlessly supports both web dashboard and React Native mobile clients.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
export const auth: typeof nextAuthInternal = (async (...args: any[]) => {
  // If called with arguments (e.g. middleware wrapper in src/middleware.ts), delegate to NextAuth
  if (args.length > 0) {
    return (nextAuthInternal as any)(...args);
  }

  // 1. Check standard Auth.js session cookie
  try {
    const session = await nextAuthInternal();
    if (session?.user?.id) {
      return session;
    }
  } catch {
    // Cookie lookup not available or failed, check Bearer token
  }

  // 2. Check Next.js request headers for Authorization: Bearer <token>
  try {
    const nextHeaders = await import("next/headers");
    const headerFn = (nextHeaders as any).headers || (nextHeaders as any).default?.headers;
    const headerList = await headerFn();
    const authHeader = headerList.get("authorization");
    if (authHeader && authHeader.startsWith("Bearer ")) {
      const token = authHeader.substring(7).trim();
      if (token) {
        const { verifyMobileToken } = await import("@/lib/auth/mobile-token");
        const payload = await verifyMobileToken(token);
        if (payload?.id && payload?.email) {
          return {
            user: {
              id: payload.id,
              email: payload.email,
              name: payload.name || null,
            },
            expires: payload.exp
              ? new Date(payload.exp * 1000).toISOString()
              : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
          } as any;
        }
      }
    }
  } catch {
    // Not in request context
  }

  return null;
}) as any;
/* eslint-enable @typescript-eslint/no-explicit-any */
