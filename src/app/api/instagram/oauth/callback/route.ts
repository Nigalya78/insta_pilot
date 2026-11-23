import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { handleOAuthCallback } from "@/lib/instagram/service";

export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json(
      { error: "Unauthorized: Please log in before completing Instagram connection" },
      { status: 401 }
    );
  }

  const { searchParams } = new URL(req.url);
  const code = searchParams.get("code");
  const state = searchParams.get("state");
  const error = searchParams.get("error");
  const errorDescription = searchParams.get("error_description");

  if (error) {
    return NextResponse.redirect(
      new URL(`/dashboard?error=${encodeURIComponent(errorDescription || error)}`, req.url)
    );
  }

  if (!code || !state) {
    return NextResponse.json(
      { error: "Invalid OAuth callback: missing code or state" },
      { status: 400 }
    );
  }

  try {
    const account = await handleOAuthCallback({
      code,
      state,
      authenticatedUserId: session.user.id,
    });

    return NextResponse.redirect(
      new URL(`/dashboard/settings/instagram?success=${encodeURIComponent(account.username)}`, req.url)
    );
  } catch (err) {
    return NextResponse.redirect(
      new URL(`/dashboard/settings/instagram?error=${encodeURIComponent((err as Error).message)}`, req.url)
    );
  }
}

