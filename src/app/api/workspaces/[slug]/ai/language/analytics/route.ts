import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { assertTenantAccess, TenantAccessDeniedError, TenantNotFoundError } from "@/lib/tenant/context";
import { getWorkspaceLanguageAnalytics } from "@/lib/ai/language/language-analytics";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { slug } = await params;

  try {
    const context = await assertTenantAccess(session.user.id, slug);
    const analytics = await getWorkspaceLanguageAnalytics(context.tenantId);
    return NextResponse.json(analytics);
  } catch (error) {
    if (error instanceof TenantAccessDeniedError || error instanceof TenantNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("Language analytics error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

