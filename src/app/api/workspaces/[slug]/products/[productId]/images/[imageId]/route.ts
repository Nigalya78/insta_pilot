import { NextResponse } from "next/server";
import { auth } from "@/auth";
import {
  removeProductImage,
  setPrimaryProductImage,
  replaceProductImage,
  ProductNotFoundError,
  ImageNotFoundError,
  ProductValidationError,
} from "@/lib/product/service";
import { TenantAccessDeniedError, TenantNotFoundError } from "@/lib/tenant/context";

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ slug: string; productId: string; imageId: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { slug, productId, imageId } = await params;

  try {
    const result = await removeProductImage(session.user.id, slug, productId, imageId);
    return NextResponse.json(
      { message: "Product image removed successfully", ...result },
      { status: 200 }
    );
  } catch (error) {
    if (
      error instanceof ImageNotFoundError ||
      error instanceof ProductNotFoundError ||
      error instanceof TenantNotFoundError
    ) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    if (error instanceof TenantAccessDeniedError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("Remove product image error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ slug: string; productId: string; imageId: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { slug, productId, imageId } = await params;

  try {
    const contentType = req.headers.get("content-type") || "";

    // If multipart/form-data, handle image replacement
    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const file = formData.get("file") as File | null;
      if (!file) {
        return NextResponse.json({ error: "No replacement file provided" }, { status: 400 });
      }

      const buffer = Buffer.from(await file.arrayBuffer());
      const updated = await replaceProductImage(session.user.id, slug, productId, imageId, {
        buffer,
        mimeType: file.type,
        originalName: file.name,
      });

      return NextResponse.json({
        message: "Image replaced successfully",
        image: updated,
      });
    }

    // JSON body: handle setting primary or metadata
    const body = await req.json();
    if (body.isPrimary) {
      const updatedImages = await setPrimaryProductImage(session.user.id, slug, productId, imageId);
      return NextResponse.json({
        message: "Primary image updated successfully",
        images: updatedImages,
      });
    }

    return NextResponse.json({ message: "No changes applied" });
  } catch (error) {
    if (
      error instanceof ImageNotFoundError ||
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
    console.error("Patch product image error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
