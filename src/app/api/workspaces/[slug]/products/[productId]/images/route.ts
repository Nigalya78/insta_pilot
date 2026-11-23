import { NextResponse } from "next/server";
import { auth } from "@/auth";
import {
  addProductImage,
  ProductNotFoundError,
  VariantNotFoundError,
  ProductValidationError,
} from "@/lib/product/service";
import { TenantAccessDeniedError, TenantNotFoundError } from "@/lib/tenant/context";
import { ZodError } from "zod";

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
    const body = await req.json();
    const image = await addProductImage(session.user.id, slug, productId, body);
    return NextResponse.json(
      { message: "Product image metadata added successfully", image },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        { error: "Validation failed", details: error.flatten().fieldErrors },
        { status: 400 }
      );
    }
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
    console.error("Add product image error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

