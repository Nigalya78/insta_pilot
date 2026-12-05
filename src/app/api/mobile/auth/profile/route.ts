import { NextResponse } from "next/server";
import { z } from "zod";
import { resolveUserFromRequest } from "@/lib/auth/mobile-token";
import { prisma } from "@/lib/prisma";
import { hashPassword, verifyPassword } from "@/lib/auth/password";

const updateProfileSchema = z
  .object({
    name: z.string().trim().min(2, "Name must be at least 2 characters").max(100).optional(),
    currentPassword: z.string().min(1).optional(),
    newPassword: z
      .string()
      .min(8, "New password must be at least 8 characters")
      .max(128)
      .optional(),
  })
  .refine(
    (data) => {
      if (data.newPassword && !data.currentPassword) return false;
      return true;
    },
    {
      message: "Current password is required to set a new password",
      path: ["currentPassword"],
    }
  );

export async function PATCH(req: Request) {
  try {
    const userPayload = await resolveUserFromRequest(req);
    if (!userPayload) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const parsed = updateProfileSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { name, currentPassword, newPassword } = parsed.data;

    const existingUser = await prisma.user.findUnique({
      where: { id: userPayload.id },
      select: { id: true, name: true, email: true, image: true, passwordHash: true },
    });

    if (!existingUser) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const updateData: { name?: string; passwordHash?: string } = {};

    if (name !== undefined) {
      updateData.name = name;
    }

    if (newPassword && currentPassword) {
      const isValid = await verifyPassword(existingUser.passwordHash, currentPassword);
      if (!isValid) {
        return NextResponse.json(
          { error: "Current password is incorrect" },
          { status: 400 }
        );
      }
      updateData.passwordHash = await hashPassword(newPassword);
    }

    if (Object.keys(updateData).length === 0) {
      return NextResponse.json({
        user: {
          id: existingUser.id,
          name: existingUser.name,
          email: existingUser.email,
          image: existingUser.image,
        },
      });
    }

    const updated = await prisma.user.update({
      where: { id: existingUser.id },
      data: updateData,
      select: {
        id: true,
        name: true,
        email: true,
        image: true,
      },
    });

    return NextResponse.json({
      message: newPassword
        ? "Profile and password updated successfully"
        : "Profile updated successfully",
      user: updated,
    });
  } catch (error) {
    console.error("Mobile profile update error:", error);
    return NextResponse.json(
      { error: "Failed to update profile" },
      { status: 500 }
    );
  }
}
