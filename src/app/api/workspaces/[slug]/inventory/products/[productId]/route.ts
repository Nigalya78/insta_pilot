import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { getInventoryByProduct, InventoryNotFoundError } from "@/lib/inventory/service";
import { TenantAccessDeniedError, TenantNotFoundError } from "@/lib/tenant/context";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ slug: string; productId: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { slug, productId } = await params;

  try {
    const result = await getInventoryByProduct(session.user.id, slug, productId);
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof InventoryNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    if (error instanceof TenantAccessDeniedError || error instanceof TenantNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("Get product inventory error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

