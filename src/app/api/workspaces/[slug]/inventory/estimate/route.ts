import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { assertTenantAccess, TenantAccessDeniedError, TenantNotFoundError } from "@/lib/tenant/context";
import {
  calculateEstimatedDates,
  getTenantBusinessTimezone,
  getInventoryMadeToOrderEstimate,
  MadeToOrderValidationError,
} from "@/lib/inventory/made-to-order";

export async function GET(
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
    const url = new URL(req.url);
    const searchParams = url.searchParams;

    const inventoryId = searchParams.get("inventoryId");
    if (inventoryId) {
      const orderDateStr = searchParams.get("startDate");
      const orderDate = orderDateStr ? new Date(orderDateStr) : undefined;
      const estimate = await getInventoryMadeToOrderEstimate(
        inventoryId,
        context.tenantId,
        orderDate
      );
      return NextResponse.json(estimate);
    }

    const timezone = await getTenantBusinessTimezone(context.tenantId);

    const durationParam = searchParams.get("productionDurationDays");
    const bufferParam = searchParams.get("preparationBufferDays");
    const weekendsParam = searchParams.get("weekendsCountAsWorkingDays");
    const approvalParam = searchParams.get("requiresManualApproval");
    const acceptingParam = searchParams.get("isAcceptingOrders");
    const startDateParam = searchParams.get("startDate");

    const estimate = calculateEstimatedDates({
      startDate: startDateParam ? new Date(startDateParam) : new Date(),
      productionDurationDays: durationParam ? parseInt(durationParam, 10) : 3,
      preparationBufferDays: bufferParam ? parseInt(bufferParam, 10) : 0,
      weekendsCountAsWorkingDays: weekendsParam === "true",
      requiresManualApproval: approvalParam === "true",
      isAcceptingOrders: acceptingParam !== "false",
      timezone,
    });

    return NextResponse.json(estimate);
  } catch (error) {
    if (error instanceof MadeToOrderValidationError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    if (error instanceof TenantAccessDeniedError || error instanceof TenantNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("Estimate calculation error:", error);
    return NextResponse.json({ error: "Failed to calculate estimate" }, { status: 500 });
  }
}

