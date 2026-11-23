import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { getWorkspaceAISettings, updateWorkspaceAISettings } from "@/lib/ai/ai-service";
import { WorkspaceAISettingsUpdateSchema } from "@/lib/ai/schemas";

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
    const settings = await getWorkspaceAISettings(session.user.id, slug);
    return NextResponse.json({ settings });
  } catch (error: unknown) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to load AI settings" },
      { status: 400 }
    );
  }
}

export async function PATCH(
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
    const validated = WorkspaceAISettingsUpdateSchema.parse(body);
    const settings = await updateWorkspaceAISettings(session.user.id, slug, validated);
    return NextResponse.json({ settings });
  } catch (error: unknown) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to update AI settings" },
      { status: 400 }
    );
  }
}

