import { NextResponse } from "next/server";
import { auth } from "@/auth";
import {
  getReservationById,
  ReservationNotFoundError,
} from "@/lib/inventory/reservation";
import { TenantAccessDeniedError, TenantNotFoundError } from "@/lib/tenant/context";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ slug: string; reservationId: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { slug, reservationId } = await params;

  try {
    const reservation = await getReservationById(session.user.id, slug, reservationId);
    return NextResponse.json(reservation);
  } catch (error) {
    if (error instanceof ReservationNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    if (error instanceof TenantAccessDeniedError || error instanceof TenantNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("Get reservation error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

