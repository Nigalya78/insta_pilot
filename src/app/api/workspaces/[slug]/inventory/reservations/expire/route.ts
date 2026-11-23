import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { processReservationExpirations } from "@/lib/inventory/reservation";
import { assertTenantAccess, TenantAccessDeniedError, TenantNotFoundError } from "@/lib/tenant/context";
import { TenantRole } from "@prisma/client";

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

    const result = await processReservationExpirations({ tenantId: context.tenantId });
    return NextResponse.json({
      success: true,
      expiredCount: result.expiredCount,
      expiredIds: result.expiredReservationIds,
      checkedCount: result.checkedCount,
      skippedCount: result.skippedCount,
      batchesProcessed: result.batchesProcessed,
      durationMs: result.durationMs,
      errorsCount: result.errors.length,
    });
  } catch (error) {
    if (error instanceof TenantAccessDeniedError || error instanceof TenantNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("Expire reservations error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}


