import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { addStaffMember } from "@/lib/tenant/service";
import { TenantAccessDeniedError } from "@/lib/tenant/context";
import { ZodError } from "zod";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { slug } = await params;

  try {
    const body = await req.json();
    const newMember = await addStaffMember(session.user.id, slug, body);

    return NextResponse.json(
      {
        message: "Staff member added successfully",
        member: newMember,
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
    if (error instanceof TenantAccessDeniedError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode }
      );
    }

    console.error("Add staff member error:", error);
    return NextResponse.json(
      { error: "Failed to add member" },
      { status: 500 }
    );
  }
}

