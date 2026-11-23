import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { assertTenantAccess, TenantAccessDeniedError, TenantNotFoundError } from "@/lib/tenant/context";
import { translateMessage } from "@/lib/ai/language/seller-translation";
import { z } from "zod";

const translateSchema = z.object({
  text: z.string().min(1, "Text is required"),
  targetLanguage: z.string().min(2).default("en"),
  sourceLanguage: z.string().optional(),
  direction: z.enum(["CUSTOMER_TO_SELLER", "SELLER_TO_CUSTOMER"]).optional(),
});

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
    await assertTenantAccess(session.user.id, slug);
    const body = await req.json();
    const validated = translateSchema.parse(body);

    const result = await translateMessage({
      text: validated.text,
      targetLanguage: validated.targetLanguage,
      sourceLanguage: validated.sourceLanguage,
    });

    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Validation failed", details: error.flatten().fieldErrors },
        { status: 400 }
      );
    }
    if (error instanceof TenantAccessDeniedError || error instanceof TenantNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("Seller translation error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

