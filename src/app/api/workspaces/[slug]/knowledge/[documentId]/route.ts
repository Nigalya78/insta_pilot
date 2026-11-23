import { NextResponse } from "next/server";
import { auth } from "@/auth";
import {
  getKnowledgeDocument,
  deleteKnowledgeDocument,
} from "@/lib/ai/knowledge-service";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ slug: string; documentId: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { slug, documentId } = await params;

  try {
    const document = await getKnowledgeDocument(session.user.id, slug, documentId);
    return NextResponse.json({ document });
  } catch (error: unknown) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to load document" },
      { status: 404 }
    );
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ slug: string; documentId: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { slug, documentId } = await params;

  try {
    const result = await deleteKnowledgeDocument(session.user.id, slug, documentId);
    return NextResponse.json(result);
  } catch (error: unknown) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to delete document" },
      { status: 400 }
    );
  }
}

