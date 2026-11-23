import { NextResponse } from "next/server";
import { auth } from "@/auth";
import {
  recordRefund,
  PaymentNotFoundError,
  PaymentValidationError,
} from "@/lib/payment/service";
import { TenantAccessDeniedError, TenantNotFoundError } from "@/lib/tenant/context";
import { ZodError } from "zod";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ slug: string; orderId: string; paymentId: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { slug, orderId, paymentId } = await params;

  try {
    const body = await req.json();
    const result = await recordRefund(session.user.id, slug, orderId, paymentId, body);
    return NextResponse.json(
      { message: "Refund recorded successfully", ...result },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        { error: "Validation failed", details: error.flatten().fieldErrors },
        { status: 400 }
      );
    }
    if (error instanceof PaymentValidationError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    if (error instanceof PaymentNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    if (error instanceof TenantAccessDeniedError || error instanceof TenantNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("Record refund error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

