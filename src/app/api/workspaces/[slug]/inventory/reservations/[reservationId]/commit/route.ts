import { NextResponse } from "next/server";
import { auth } from "@/auth";
import {
  commitReservation,
  commitReservationSchema,
  ReservationNotFoundError,
  ReservationStateError,
  ReservationExpiredError,
} from "@/lib/inventory/reservation";
import { TenantAccessDeniedError, TenantNotFoundError } from "@/lib/tenant/context";
import { ZodError } from "zod";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ slug: string; reservationId: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { slug, reservationId } = await params;

  try {
    const body = await req.json().catch(() => ({}));
    const validated = commitReservationSchema.parse(body);
    const result = await commitReservation(session.user.id, slug, reservationId, validated);
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        { error: "Validation failed", details: error.flatten().fieldErrors },
        { status: 400 }
      );
    }
    if (
      error instanceof ReservationNotFoundError ||
      error instanceof ReservationStateError ||
      error instanceof ReservationExpiredError ||
      error instanceof TenantAccessDeniedError ||
      error instanceof TenantNotFoundError
    ) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("Commit reservation error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

