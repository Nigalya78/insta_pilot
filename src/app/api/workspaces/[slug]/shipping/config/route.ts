import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { assertTenantAccess, TenantAccessDeniedError, TenantNotFoundError } from "@/lib/tenant/context";
import { updateShippingConfigSchema } from "@/lib/logistics/validation";
import { Prisma, TenantRole } from "@prisma/client";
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

  try {
    const context = await assertTenantAccess(session.user.id, slug);

    let config = await prisma.shippingConfiguration.findUnique({
      where: { tenantId: context.tenantId },
    });

    if (!config) {
      config = await prisma.shippingConfiguration.create({
        data: { tenantId: context.tenantId },
      });
    }

    // Omit sensitive password from response
    const { shiprocketPassword, ...safeConfig } = config;

    return NextResponse.json({
      ...safeConfig,
      hasShiprocketPassword: Boolean(shiprocketPassword),
    });
  } catch (error) {
    if (error instanceof TenantAccessDeniedError || error instanceof TenantNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("Get shipping config error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { slug } = await params;

  try {
    const context = await assertTenantAccess(session.user.id, slug, [
      TenantRole.OWNER,
      TenantRole.ADMIN,
    ]);

    const body = await req.json();
    const validated = updateShippingConfigSchema.parse(body);

    const updateData: Prisma.ShippingConfigurationUpdateInput = {
      defaultProvider: validated.defaultProvider,
      flatRate: validated.flatRate,
      freeShippingThreshold: validated.freeShippingThreshold ?? null,
      enableFreeShipping: validated.enableFreeShipping,
      enableWeightTiers: validated.enableWeightTiers,
      enableZones: validated.enableZones,
      defaultWeightGrams: validated.defaultWeightGrams,
      defaultLengthCm: validated.defaultLengthCm,
      defaultWidthCm: validated.defaultWidthCm,
      defaultHeightCm: validated.defaultHeightCm,
      pickupAddress: (validated.pickupAddress as Prisma.InputJsonValue) ?? undefined,
      isSandbox: validated.isSandbox,
    };

    if (validated.shiprocketEmail !== undefined) {
      updateData.shiprocketEmail = validated.shiprocketEmail || null;
    }
    if (validated.shiprocketPassword) {
      updateData.shiprocketPassword = validated.shiprocketPassword;
      // Invalidate existing token
      updateData.shiprocketToken = null;
      updateData.shiprocketTokenExpiry = null;
    }

    const config = await prisma.shippingConfiguration.upsert({
      where: { tenantId: context.tenantId },
      create: {
        tenantId: context.tenantId,
        defaultProvider: validated.defaultProvider,
        flatRate: validated.flatRate,
        freeShippingThreshold: validated.freeShippingThreshold ?? null,
        enableFreeShipping: validated.enableFreeShipping,
        enableWeightTiers: validated.enableWeightTiers,
        enableZones: validated.enableZones,
        defaultWeightGrams: validated.defaultWeightGrams,
        defaultLengthCm: validated.defaultLengthCm,
        defaultWidthCm: validated.defaultWidthCm,
        defaultHeightCm: validated.defaultHeightCm,
        pickupAddress: (validated.pickupAddress as Prisma.InputJsonValue) ?? undefined,
        shiprocketEmail: validated.shiprocketEmail || null,
        shiprocketPassword: validated.shiprocketPassword || null,
        isSandbox: validated.isSandbox,
      },
      update: updateData,
    });

    const { shiprocketPassword, ...safeConfig } = config;

    return NextResponse.json({
      ...safeConfig,
      hasShiprocketPassword: Boolean(shiprocketPassword),
    });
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
    console.error("Update shipping config error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
