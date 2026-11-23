import { NextResponse } from "next/server";
import { z } from "zod";
import { registerUser, AuthError } from "@/lib/auth/service";
import { createMobileToken } from "@/lib/auth/mobile-token";

const mobileRegisterSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters"),
  email: z.string().email("Please provide a valid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = mobileRegisterSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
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
    console.error("Mobile registration error:", error);
    return NextResponse.json(
      { error: "Failed to create mobile user account" },
      { status: 500 }
    );
  }
}
