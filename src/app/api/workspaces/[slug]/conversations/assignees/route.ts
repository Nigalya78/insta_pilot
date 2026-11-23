import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { listEligibleAssignees } from "@/lib/instagram/assignment-service";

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
    const assignees = await listEligibleAssignees(session.user.id, slug);
    return NextResponse.json({ assignees });
  } catch (error: unknown) {
    return NextResponse.json(
      { error: (error as Error).message || "Failed to list eligible assignees" },
      { status: 400 }
    );
  }
}

