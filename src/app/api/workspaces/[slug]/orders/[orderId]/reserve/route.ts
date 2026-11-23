import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { reserveOrderInventory, OrderReservationError } from "@/lib/order/service";
import { InsufficientStockError } from "@/lib/inventory/reservation";
import { TenantAccessDeniedError, TenantNotFoundError } from "@/lib/tenant/context";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ slug: string; orderId: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { slug, orderId } = await params;

  try {
    const body = await req.json().catch(() => ({}));
    const result = await reserveOrderInventory(session.user.id, slug, orderId, body);
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    if (error instanceof InsufficientStockError) {
      return NextResponse.json({ error: error.message, requested: error.requested, available: error.available }, { status: error.statusCode });
    }
    if (error instanceof OrderReservationError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    if (error instanceof TenantAccessDeniedError || error instanceof TenantNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("Reserve order inventory error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

