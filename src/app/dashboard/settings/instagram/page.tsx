import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { InstagramSettingsClient } from "@/components/settings/instagram-settings-client";
import { prisma } from "@/lib/prisma";

export const instant = false;

export default async function InstagramSettingsPage() {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/login");
  }

  const membership = await prisma.tenantMembership.findFirst({
    where: { userId: session.user.id },
    include: { tenant: true },
  });

  if (!membership?.tenant) {
    redirect("/onboarding");
  }

  return <InstagramSettingsClient slug={membership.tenant.slug} />;
}
