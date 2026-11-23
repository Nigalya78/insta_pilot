import { NextResponse } from "next/server";
import { resolveUserFromRequest, getUserWorkspacesWithDetails } from "@/lib/auth/mobile-token";
import { prisma } from "@/lib/prisma";

export async function GET(req: Request) {
  try {
    const userPayload = await resolveUserFromRequest(req);
    if (!userPayload) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const user = await prisma.user.findUnique({
      where: { id: userPayload.id },
      select: {
        id: true,
        name: true,
        email: true,
        image: true,
        createdAt: true,
      },
    });

    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const workspaces = await getUserWorkspacesWithDetails(user.id);

    return NextResponse.json({
      user,
      workspaces,
    });
  } catch (error) {
    console.error("Mobile auth me error:", error);
    return NextResponse.json(
      { error: "Failed to resolve authenticated mobile session" },
      { status: 500 }
    );
  }
}

