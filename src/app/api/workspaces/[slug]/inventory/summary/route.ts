import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { getInventorySummary } from "@/lib/inventory/service";
import { TenantAccessDeniedError, TenantNotFoundError } from "@/lib/tenant/context";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { slug } = await params;

  try {
    const summary = await getInventorySummary(session.user.id, slug);
    return NextResponse.json(summary);
  } catch (error) {
    if (error instanceof TenantAccessDeniedError || error instanceof TenantNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("Inventory summary error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

