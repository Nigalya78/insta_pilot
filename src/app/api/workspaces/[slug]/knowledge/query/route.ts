import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { assertTenantAccess } from "@/lib/tenant/context";
import { retrieveRelevantKnowledge } from "@/lib/ai/knowledge-retrieval";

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
    const context = await assertTenantAccess(session.user.id, slug);
    const body = await req.json();
    const query = String(body.query || "").trim();

    if (!query) {
      return NextResponse.json({ error: "Query cannot be empty" }, { status: 400 });
    }

    const results = await retrieveRelevantKnowledge({
      tenantId: context.tenant.id,
      query,
      limit: body.limit ? parseInt(body.limit, 10) : 5,
      minSimilarity: body.minSimilarity ? parseFloat(body.minSimilarity) : 0.5,
    });

    return NextResponse.json({ query, results, count: results.length });
  } catch (error: unknown) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to execute knowledge query" },
      { status: 400 }
    );
  }
}

