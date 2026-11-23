import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { assertTenantAccess, TenantAccessDeniedError, TenantNotFoundError } from "@/lib/tenant/context";
import {
  getInventoryMadeToOrderEstimate,
  MadeToOrderValidationError,
} from "@/lib/inventory/made-to-order";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ slug: string; inventoryId: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { slug, inventoryId } = await params;

  try {
    const context = await assertTenantAccess(session.user.id, slug);
    const url = new URL(req.url);
    const startDateParam = url.searchParams.get("startDate");
    const orderDate = startDateParam ? new Date(startDateParam) : undefined;

    const estimate = await getInventoryMadeToOrderEstimate(
      inventoryId,
      context.tenantId,
      orderDate
    );

    return NextResponse.json(estimate);
  } catch (error) {
    if (error instanceof MadeToOrderValidationError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    if (error instanceof TenantAccessDeniedError || error instanceof TenantNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("Item estimate calculation error:", error);
    return NextResponse.json({ error: "Failed to calculate item estimate" }, { status: 500 });
  }
}

