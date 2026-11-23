import { NextResponse } from "next/server";
import { auth } from "@/auth";
import {
  archiveProduct,
  ProductNotFoundError,
} from "@/lib/product/service";
import { TenantAccessDeniedError, TenantNotFoundError } from "@/lib/tenant/context";

async function handleArchive(
  userId: string,
  slug: string,
  productId: string
) {
  const product = await archiveProduct(userId, slug, productId);
  return NextResponse.json(
    { message: "Product archived successfully", product },
    { status: 200 }
  );
}

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ slug: string; productId: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { slug, productId } = await params;

  try {
    return await handleArchive(session.user.id, slug, productId);
  } catch (error) {
    if (error instanceof ProductNotFoundError || error instanceof TenantNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    if (error instanceof TenantAccessDeniedError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("Archive product error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function PATCH(
  _req: Request,
  { params }: { params: Promise<{ slug: string; productId: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { slug, productId } = await params;

  try {
    return await handleArchive(session.user.id, slug, productId);
  } catch (error) {
    if (error instanceof ProductNotFoundError || error instanceof TenantNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    if (error instanceof TenantAccessDeniedError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("Archive product error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

