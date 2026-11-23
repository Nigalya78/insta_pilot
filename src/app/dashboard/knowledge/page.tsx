import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { KnowledgeClient } from "@/components/knowledge/knowledge-client";

export const instant = false;

export default async function KnowledgePage() {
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

  return <KnowledgeClient slug={membership.tenant.slug} role={membership.role} />;
}

