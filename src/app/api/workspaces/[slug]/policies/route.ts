import { NextResponse } from "next/server";
import { auth } from "@/auth";
import {
  getBusinessPolicies,
  createBusinessPolicy,
} from "@/lib/profile/service";
import { TenantAccessDeniedError, TenantNotFoundError } from "@/lib/tenant/context";
import { PolicyType } from "@prisma/client";
import { ZodError } from "zod";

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
  const typeParam = searchParams.get("type");
  const policyType = typeParam && Object.values(PolicyType).includes(typeParam as PolicyType)
    ? (typeParam as PolicyType)
    : undefined;

  try {
    const result = await getBusinessPolicies(session.user.id, slug, policyType);
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof TenantAccessDeniedError || error instanceof TenantNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("Get business policies error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(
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
    const policy = await createBusinessPolicy(session.user.id, slug, body);
    return NextResponse.json(
      { message: "Business policy created successfully", policy },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        { error: "Validation failed", details: error.flatten().fieldErrors },
        { status: 400 }
      );
    }
    if (error instanceof TenantAccessDeniedError || error instanceof TenantNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("Create business policy error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

