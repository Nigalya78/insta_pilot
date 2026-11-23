import { NextResponse } from "next/server";
import { auth } from "@/auth";
import {
  createReservation,
  listReservations,
  InsufficientStockError,
  ReservationNotFoundError,
  ReservationStateError,
  ProductInactiveError,
  VariantUnavailableError,
  ReservationNotApplicableError,
} from "@/lib/inventory/reservation";
import { TenantAccessDeniedError, TenantNotFoundError } from "@/lib/tenant/context";
import { ReservationStatus } from "@prisma/client";
import { ZodError } from "zod";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { slug } = await params;
  const url = new URL(req.url);
  const inventoryId = url.searchParams.get("inventoryId") || undefined;
  const statusParam = url.searchParams.get("status");
  const referenceId = url.searchParams.get("referenceId") || undefined;
  const page = parseInt(url.searchParams.get("page") || "1", 10);
  const limit = parseInt(url.searchParams.get("limit") || "20", 10);

  const status = Object.values(ReservationStatus).includes(statusParam as ReservationStatus)
    ? (statusParam as ReservationStatus)
    : undefined;

  try {
    const result = await listReservations(session.user.id, slug, {
      inventoryId,
      status,
      referenceId,
      page,
      limit,
    });
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof TenantAccessDeniedError || error instanceof TenantNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("List reservations error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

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
    const result = await createReservation(session.user.id, slug, body);
    return NextResponse.json(result, { status: result.isIdempotentReplay ? 200 : 201 });
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        { error: "Validation failed", details: error.flatten().fieldErrors },
        { status: 400 }
      );
    }
    if (
      error instanceof InsufficientStockError ||
      error instanceof ReservationNotFoundError ||
      error instanceof ReservationStateError ||
      error instanceof ProductInactiveError ||
      error instanceof VariantUnavailableError ||
      error instanceof ReservationNotApplicableError ||
      error instanceof TenantAccessDeniedError ||
      error instanceof TenantNotFoundError
    ) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("Create reservation error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

