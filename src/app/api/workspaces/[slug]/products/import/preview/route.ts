import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { previewProductCsvImport } from "@/lib/product/csv-import-service";
import {
  TenantAccessDeniedError,
  TenantNotFoundError,
} from "@/lib/tenant/context";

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
    let csvContent = "";
    const contentType = req.headers.get("content-type") || "";

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const file = formData.get("file");

      if (!file || !(file instanceof Blob)) {
        return NextResponse.json(
          { error: "No CSV file provided in form data" },
          { status: 400 }
        );
      }

      // Check file size (max 5MB)
      if (file.size > 5 * 1024 * 1024) {
        return NextResponse.json(
          { error: "File exceeds 5MB size limit" },
          { status: 400 }
        );
      }

      csvContent = await file.text();
    } else {
      const body = await req.json().catch(() => ({}));
      csvContent = body.csvContent || "";
    }

    if (!csvContent || csvContent.trim().length === 0) {
      return NextResponse.json(
        { error: "CSV file content is empty" },
        { status: 400 }
      );
    }

    const preview = await previewProductCsvImport(
      session.user.id,
      slug,
      csvContent
    );

    return NextResponse.json({
      success: true,
      preview,
    });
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

    console.error("CSV import preview error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to process and validate CSV file",
      },
      { status: 500 }
    );
  }
}

