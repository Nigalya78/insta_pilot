import { NextResponse } from "next/server";
import { registerUser, AuthError } from "@/lib/auth/service";
import { ZodError } from "zod";
import { rateLimit, getClientIp } from "@/lib/security/rate-limit";
import { logger } from "@/lib/logger";

export async function POST(req: Request) {
  const clientIp = getClientIp(req);
  const limiter = rateLimit(`register_${clientIp}`, { limit: 10, windowMs: 60000 }); // Max 10 registrations per minute per IP
  if (!limiter.success) {
    logger.warn("Registration rate limit exceeded", { clientIp });
    return NextResponse.json(
      { error: "Too many registration attempts. Please try again later." },
      { status: 429 }
    );
  }

  try {
    const body = await req.json();
    const newUser = await registerUser(body);

    logger.info("New user registered successfully", { userId: newUser.id, email: newUser.email });
    return NextResponse.json(
      {
        message: "Account registered successfully",
        user: newUser,
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        {
          error: "Validation failed",
          details: error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    if (error instanceof AuthError) {
      return NextResponse.json(
        {
          error: error.message,
          code: error.code,
        },
        { status: error.statusCode }
      );
    }

    logger.error("Registration error", { clientIp }, error);
    return NextResponse.json(
      { error: "Internal server error during registration" },
      { status: 500 }
    );
  }
}

