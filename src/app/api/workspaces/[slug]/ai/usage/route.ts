import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { getWorkspaceAIUsage } from "@/lib/ai/ai-service";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { slug } = await params;
  const { searchParams } = new URL(req.url);
  const limit = parseInt(searchParams.get("limit") || "20", 10);

  try {
    const data = await getWorkspaceAIUsage(session.user.id, slug, limit);
    return NextResponse.json(data);
  } catch (error: unknown) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to load AI usage" },
      { status: 400 }
    );
  }
}

