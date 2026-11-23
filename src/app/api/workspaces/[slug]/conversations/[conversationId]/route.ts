import { NextResponse } from "next/server";
import { auth } from "@/auth";
import {
  getConversationDetails,
  updateConversationStatus,
  markConversationAsRead,
} from "@/lib/instagram/conversation-service";
import { ConversationStatus } from "@prisma/client";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ slug: string; conversationId: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { slug, conversationId } = await params;
  const { searchParams } = new URL(req.url);

  try {
    const details = await getConversationDetails(
      session.user.id,
      slug,
      conversationId,
      searchParams.get("limit") ? Number(searchParams.get("limit")) : 50,
      searchParams.get("cursor") || undefined
    );

    return NextResponse.json(details);
  } catch (error) {
    return NextResponse.json(
      { error: (error as Error).message || "Failed to load conversation details" },
      { status: 400 }
    );
  }
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ slug: string; conversationId: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { slug, conversationId } = await params;

  try {
    const body = await req.json();

    if (body.markAsRead) {
      await markConversationAsRead(session.user.id, slug, conversationId);
      return NextResponse.json({ success: true, markedAsRead: true });
    }

    if (body.status) {
      const result = await updateConversationStatus(
        session.user.id,
        slug,
        conversationId,
        body.status as ConversationStatus
      );
      return NextResponse.json(result);
    }

    return NextResponse.json({ error: "No valid action provided" }, { status: 400 });
  } catch (error) {
    return NextResponse.json(
      { error: (error as Error).message || "Failed to update conversation" },
      { status: 400 }
    );
  }
}

