import { NextResponse } from "next/server";
import { auth } from "@/auth";
import {
  uploadProductImage,
  ProductNotFoundError,
  VariantNotFoundError,
  ProductValidationError,
} from "@/lib/product/service";
import { TenantAccessDeniedError, TenantNotFoundError } from "@/lib/tenant/context";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ slug: string; productId: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { slug, productId } = await params;

  try {
    const formData = await req.formData();
    const files = formData.getAll("files") as File[];
    const singleFile = formData.get("file") as File | null;
    const variantId = (formData.get("variantId") as string) || null;
    const isPrimary = formData.get("isPrimary") === "true";
    const altText = (formData.get("altText") as string) || null;

    const allFiles: File[] = [];
    if (singleFile) {
      allFiles.push(singleFile);
    }
    for (const f of files) {
      if (!allFiles.includes(f)) {
        allFiles.push(f);
      }
    }

    if (allFiles.length === 0) {
      return NextResponse.json(
        { error: "No image files provided in form data" },
        { status: 400 }
      );
    }

    const uploadedImages = [];
    for (let i = 0; i < allFiles.length; i++) {
      const file = allFiles[i];
      const buffer = Buffer.from(await file.arrayBuffer());

      const image = await uploadProductImage(session.user.id, slug, productId, {
        buffer,
        mimeType: file.type,
        originalName: file.name,
        altText,
        variantId,
        isPrimary: i === 0 ? isPrimary : false,
      });

      uploadedImages.push(image);
    }

    return NextResponse.json(
      {
        message: `${uploadedImages.length} image(s) uploaded successfully`,
        images: uploadedImages,
        image: uploadedImages[0],
      },
      { status: 201 }
    );
  } catch (error) {
    if (
      error instanceof ProductNotFoundError ||
      error instanceof VariantNotFoundError ||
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
    console.error("Product image upload error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

