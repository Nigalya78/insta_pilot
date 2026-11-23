import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { InboxClient } from "@/components/inbox/inbox-client";
import { prisma } from "@/lib/prisma";

export const instant = false;

export default async function InboxPage() {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/login");
  }

  // Resolve user's active tenant membership
  const membership = await prisma.tenantMembership.findFirst({
    where: { userId: session.user.id },
    include: { tenant: true },
  });

  if (!membership?.tenant) {
    redirect("/onboarding");
  }

  return <InboxClient slug={membership.tenant.slug} />;
}
