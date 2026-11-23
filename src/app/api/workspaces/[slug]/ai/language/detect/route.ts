import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { assertTenantAccess, TenantAccessDeniedError, TenantNotFoundError } from "@/lib/tenant/context";
import { detectLanguage } from "@/lib/ai/language/language-detector";
import { SupportedLanguageCode } from "@/lib/ai/language/language-types";
import { z } from "zod";

const detectSchema = z.object({
  text: z.string().min(1, "Text is required"),
  previousLanguage: z.string().optional(),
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
    const validated = detectSchema.parse(body);

    const result = detectLanguage(validated.text, {
      previousLanguage: validated.previousLanguage as SupportedLanguageCode | undefined,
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
    console.error("Language detection error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
