import { NextResponse } from "next/server";
import { auth } from "@/auth";
import {
  getCustomerOrderHistory,
  CustomerNotFoundError,
} from "@/lib/customer/service";
import { TenantAccessDeniedError, TenantNotFoundError } from "@/lib/tenant/context";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ slug: string; customerId: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { slug, customerId } = await params;
  const { searchParams } = new URL(req.url);

  try {
    const page = searchParams.get("page") ? Number(searchParams.get("page")) : 1;
    const limit = searchParams.get("limit") ? Number(searchParams.get("limit")) : 20;

    const result = await getCustomerOrderHistory(
      session.user.id,
      slug,
      customerId,
      { page, limit }
    );
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof CustomerNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    if (error instanceof TenantAccessDeniedError || error instanceof TenantNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("Get customer order history error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

