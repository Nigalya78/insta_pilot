import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { registerUser, AuthError } from "@/lib/auth/service";
import { registerSchema } from "@/lib/auth/validation";
import { createMobileToken } from "@/lib/auth/mobile-token";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = registerSchema.safeParse(body);

    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      const firstError =
        flat.name?.[0] || flat.email?.[0] || flat.password?.[0] || "Validation failed";
      return NextResponse.json(
        { error: firstError, details: flat },
        { status: 400 }
      );
    }

    const { name, email, password } = parsed.data;

    // Create user via existing Argon2id service
    const newUser = await registerUser({ name, email, password });

    // Issue mobile token
    const token = await createMobileToken({
      id: newUser.id,
      email: newUser.email,
      name: newUser.name,
    });

    return NextResponse.json(
      {
        token,
        user: {
          id: newUser.id,
          name: newUser.name,
          email: newUser.email,
        },
        workspaces: [],
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode }
      );
    }
    if (error instanceof ZodError) {
      const firstError = error.issues[0]?.message || "Validation failed";
      return NextResponse.json(
        { error: firstError, details: error.flatten().fieldErrors },
        { status: 400 }
      );
    }
    console.error("Mobile registration error:", error);
    return NextResponse.json(
      { error: "Failed to create mobile user account" },
      { status: 500 }
    );
  }
}
