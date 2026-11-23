import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { executeProductCsvImport } from "@/lib/product/csv-import-service";
import {
  TenantAccessDeniedError,
  TenantNotFoundError,
} from "@/lib/tenant/context";
import { ProductStatus } from "@prisma/client";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { slug } = await params;

  try {
    const body = await req.json().catch(() => ({}));
    const { rows, defaultStatus } = body;

    if (!Array.isArray(rows) || rows.length === 0) {
      return NextResponse.json(
        { error: "No valid product records provided for import" },
        { status: 400 }
      );
    }

    const statusToUse =
      defaultStatus === "DRAFT" ? ProductStatus.DRAFT : ProductStatus.ACTIVE;

    const result = await executeProductCsvImport(
      session.user.id,
      slug,
      rows,
      { defaultStatus: statusToUse }
    );

    return NextResponse.json(result);
  } catch (error) {
    if (
      error instanceof TenantAccessDeniedError ||
      error instanceof TenantNotFoundError
    ) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode }
      );
    }

    console.error("CSV import execution error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to execute CSV product import",
      },
      { status: 500 }
    );
  }
}

