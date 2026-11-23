import { NextResponse } from "next/server";
import { auth } from "@/auth";
import {
  updateBusinessPolicy,
  PolicyNotFoundError,
} from "@/lib/profile/service";
import { TenantAccessDeniedError, TenantNotFoundError } from "@/lib/tenant/context";
import { ZodError } from "zod";

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ slug: string; policyId: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { slug, policyId } = await params;

  try {
    const body = await req.json();
    const updatedPolicy = await updateBusinessPolicy(
      session.user.id,
      slug,
      policyId,
      body
    );

    return NextResponse.json(
      { message: "Business policy updated successfully", policy: updatedPolicy },
      { status: 200 }
    );
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        { error: "Validation failed", details: error.flatten().fieldErrors },
        { status: 400 }
      );
    }
    if (error instanceof PolicyNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    if (error instanceof TenantAccessDeniedError || error instanceof TenantNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("Update business policy error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

