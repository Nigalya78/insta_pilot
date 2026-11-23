import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { assertTenantAccess, TenantAccessDeniedError, TenantNotFoundError } from "@/lib/tenant/context";
import { TenantRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { slug } = await params;

  try {
    const context = await assertTenantAccess(session.user.id, slug, [
      TenantRole.OWNER,
      TenantRole.ADMIN,
    ]);

    const updated = await prisma.tenant.update({
      where: { id: context.tenantId },
      data: { onboardingCompleted: true },
    });

    return NextResponse.json({
      success: true,
      message: "Workspace onboarding marked as complete",
      workspace: updated,
    });
  } catch (error) {
    if (error instanceof TenantAccessDeniedError || error instanceof TenantNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("Complete onboarding error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

