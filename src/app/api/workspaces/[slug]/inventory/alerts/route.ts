import { NextResponse } from "next/server";
import { auth } from "@/auth";
import {
  getWorkspaceAlerts,
  evaluateWorkspaceAlerts,
  InventoryAlertType,
  InventoryAlertStatus,
} from "@/lib/inventory/alert";
import { assertTenantAccess, TenantAccessDeniedError, TenantNotFoundError } from "@/lib/tenant/context";
import { TenantRole } from "@prisma/client";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { slug } = await params;
  const { searchParams } = new URL(req.url);

  try {
    const rawStatus = searchParams.get("status");
    const rawAlertType = searchParams.get("alertType");
    const inventoryId = searchParams.get("inventoryId") || undefined;
    const page = searchParams.get("page") ? parseInt(searchParams.get("page")!, 10) : undefined;
    const limit = searchParams.get("limit") ? parseInt(searchParams.get("limit")!, 10) : undefined;

    const status =
      rawStatus && Object.values(InventoryAlertStatus).includes(rawStatus as InventoryAlertStatus)
        ? (rawStatus as InventoryAlertStatus)
        : undefined;

    const alertType =
      rawAlertType && Object.values(InventoryAlertType).includes(rawAlertType as InventoryAlertType)
        ? (rawAlertType as InventoryAlertType)
        : undefined;

    const result = await getWorkspaceAlerts(session.user.id, slug, {
      status,
      alertType,
      inventoryId,
      page,
      limit,
    });

    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof TenantAccessDeniedError || error instanceof TenantNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("List inventory alerts error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

/**
 * POST /api/workspaces/[slug]/inventory/alerts/evaluate
 * Triggers a manual workspace-wide evaluation sweep for low-stock and out-of-stock items.
 */
export async function POST(
  _req: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { slug } = await params;

  try {
    const context = await assertTenantAccess(session.user.id, slug, [
      TenantRole.OWNER,
      TenantRole.ADMIN,
    ]);

    const result = await evaluateWorkspaceAlerts(context.tenantId);
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof TenantAccessDeniedError || error instanceof TenantNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("Evaluate inventory alerts error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

