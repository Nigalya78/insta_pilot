import { NextResponse } from "next/server";
import { auth } from "@/auth";
import {
  updateProductVariant,
  deleteProductVariant,
  ProductConflictError,
  ProductNotFoundError,
  VariantNotFoundError,
  ProductValidationError,
} from "@/lib/product/service";
import { TenantAccessDeniedError, TenantNotFoundError } from "@/lib/tenant/context";
import { ZodError } from "zod";

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ slug: string; productId: string; variantId: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { slug, productId, variantId } = await params;

  try {
    const body = await req.json();
    const variant = await updateProductVariant(session.user.id, slug, productId, variantId, body);
    return NextResponse.json(
      { message: "Product variant updated successfully", variant },
      { status: 200 }
    );
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        { error: "Validation failed", details: error.flatten().fieldErrors },
        { status: 400 }
      );
    }
    if (
      error instanceof VariantNotFoundError ||
      error instanceof ProductNotFoundError ||
      error instanceof TenantNotFoundError
    ) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    if (error instanceof ProductConflictError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    if (error instanceof ProductValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    if (error instanceof TenantAccessDeniedError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("Update product variant error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ slug: string; productId: string; variantId: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { slug, productId, variantId } = await params;

  try {
    const result = await deleteProductVariant(session.user.id, slug, productId, variantId);
    return NextResponse.json(
      { message: "Product variant deleted successfully", ...result },
      { status: 200 }
    );
  } catch (error) {
    if (
      error instanceof VariantNotFoundError ||
      error instanceof ProductNotFoundError ||
      error instanceof TenantNotFoundError
    ) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    if (error instanceof TenantAccessDeniedError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("Delete product variant error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

