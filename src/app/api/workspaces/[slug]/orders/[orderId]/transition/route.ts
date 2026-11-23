import { NextResponse } from "next/server";
import { auth } from "@/auth";
import {
  transitionOrderStatus,
  InvalidStatusTransitionError,
  OrderStateError,
  OrderConcurrencyError,
} from "@/lib/order/service";
import { ReservationExpiredError, ReservationStateError } from "@/lib/inventory/reservation";
import { TenantAccessDeniedError, TenantNotFoundError } from "@/lib/tenant/context";
import { OrderStatus } from "@prisma/client";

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
    const body = await req.json();
    const targetStatus = (body.targetStatus || body.status) as OrderStatus;

    if (!targetStatus || !Object.values(OrderStatus).includes(targetStatus)) {
      return NextResponse.json(
        { error: `Invalid or missing target status. Valid values: ${Object.values(OrderStatus).join(", ")}` },
        { status: 400 }
      );
    }

    const result = await transitionOrderStatus(
      session.user.id,
      slug,
      orderId,
      targetStatus,
      {
        reason: body.reason,
        note: body.note,
        trackingNumber: body.trackingNumber,
        courier: body.courier,
        metadata: body.metadata,
      }
    );

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    if (error instanceof InvalidStatusTransitionError) {
      return NextResponse.json({ error: error.message, fromStatus: error.fromStatus, toStatus: error.toStatus }, { status: 400 });
    }
    if (error instanceof OrderStateError) {
      return NextResponse.json({ error: error.message, code: error.code }, { status: error.statusCode });
    }
    if (error instanceof OrderConcurrencyError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    if (error instanceof ReservationExpiredError || error instanceof ReservationStateError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    if (error instanceof TenantAccessDeniedError || error instanceof TenantNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("Transition order status error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

