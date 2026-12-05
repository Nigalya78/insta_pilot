import { cache } from "react";
import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { getUserWorkspaceOptions } from "@/lib/tenant/service";

export const requireDashboardShellContext = cache(async (requestedSlug?: string) => {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/login");
  }

  const workspaces = await getUserWorkspaceOptions(session.user.id);
  if (workspaces.length === 0) {
    redirect("/onboarding");
  }

  const currentWorkspace =
    (requestedSlug ? workspaces.find((w) => w.slug === requestedSlug) : undefined) ||
    workspaces[0];

  return {
    session,
    user: {
      id: session.user.id,
      name: session.user.name,
      email: session.user.email,
    },
    workspaces,
    currentWorkspace,
  };
});
