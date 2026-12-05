import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { assertTenantAccess } from "@/lib/tenant/context";
import { prisma } from "@/lib/prisma";
import { TenantRole } from "@prisma/client";
import { sendOutboundInstagramMessage } from "@/lib/instagram/outbound-service";

const approveDraftSchema = z.object({
  text: z.string().trim().min(1, "Reply text cannot be empty").max(1000),
  aiJobId: z.string().optional(),
});

/**
 * POST /api/workspaces/[slug]/conversations/[conversationId]/ai-draft
 * Approves (optionally edited) AI draft, sends via Instagram, and clears pendingAiDraft.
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
    const context = await assertTenantAccess(session.user.id, slug, [
      TenantRole.OWNER,
      TenantRole.ADMIN,
      TenantRole.AGENT,
    ]);

    const body = await req.json();
    const parsed = approveDraftSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const result = await sendOutboundInstagramMessage({
      userId: session.user.id,
      slug,
      conversationId,
      text: parsed.data.text,
      idempotencyKey: parsed.data.aiJobId ? `approved_draft:${parsed.data.aiJobId}` : undefined,
    });

    await prisma.conversation.updateMany({
      where: { id: conversationId, tenantId: context.tenant.id },
      data: { pendingAiDraft: undefined, lastAutoReplyError: null },
    });

    return NextResponse.json({
      success: true,
      message: result.message,
      externalMessageId: result.externalMessageId,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to approve AI draft" },
      { status: 400 }
    );
  }
}

/**
 * DELETE /api/workspaces/[slug]/conversations/[conversationId]/ai-draft
 * Rejects/dismisses a pending AI draft without sending.
 */
export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ slug: string; conversationId: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { slug, conversationId } = await params;

  try {
    const context = await assertTenantAccess(session.user.id, slug, [
      TenantRole.OWNER,
      TenantRole.ADMIN,
      TenantRole.AGENT,
    ]);

    await prisma.conversation.updateMany({
      where: { id: conversationId, tenantId: context.tenant.id },
      data: { pendingAiDraft: undefined },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to dismiss AI draft" },
      { status: 400 }
    );
  }
}
