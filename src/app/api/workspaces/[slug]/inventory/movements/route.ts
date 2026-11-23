import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { getInventoryMovements } from "@/lib/inventory/service";
import { TenantAccessDeniedError, TenantNotFoundError } from "@/lib/tenant/context";
import { ZodError } from "zod";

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
    const query = {
      movementType: searchParams.get("movementType") || undefined,
      productId: searchParams.get("productId") || undefined,
      variantId: searchParams.get("variantId") || undefined,
      inventoryId: searchParams.get("inventoryId") || undefined,
      startDate: searchParams.get("startDate") || undefined,
      endDate: searchParams.get("endDate") || undefined,
      page: searchParams.get("page") || undefined,
      limit: searchParams.get("limit") || undefined,
    };

    const movements = await getInventoryMovements(
      session.user.id,
      slug,
      undefined,
      query as never
    );
    return NextResponse.json(movements);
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
    console.error("Get workspace movements error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

