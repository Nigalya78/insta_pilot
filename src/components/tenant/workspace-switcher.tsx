"use client";

import { useRouter } from "next/navigation";

export interface WorkspaceOption {
  id: string;
  name: string;
  slug: string;
  role: string;
}

interface WorkspaceSwitcherProps {
  workspaces: WorkspaceOption[];
  currentSlug?: string;
}

export function WorkspaceSwitcher({
  workspaces,
  currentSlug,
}: WorkspaceSwitcherProps) {
  const router = useRouter();

  if (workspaces.length === 0) return null;

  return (
    <div className="flex items-center space-x-2">
      <label htmlFor="workspace-select" className="text-xs font-medium text-[var(--ip-text-secondary)]">
        Workspace:
      </label>
      <select
        id="workspace-select"
        value={currentSlug ?? ""}
        onChange={(e) => {
          if (e.target.value) {
            router.push(`/dashboard/${e.target.value}`);
          } else {
            router.push("/dashboard");
          }
        }}
        className="px-2.5 py-1.5 text-xs font-medium bg-[var(--ip-bg-secondary)] border border-[var(--ip-border)] rounded-lg text-[var(--ip-text)] focus:outline-none focus:ring-2 focus:ring-[#833AB4]/20"
      >
        <option value="">Select Workspace...</option>
        {workspaces.map((w) => (
          <option key={w.id} value={w.slug}>
            {w.name} ({w.role})
          </option>
        ))}
      </select>
    </div>
  );
}

