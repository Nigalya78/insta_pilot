import { NextResponse } from "next/server";
import { auth } from "@/auth";
import {
  adjustInventoryStock,
  InventoryNotFoundError,
  InventoryValidationError,
} from "@/lib/inventory/service";
import { TenantAccessDeniedError, TenantNotFoundError } from "@/lib/tenant/context";
import { ZodError } from "zod";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ slug: string; inventoryId: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { slug, inventoryId } = await params;

  try {
    const body = await req.json();
    const result = await adjustInventoryStock(session.user.id, slug, {
      ...body,
      inventoryId: body.inventoryId || inventoryId,
    });
    return NextResponse.json(
      {
        message: "Stock adjustment processed successfully",
        ...result,
      },
      { status: 200 }
    );
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        { error: "Validation failed", details: error.flatten().fieldErrors },
        { status: 400 }
      );
    }
    if (error instanceof InventoryValidationError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    if (error instanceof InventoryNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    if (error instanceof TenantAccessDeniedError || error instanceof TenantNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("Stock adjustment error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

