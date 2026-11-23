import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { sendOutboundInstagramMessage } from "@/lib/instagram/outbound-service";
import {
  GraphAPIError,
  MessagingWindowExpiredError,
  TokenExpiredOrRevokedError,
  RateLimitExceededError,
} from "@/lib/instagram/graph-api-client";
import { TenantAccessDeniedError, TenantNotFoundError } from "@/lib/tenant/context";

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
    const { text, idempotencyKey } = body;

    if (!text || typeof text !== "string" || text.trim() === "") {
      return NextResponse.json({ error: "Message text is required" }, { status: 400 });
    }

    const result = await sendOutboundInstagramMessage({
      userId: session.user.id,
      slug,
      conversationId,
      text: text.trim(),
      idempotencyKey,
    });

    return NextResponse.json({
      success: true,
      message: result.message,
      externalMessageId: result.externalMessageId,
    });
  } catch (error: unknown) {
    if (error instanceof MessagingWindowExpiredError) {
      return NextResponse.json({ error: error.message, code: "WINDOW_EXPIRED" }, { status: 400 });
    }
    if (error instanceof TokenExpiredOrRevokedError) {
      return NextResponse.json({ error: error.message, code: "TOKEN_EXPIRED" }, { status: 401 });
    }
    if (error instanceof RateLimitExceededError) {
      return NextResponse.json({ error: error.message, code: "RATE_LIMITED" }, { status: 429 });
    }
    if (error instanceof TenantAccessDeniedError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    if (error instanceof TenantNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    if (error instanceof GraphAPIError) {
      return NextResponse.json({ error: error.message, code: error.type }, { status: error.statusCode });
    }

    return NextResponse.json(
      { error: (error as Error).message || "Failed to send message" },
      { status: 500 }
    );
  }
}

