import { NextResponse } from "next/server";
import { auth } from "@/auth";
import {
  getShipment,
  cancelShipment,
  ShipmentNotFoundError,
  ShipmentStateError,
} from "@/lib/logistics/shipment-service";
import { TenantAccessDeniedError, TenantNotFoundError } from "@/lib/tenant/context";
import { ZodError } from "zod";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ slug: string; shipmentId: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { slug, shipmentId } = await params;

  try {
    const shipment = await getShipment(session.user.id, slug, shipmentId);
    return NextResponse.json(shipment);
  } catch (error) {
    if (error instanceof ShipmentNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    if (error instanceof TenantAccessDeniedError || error instanceof TenantNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("Get shipment error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ slug: string; shipmentId: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { slug, shipmentId } = await params;

  try {
    const body = await req.json().catch(() => ({ reason: "Cancelled by seller" }));
    const cancelled = await cancelShipment(session.user.id, slug, shipmentId, body);
    return NextResponse.json(cancelled);
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        { error: "Validation failed", details: error.flatten().fieldErrors },
        { status: 400 }
      );
    }
    if (error instanceof ShipmentNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    if (error instanceof ShipmentStateError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    if (error instanceof TenantAccessDeniedError || error instanceof TenantNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("Cancel shipment error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

