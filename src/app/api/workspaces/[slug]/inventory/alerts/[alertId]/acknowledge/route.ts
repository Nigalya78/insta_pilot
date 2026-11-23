import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { acknowledgeAlert, AlertNotFoundError } from "@/lib/inventory/alert";
import { TenantAccessDeniedError, TenantNotFoundError } from "@/lib/tenant/context";

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ slug: string; alertId: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { slug, alertId } = await params;

  try {
    const updated = await acknowledgeAlert(session.user.id, slug, alertId);
    return NextResponse.json({
      success: true,
      alert: updated,
    });
  } catch (error) {
    if (error instanceof AlertNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    if (error instanceof TenantAccessDeniedError || error instanceof TenantNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("Acknowledge inventory alert error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

