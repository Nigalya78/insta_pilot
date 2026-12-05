import { NextResponse } from "next/server";
import { z } from "zod";
import { resolveUserFromRequest } from "@/lib/auth/mobile-token";
import { assertTenantAccess } from "@/lib/tenant/context";
import { prisma } from "@/lib/prisma";

const registerDeviceSchema = z.object({
  workspaceSlug: z.string().optional(),
  deviceToken: z.string().min(10, "Valid device token required"),
  platform: z.enum(["ANDROID", "IOS"]).default("ANDROID"),
  deviceName: z.string().optional(),
  appVersion: z.string().optional(),
});

export async function POST(req: Request) {
  try {
    const userPayload = await resolveUserFromRequest(req);
    if (!userPayload) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const parsed = registerDeviceSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { workspaceSlug, deviceToken, platform, deviceName, appVersion } = parsed.data;

    let targetTenantId: string;
    if (workspaceSlug) {
      const { tenant } = await assertTenantAccess(userPayload.id, workspaceSlug);
      targetTenantId = tenant.id;
    } else {
      const membership = await prisma.tenantMembership.findFirst({
        where: { userId: userPayload.id },
        select: { tenantId: true },
      });
      if (!membership) {
        return NextResponse.json(
          { error: "No workspace found for user to associate device notifications" },
          { status: 400 }
        );
      }
      targetTenantId = membership.tenantId;
    }

    // Upsert mobile device token
    const record = await prisma.mobileDeviceToken.upsert({
      where: {
        userId_deviceToken: {
          userId: userPayload.id,
          deviceToken,
        },
      },
      update: {
        tenantId: targetTenantId,
        platform,
        deviceName: deviceName || null,
        appVersion: appVersion || null,
        updatedAt: new Date(),
      },
      create: {
        userId: userPayload.id,
        tenantId: targetTenantId,
        deviceToken,
        platform,
        deviceName: deviceName || null,
        appVersion: appVersion || null,
      },
    });

    return NextResponse.json({
      success: true,
      registeredId: record.id,
      platform: record.platform,
    });
  } catch (error) {
    console.error("Mobile device registration error:", error);
    return NextResponse.json(
      { error: "Failed to register mobile device token" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const userPayload = await resolveUserFromRequest(req);
    if (!userPayload) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    let deviceToken: string | undefined;
    try {
      const body = await req.json();
      if (body && typeof body.deviceToken === "string" && body.deviceToken.trim()) {
        deviceToken = body.deviceToken.trim();
      }
    } catch {
      // Optional JSON body
    }

    const result = await prisma.mobileDeviceToken.deleteMany({
      where: {
        userId: userPayload.id,
        ...(deviceToken ? { deviceToken } : {}),
      },
    });

    return NextResponse.json({
      success: true,
      removedCount: result.count,
    });
  } catch (error) {
    console.error("Mobile device unregistration error:", error);
    return NextResponse.json(
      { error: "Failed to unregister mobile device token" },
      { status: 500 }
    );
  }
}
