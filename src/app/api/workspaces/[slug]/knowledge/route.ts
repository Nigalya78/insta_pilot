import { NextResponse } from "next/server";
import { auth } from "@/auth";
import {
  listKnowledgeDocuments,
  createKnowledgeDocument,
  CreateKnowledgeDocumentSchema,
} from "@/lib/ai/knowledge-service";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { slug } = await params;

  try {
    const documents = await listKnowledgeDocuments(session.user.id, slug);
    return NextResponse.json({ documents });
  } catch (error: unknown) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to list knowledge documents" },
      { status: 400 }
    );
  }
}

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
    const body = await req.json();
    const validated = CreateKnowledgeDocumentSchema.parse(body);
    const document = await createKnowledgeDocument(session.user.id, slug, validated);
    return NextResponse.json({ document }, { status: 201 });
  } catch (error: unknown) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to create knowledge document" },
      { status: 400 }
    );
  }
}

