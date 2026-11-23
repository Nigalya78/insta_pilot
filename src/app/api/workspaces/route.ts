import { NextResponse } from "next/server";
import { resolveUserFromRequest } from "@/lib/auth/mobile-token";
import {
  getUserWorkspaces,
  createTenantWorkspace,
} from "@/lib/tenant/service";
import { ZodError } from "zod";

export async function GET(req: Request) {
  const user = await resolveUserFromRequest(req);
  if (!user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const workspaces = await getUserWorkspaces(user.id);
  return NextResponse.json({ workspaces });
}

export async function POST(req: Request) {
  const user = await resolveUserFromRequest(req);
  if (!user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const result = await createTenantWorkspace(user.id, body);

    return NextResponse.json(
      {
        message: "Business workspace created successfully",
        workspace: result.tenant,
        membership: result.membership,
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        { error: "Validation failed", details: error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    console.error("Workspace creation error:", error);
    return NextResponse.json(
      { error: "Failed to create workspace" },
      { status: 500 }
    );
  }
}
