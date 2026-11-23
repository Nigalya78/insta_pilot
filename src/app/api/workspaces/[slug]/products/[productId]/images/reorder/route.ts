import { NextResponse } from "next/server";
import { auth } from "@/auth";
import {
  reorderProductImages,
  ProductNotFoundError,
  ProductValidationError,
} from "@/lib/product/service";
import { TenantAccessDeniedError, TenantNotFoundError } from "@/lib/tenant/context";

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ slug: string; productId: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { slug, productId } = await params;

  try {
    const body = await req.json();
    if (!Array.isArray(body.orders)) {
      return NextResponse.json(
        { error: "Expected 'orders' array with { id, displayOrder }" },
        { status: 400 }
      );
    }

    const updatedImages = await reorderProductImages(
      session.user.id,
      slug,
      productId,
      body.orders
    );

    return NextResponse.json({
      message: "Images reordered successfully",
      images: updatedImages,
    });
  } catch (error) {
    if (
      error instanceof ProductNotFoundError ||
      error instanceof TenantNotFoundError
    ) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    if (error instanceof ProductValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    if (error instanceof TenantAccessDeniedError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("Reorder images error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

