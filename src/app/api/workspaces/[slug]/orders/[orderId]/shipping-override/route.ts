import { NextResponse } from "next/server";
import { auth } from "@/auth";
import {
  overrideOrderShippingCharge,
  ShippingCalculationError,
} from "@/lib/logistics/shipping-calculator";
import { TenantAccessDeniedError, TenantNotFoundError } from "@/lib/tenant/context";
import { ZodError } from "zod";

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
    const result = await overrideOrderShippingCharge(session.user.id, slug, orderId, body);
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        { error: "Validation failed", details: error.flatten().fieldErrors },
        { status: 400 }
      );
    }
    if (error instanceof ShippingCalculationError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    if (error instanceof TenantAccessDeniedError || error instanceof TenantNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("Shipping override error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

