import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { calculateShippingCharge } from "@/lib/logistics/shipping-calculator";
import { assertTenantAccess, TenantAccessDeniedError, TenantNotFoundError } from "@/lib/tenant/context";
import { ZodError } from "zod";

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
    const context = await assertTenantAccess(session.user.id, slug);
    const body = await req.json();
    const result = await calculateShippingCharge(context.tenantId, body);
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        { error: "Validation failed", details: error.flatten().fieldErrors },
        { status: 400 }
      );
    }
    if (error instanceof TenantAccessDeniedError || error instanceof TenantNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("Calculate shipping error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

