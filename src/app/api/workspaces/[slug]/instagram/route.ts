import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { getConnectAuthorizationUrl, listConnectedAccounts } from "@/lib/instagram/service";
import { getMetaConfigStatus } from "@/lib/instagram/config";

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
    const configStatus = getMetaConfigStatus();
    const accounts = await listConnectedAccounts(session.user.id, slug);

    return NextResponse.json({
      isConfigured: configStatus.isConfigured,
      missingVariables: configStatus.missingVariables,
      accounts,
    });
  } catch (error) {
    return NextResponse.json(
      { error: (error as Error).message || "Failed to list Instagram accounts" },
      { status: 400 }
    );
  }
}

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { slug } = await params;

  try {
    const result = await getConnectAuthorizationUrl(session.user.id, slug);
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      { error: (error as Error).message || "Failed to initiate Instagram connection" },
      { status: 400 }
    );
  }
}

