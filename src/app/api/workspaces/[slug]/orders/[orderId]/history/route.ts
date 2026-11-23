import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { getOrderStatusHistory, OrderNotFoundError } from "@/lib/order/service";
import { TenantAccessDeniedError, TenantNotFoundError } from "@/lib/tenant/context";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ slug: string; orderId: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { slug, orderId } = await params;

  try {
    const history = await getOrderStatusHistory(session.user.id, slug, orderId);
    return NextResponse.json(history);
  } catch (error) {
    if (error instanceof OrderNotFoundError || error instanceof TenantNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    if (error instanceof TenantAccessDeniedError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("Get order status history error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

