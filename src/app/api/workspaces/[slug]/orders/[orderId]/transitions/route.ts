import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { getOrderById, getAllowedTransitions } from "@/lib/order/service";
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
    const order = await getOrderById(session.user.id, slug, orderId);
    const allowed = getAllowedTransitions(order.orderStatus);

    return NextResponse.json({
      orderId: order.id,
      orderNumber: order.orderNumber,
      currentStatus: order.orderStatus,
      allowedTransitions: allowed,
    });
  } catch (error) {
    if (error instanceof TenantAccessDeniedError || error instanceof TenantNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("Get order transitions error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

