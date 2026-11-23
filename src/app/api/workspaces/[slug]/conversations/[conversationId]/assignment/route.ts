import { NextResponse } from "next/server";
import { auth } from "@/auth";
import {
  assignConversation,
  updateConversationControlMode,
  takeoverConversation,
  getConversationActivityHistory,
} from "@/lib/instagram/assignment-service";
import { ConversationControlMode } from "@prisma/client";

/**
 * GET /api/workspaces/[slug]/conversations/[conversationId]/assignment
 * Retrieves activity & assignment history for a conversation
 */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ slug: string; conversationId: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { slug, conversationId } = await params;

  try {
    const history = await getConversationActivityHistory(session.user.id, slug, conversationId);
    return NextResponse.json({ history });
  } catch (error: unknown) {
    return NextResponse.json(
      { error: (error as Error).message || "Failed to load activity history" },
      { status: 400 }
    );
  }
}

/**
 * POST /api/workspaces/[slug]/conversations/[conversationId]/assignment
 * Assign, reassign, unassign, update control mode, or perform human takeover
 */
export async function POST(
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
    const { action, assignToUserId, controlMode, notes } = body;

    // 1. Human Takeover Action
    if (action === "takeover") {
      const updated = await takeoverConversation({
        userId: session.user.id,
        slug,
        conversationId,
      });
      return NextResponse.json({ success: true, action: "takeover", conversation: updated });
    }

    // 2. Control Mode Change (AI_ACTIVE, HUMAN_ACTIVE, PAUSED)
    if (action === "control_mode" && controlMode) {
      if (!Object.values(ConversationControlMode).includes(controlMode)) {
        return NextResponse.json({ error: "Invalid control mode" }, { status: 400 });
      }

      const updated = await updateConversationControlMode({
        userId: session.user.id,
        slug,
        conversationId,
        controlMode,
        notes,
      });
      return NextResponse.json({ success: true, action: "control_mode", conversation: updated });
    }

    // 3. Assignment / Reassignment / Unassignment
    if (action === "assign") {
      const updated = await assignConversation({
        userId: session.user.id,
        slug,
        conversationId,
        assignToUserId: assignToUserId || null,
        notes,
      });
      return NextResponse.json({ success: true, action: "assign", conversation: updated });
    }

    return NextResponse.json({ error: "Invalid assignment action requested" }, { status: 400 });
  } catch (error: unknown) {
    return NextResponse.json(
      { error: (error as Error).message || "Failed to process assignment" },
      { status: 400 }
    );
  }
}

