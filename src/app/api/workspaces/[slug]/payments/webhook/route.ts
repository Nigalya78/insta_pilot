import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  processPaymentWebhook,
  WebhookVerificationError,
} from "@/lib/payment/webhook";
import { ZodError } from "zod";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;

  // Retrieve tenant by slug
  const tenant = await prisma.tenant.findUnique({
    where: { slug },
  });

  if (!tenant) {
    return NextResponse.json({ error: "Workspace not found" }, { status: 404 });
  }

  try {
    const rawPayload = await req.text();
    const signature =
      req.headers.get("x-webhook-signature") ||
      req.headers.get("x-razorpay-signature") ||
      req.headers.get("x-cashfree-signature");

    // In a production setup, each tenant or system has a webhook secret
    const secret = process.env.PAYMENT_WEBHOOK_SECRET || null;

    const result = await processPaymentWebhook(
      tenant.id,
      rawPayload,
      { signature, secret }
    );

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    if (error instanceof WebhookVerificationError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    if (error instanceof ZodError) {
      return NextResponse.json(
        { error: "Invalid webhook payload", details: error.flatten().fieldErrors },
        { status: 400 }
      );
    }
    console.error("Payment webhook error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Internal server error" },
      { status: 500 }
    );
  }
}

