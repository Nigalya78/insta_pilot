import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { generateConversationSuggestion } from "@/lib/ai/ai-service";
import { GenerateAISuggestionSchema } from "@/lib/ai/schemas";
import { rateLimit } from "@/lib/security/rate-limit";
import { logger } from "@/lib/logger";

/**
 * POST /api/workspaces/[slug]/conversations/[conversationId]/ai-suggest
 * Generates structured AI suggestion for agent assistance in inbox.
 * Never sends messages directly. Checks control mode and workspace configuration.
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

  // Rate limiting guard: max 30 AI requests per minute per user
  const limiter = rateLimit(`ai_suggest_${session.user.id}`, { limit: 30, windowMs: 60000 });
  if (!limiter.success) {
    logger.warn("AI suggest rate limit exceeded", { userId: session.user.id, conversationId });
    return NextResponse.json(
      { error: "Too many AI requests. Please slow down.", status: "FAILED" },
      { status: 429 }
    );
  }

  try {
    let providerName: string | undefined;
    let model: string | undefined;

    try {
      const body = await req.json();
      const parsed = GenerateAISuggestionSchema.safeParse(body);
      if (parsed.success) {
        providerName = parsed.data.provider;
        model = parsed.data.model;
      }
    } catch {
      // Body may be empty, proceed with defaults
    }

    const result = await generateConversationSuggestion({
      userId: session.user.id,
      slug,
      conversationId,
      providerName,
      model,
    });

    return NextResponse.json(result);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to generate AI suggestion";
    const statusCode = (error as { statusCode?: number }).statusCode || 500;

    return NextResponse.json(
      { error: message, status: "FAILED" },
      { status: statusCode }
    );
  }
}

