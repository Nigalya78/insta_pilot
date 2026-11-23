import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { disconnectInstagramAccount } from "@/lib/instagram/service";

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ slug: string; accountId: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { slug, accountId } = await params;

  try {
    const updated = await disconnectInstagramAccount(session.user.id, slug, accountId);
    return NextResponse.json({ success: true, account: updated });
  } catch (error) {
    return NextResponse.json(
      { error: (error as Error).message || "Failed to disconnect Instagram account" },
      { status: 400 }
    );
  }
}

