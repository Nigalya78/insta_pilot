"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { BusinessCategory } from "@prisma/client";

export function CreateWorkspaceDialog() {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [category, setCategory] = useState<BusinessCategory>(BusinessCategory.CLOTHING);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/workspaces", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          slug: slug ? slug.trim() : undefined,
          category,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Failed to create workspace");
        return;
      }

      setIsOpen(false);
      setName("");
      setSlug("");
      router.refresh();
      router.push(`/dashboard/${data.workspace.slug}`);
    } catch (err) {
      console.error(err);
      setError("An unexpected error occurred");
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <button
        onClick={() => setIsOpen(true)}
        className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-lg text-white bg-[#833AB4] hover:bg-[#712F9D] transition shadow-sm"
      >
        + New Business Workspace
      </button>

      {isOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/50 flex items-center justify-center p-4">
          <div className="bg-[var(--ip-surface)] rounded-xl max-w-md w-full p-6 shadow-xl border border-[var(--ip-border)]">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-bold text-[var(--ip-text)]">
                Create Business Workspace
              </h3>
              <button
                onClick={() => setIsOpen(false)}
                className="text-[var(--ip-text-muted)] hover:text-[var(--ip-text-secondary)]"
              >
                ×
              </button>
            </div>

            {error && (
              <div className="mb-4 p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-lg text-sm">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-[var(--ip-text-secondary)]">
                  Business Name
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Royal Silk Boutique"
                  className="mt-1 block w-full px-3 py-2 border border-[var(--ip-border)] rounded-lg text-sm focus:ring-2 focus:ring-[#833AB4]/20 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-[var(--ip-text-secondary)]">
                  Workspace Slug (Optional)
                </label>
                <input
                  type="text"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value.toLowerCase())}
                  placeholder="e.g. royal-silk"
                  className="mt-1 block w-full px-3 py-2 border border-[var(--ip-border)] rounded-lg text-sm focus:ring-2 focus:ring-[#833AB4]/20 focus:outline-none"
                />
                <p className="mt-1 text-xs text-[var(--ip-text-secondary)]">
                  Letters, numbers, and hyphens. Auto-generated from name if left empty.
                </p>
              </div>

              <div>
                <label className="block text-sm font-medium text-[var(--ip-text-secondary)]">
                  Business Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as BusinessCategory)}
                  className="mt-1 block w-full px-3 py-2 border border-[var(--ip-border)] rounded-lg text-sm focus:ring-2 focus:ring-[#833AB4]/20 focus:outline-none bg-[var(--ip-surface)]"
                >
                  <option value={BusinessCategory.CLOTHING}>Clothing & Apparel</option>
                  <option value={BusinessCategory.JEWELLERY}>Jewellery & Accessories</option>
                  <option value={BusinessCategory.FOOD}>Homemade Food & Snacks</option>
                  <option value={BusinessCategory.BEAUTY}>Beauty & Cosmetics</option>
                  <option value={BusinessCategory.OTHER}>Other Business</option>
                </select>
              </div>

              <div className="mt-6 flex justify-end space-x-3">
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="px-4 py-2 border border-[var(--ip-border)] text-sm font-medium rounded-lg text-[var(--ip-text-secondary)] hover:bg-[var(--ip-bg-secondary)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-4 py-2 border border-transparent text-sm font-medium rounded-lg text-white bg-[#833AB4] hover:bg-[#712F9D] disabled:opacity-50"
                >
                  {loading ? "Creating..." : "Create Workspace"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

