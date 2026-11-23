import { NextResponse } from "next/server";
import { auth } from "@/auth";
import {
  getShipment,
  updateTrackingStatus,
  ShipmentNotFoundError,
  ShipmentStateError,
} from "@/lib/logistics/shipment-service";
import { getCourierProvider } from "@/lib/logistics/providers/registry";
import { prisma } from "@/lib/prisma";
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

    // If trackingNumber exists and is not manual, we can query live provider tracking
    if (shipment.trackingNumber && shipment.providerType !== "MANUAL") {
      try {
        const shippingConfig = await prisma.shippingConfiguration.findUnique({
          where: { tenantId: shipment.tenantId },
        });

        const provider = getCourierProvider(shipment.providerType, {
          email: shippingConfig?.shiprocketEmail,
          password: shippingConfig?.shiprocketPassword,
          token: shippingConfig?.shiprocketToken,
          tokenExpiry: shippingConfig?.shiprocketTokenExpiry,
          isSandbox: shippingConfig?.isSandbox ?? true,
        });

        const liveTracking = await provider.trackShipment(shipment.trackingNumber, {
          currentStatus: shipment.status,
          courierName: shipment.providerCourierName,
        });

        return NextResponse.json({
          shipment,
          liveTracking,
        });
      } catch (err) {
        console.warn("Live tracking query error:", err);
      }
    }

    return NextResponse.json({
      shipment,
      liveTracking: null,
    });
  } catch (error) {
    if (error instanceof ShipmentNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    if (error instanceof TenantAccessDeniedError || error instanceof TenantNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("Get tracking error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ slug: string; shipmentId: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { slug, shipmentId } = await params;

  try {
    const body = await req.json();
    const updated = await updateTrackingStatus(session.user.id, slug, shipmentId, body);
    return NextResponse.json(updated);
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
    console.error("Update tracking error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

