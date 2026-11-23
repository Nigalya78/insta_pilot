import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { reprocessKnowledgeDocument } from "@/lib/ai/knowledge-service";

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ slug: string; documentId: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { slug, documentId } = await params;

  try {
    const document = await reprocessKnowledgeDocument(session.user.id, slug, documentId);
    return NextResponse.json({ document });
  } catch (error: unknown) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to reprocess document" },
      { status: 400 }
    );
  }
}

