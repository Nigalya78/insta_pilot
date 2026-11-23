import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { approveOrderWithReservations, OrderReservationError } from "@/lib/order/service";
import { ReservationExpiredError, ReservationStateError } from "@/lib/inventory/reservation";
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
    const result = await approveOrderWithReservations(session.user.id, slug, orderId, body);
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    if (error instanceof ReservationExpiredError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    if (error instanceof ReservationStateError || error instanceof OrderReservationError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    if (error instanceof TenantAccessDeniedError || error instanceof TenantNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("Approve order error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

