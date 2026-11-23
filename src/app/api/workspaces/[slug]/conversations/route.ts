import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { listConversations } from "@/lib/instagram/conversation-service";
import { ConversationStatus, ConversationControlMode } from "@prisma/client";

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

  try {
    const result = await listConversations(session.user.id, slug, {
      status: (searchParams.get("status") as ConversationStatus) || undefined,
      controlMode: (searchParams.get("controlMode") as ConversationControlMode) || undefined,
      accountId: searchParams.get("accountId") || undefined,
      assignedUserId: searchParams.get("assignedUserId") || undefined,
      unassignedOnly: searchParams.get("unassignedOnly") === "true",
      assignedToMe: searchParams.get("assignedToMe") === "true",
      unreadOnly: searchParams.get("unreadOnly") === "true",
      search: searchParams.get("search") || undefined,
      limit: searchParams.get("limit") ? Number(searchParams.get("limit")) : undefined,
      cursor: searchParams.get("cursor") || undefined,
    });

    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      { error: (error as Error).message || "Failed to fetch conversations" },
      { status: 400 }
    );
  }
}

