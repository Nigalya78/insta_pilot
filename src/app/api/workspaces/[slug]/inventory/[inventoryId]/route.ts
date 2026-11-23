import { NextResponse } from "next/server";
import { auth } from "@/auth";
import {
  getInventoryById,
  updateInventorySettings,
  InventoryNotFoundError,
  InventoryValidationError,
} from "@/lib/inventory/service";
import { TenantAccessDeniedError, TenantNotFoundError } from "@/lib/tenant/context";
import { ZodError } from "zod";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ slug: string; inventoryId: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { slug, inventoryId } = await params;

  try {
    const inventory = await getInventoryById(session.user.id, slug, inventoryId);
    return NextResponse.json(inventory);
  } catch (error) {
    if (error instanceof InventoryNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    if (error instanceof TenantAccessDeniedError || error instanceof TenantNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("Get inventory error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function PUT(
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
    const updated = await updateInventorySettings(session.user.id, slug, inventoryId, body);
    return NextResponse.json(updated);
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
    console.error("Update inventory error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

