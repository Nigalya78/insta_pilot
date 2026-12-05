"use client";

import { useState, useEffect, useCallback, useTransition } from "react";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

interface KnowledgeDocItem {
  id: string;
  title: string;
  documentType: string;
  status: "PENDING" | "PROCESSING" | "READY" | "FAILED";
  chunkCount: number;
  errorMessage: string | null;
  createdAt: string;
  _count?: {
    chunks: number;
  };
}

interface TestQueryResult {
  chunkId: string;
  documentId: string;
  documentTitle: string;
  documentType: string;
  content: string;
  similarity: number;
}

export function KnowledgeClient({ slug }: { slug: string; role?: string }) {
  const [docs, setDocs] = useState<KnowledgeDocItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newType, setNewType] = useState<string>("FAQ");
  const [newContent, setNewContent] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Test retrieval
  const [testQuery, setTestQuery] = useState("");
  const [testResults, setTestResults] = useState<TestQueryResult[]>([]);
  const [isQuerying, setIsQuerying] = useState(false);
  const [confirmDeleteDocId, setConfirmDeleteDocId] = useState<string | null>(null);
  const [deletingDoc, setDeletingDoc] = useState(false);

  const [, startTransition] = useTransition();

  const fetchDocs = useCallback(async () => {
    try {
      const res = await fetch(`/api/workspaces/${slug}/knowledge`);
      if (res.ok) {
        const data = await res.json();
        setDocs(data.documents || []);
      }
    } catch (err) {
      console.error("Failed to load knowledge documents:", err);
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    let ignore = false;
    async function load() {
      try {
        const res = await fetch(`/api/workspaces/${slug}/knowledge`);
        if (res.ok && !ignore) {
          const data = await res.json();
          setDocs(data.documents || []);
        }
      } catch (err) {
        console.error("Failed to load knowledge docs:", err);
      } finally {
        if (!ignore) setLoading(false);
      }
    }
    load();
    return () => {
      ignore = true;
    };
  }, [slug]);

  const handleCreateDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newContent.trim()) {
      setSubmitError("Please provide both a title and content.");
      return;
    }

    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const res = await fetch(`/api/workspaces/${slug}/knowledge`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: newTitle.trim(),
          documentType: newType,
          content: newContent.trim(),
        }),
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || "Failed to create knowledge document");
      }

      setNewTitle("");
      setNewContent("");
      setShowAddModal(false);
      startTransition(() => {
        fetchDocs();
      });
    } catch (err: unknown) {
      setSubmitError(err instanceof Error ? err.message : "Error creating document");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReprocess = async (docId: string) => {
    try {
      const res = await fetch(`/api/workspaces/${slug}/knowledge/${docId}/reprocess`, {
        method: "POST",
      });
      if (res.ok) {
        fetchDocs();
      }
    } catch (err) {
      console.error("Failed to reprocess:", err);
    }
  };

  const handleDelete = (docId: string) => {
    setConfirmDeleteDocId(docId);
  };

  const confirmDeleteDoc = async () => {
    if (!confirmDeleteDocId) return;
    setDeletingDoc(true);
    try {
      const res = await fetch(`/api/workspaces/${slug}/knowledge/${confirmDeleteDocId}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setDocs((prev) => prev.filter((d) => d.id !== confirmDeleteDocId));
        setConfirmDeleteDocId(null);
      }
    } catch (err) {
      console.error("Failed to delete document:", err);
    } finally {
      setDeletingDoc(false);
    }
  };

  const handleRunTestQuery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testQuery.trim()) return;

    setIsQuerying(true);
    setTestResults([]);

    try {
      const res = await fetch(`/api/workspaces/${slug}/knowledge/query`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: testQuery.trim(), limit: 4 }),
      });

      if (res.ok) {
        const data = await res.json();
        setTestResults(data.results || []);
      }
    } catch (err) {
      console.error("Query failed:", err);
    } finally {
      setIsQuerying(false);
    }
  };

  return (
    <div className="space-y-6 p-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--ip-text)] dark:text-[var(--ip-text)]">
            Knowledge Base & RAG
          </h1>
          <p className="text-sm text-[var(--ip-text-secondary)]">
            Store-specific policies, FAQs, size guides, and care instructions used by InstaPilot AI.
          </p>
        </div>
        <button
          onClick={() => setShowAddModal(true)}
          className="inline-flex items-center gap-2 rounded-lg bg-[#833AB4] px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-[#712F9D]"
        >
          <span>+ Add Knowledge</span>
        </button>
      </div>

      {/* Overview Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-[var(--ip-border)] bg-[var(--ip-surface)] p-4 shadow-sm dark:border-[var(--ip-border)] dark:bg-[var(--ip-bg-secondary)]">
          <p className="text-xs font-medium text-[var(--ip-text-secondary)]">Total Documents</p>
          <p className="mt-1 text-2xl font-bold text-[var(--ip-text)] dark:text-[var(--ip-text)]">{docs.length}</p>
        </div>
        <div className="rounded-xl border border-[var(--ip-border)] bg-[var(--ip-surface)] p-4 shadow-sm dark:border-[var(--ip-border)] dark:bg-[var(--ip-bg-secondary)]">
          <p className="text-xs font-medium text-[var(--ip-text-secondary)]">Indexed Chunks</p>
          <p className="mt-1 text-2xl font-bold text-[#833AB4]">
            {docs.reduce((sum, d) => sum + (d.chunkCount || 0), 0)}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--ip-border)] bg-[var(--ip-surface)] p-4 shadow-sm dark:border-[var(--ip-border)] dark:bg-[var(--ip-bg-secondary)]">
          <p className="text-xs font-medium text-[var(--ip-text-secondary)]">Embedding Model</p>
          <p className="mt-1 text-base font-semibold text-[var(--ip-text)] dark:text-[var(--ip-text)]">
            text-embedding-004 (768d)
          </p>
        </div>
      </div>

      {/* Main Grid: Document List & Test Retrieval */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Left / Center: Document List */}
        <div className="lg:col-span-2 space-y-4">
          <div className="rounded-xl border border-[var(--ip-border)] bg-[var(--ip-surface)] shadow-sm dark:border-[var(--ip-border)] dark:bg-[var(--ip-bg-secondary)]">
            <div className="border-b border-[var(--ip-border)] px-4 py-3 dark:border-[var(--ip-border)]">
              <h2 className="text-sm font-bold text-[var(--ip-text)] dark:text-[var(--ip-text)]">
                Knowledge Documents
              </h2>
            </div>

            {loading ? (
              <div className="p-8 text-center text-sm text-[var(--ip-text-muted)]">Loading documents...</div>
            ) : docs.length === 0 ? (
              <div className="p-8 text-center text-sm text-[var(--ip-text-muted)]">
                No knowledge documents added yet. Add FAQs, size guides, or delivery rules above.
              </div>
            ) : (
              <div className="divide-y divide-[var(--ip-divider)] dark:divide-[var(--ip-divider)]">
                {docs.map((doc) => (
                  <div key={doc.id} className="flex items-center justify-between p-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm text-[var(--ip-text)] dark:text-[var(--ip-text)]">
                          {doc.title}
                        </span>
                        <span className="rounded bg-[var(--ip-bg-secondary)] px-2 py-0.5 text-[10px] font-medium text-[var(--ip-text-secondary)] dark:bg-[var(--ip-bg-secondary)] dark:text-[var(--ip-text-secondary)]">
                          {doc.documentType}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                            doc.status === "READY"
                              ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                              : doc.status === "PROCESSING"
                              ? "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300"
                              : "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300"
                          }`}
                        >
                          {doc.status}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--ip-text-muted)]">
                        {doc.chunkCount} {doc.chunkCount === 1 ? "chunk" : "chunks"} indexed •{" "}
                        {new Date(doc.createdAt).toLocaleDateString()}
                      </p>
                      {doc.errorMessage && (
                        <p className="text-xs text-rose-500">Error: {doc.errorMessage}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleReprocess(doc.id)}
                        className="rounded border border-[var(--ip-border)] px-2.5 py-1 text-xs font-medium text-[var(--ip-text-secondary)] hover:bg-[var(--ip-bg-secondary)] dark:border-[var(--ip-border)] dark:text-[var(--ip-text-secondary)]"
                      >
                        Reprocess
                      </button>
                      <button
                        onClick={() => handleDelete(doc.id)}
                        className="rounded border border-rose-200 px-2.5 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:border-rose-900 dark:text-rose-400"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: RAG Semantic Test Query Console */}
        <div className="space-y-4">
          <div className="rounded-xl border border-[var(--ip-border)] bg-[var(--ip-surface)] p-4 shadow-sm dark:border-[var(--ip-border)] dark:bg-[var(--ip-bg-secondary)]">
            <h2 className="text-sm font-bold text-[var(--ip-text)] dark:text-[var(--ip-text)]">
              Semantic Search Tester
            </h2>
            <p className="mt-1 text-xs text-[var(--ip-text-secondary)]">
              Test how the AI retrieves knowledge for customer inquiries.
            </p>

            <form onSubmit={handleRunTestQuery} className="mt-3 space-y-3">
              <input
                type="text"
                placeholder="e.g., What is your return window?"
                value={testQuery}
                onChange={(e) => setTestQuery(e.target.value)}
                className="w-full rounded-lg border border-[var(--ip-border)] p-2 text-xs text-[var(--ip-text)] focus:border-[#833AB4] focus:outline-none dark:border-[var(--ip-border)] dark:bg-[var(--ip-bg-secondary)] dark:text-[var(--ip-text)]"
              />
              <button
                type="submit"
                disabled={isQuerying || !testQuery.trim()}
                className="w-full rounded-lg bg-[#833AB4] py-1.5 text-xs font-semibold text-white hover:bg-[#712F9D] disabled:opacity-50"
              >
                {isQuerying ? "Searching..." : "Test Retrieval"}
              </button>
            </form>

            {testResults.length > 0 && (
              <div className="mt-4 space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--ip-text-muted)]">
                  Matches ({testResults.length})
                </p>
                <div className="space-y-2">
                  {testResults.map((r, i) => (
                    <div
                      key={i}
                      className="rounded-lg border border-[var(--ip-divider)] bg-[var(--ip-bg-secondary)] p-2.5 text-xs dark:border-[var(--ip-border)] dark:bg-[var(--ip-bg-secondary)]/50"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-[var(--ip-text)] dark:text-[var(--ip-text)]">
                          {r.documentTitle}
                        </span>
                        <span className="text-[10px] font-bold text-[#833AB4]">
                          {(r.similarity * 100).toFixed(1)}% match
                        </span>
                      </div>
                      <p className="mt-1 text-[var(--ip-text-secondary)] dark:text-[var(--ip-text-secondary)] whitespace-pre-wrap">
                        {r.content}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Add Document Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-[var(--ip-surface)] p-6 shadow-xl dark:bg-[var(--ip-bg-secondary)]">
            <h3 className="text-lg font-bold text-[var(--ip-text)] dark:text-[var(--ip-text)]">
              Add Knowledge Document
            </h3>
            <p className="text-xs text-[var(--ip-text-secondary)] mt-0.5">
              Input store facts, FAQs, or policies. Text will be chunked and embedded automatically.
            </p>

            {submitError && (
              <div className="mt-3 rounded bg-rose-50 p-2 text-xs text-rose-600 dark:bg-rose-950/40 dark:text-rose-400">
                {submitError}
              </div>
            )}

            <form onSubmit={handleCreateDocument} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[var(--ip-text-secondary)] dark:text-[var(--ip-text-secondary)]">
                  Document Title
                </label>
                <input
                  type="text"
                  placeholder="e.g., 7-Day Return & Exchange Policy"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--ip-border)] p-2 text-xs text-[var(--ip-text)] focus:border-[#833AB4] focus:outline-none dark:border-[var(--ip-border)] dark:bg-[var(--ip-bg-secondary)] dark:text-[var(--ip-text)]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--ip-text-secondary)] dark:text-[var(--ip-text-secondary)]">
                  Document Type
                </label>
                <select
                  value={newType}
                  onChange={(e) => setNewType(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--ip-border)] p-2 text-xs text-[var(--ip-text)] focus:border-[#833AB4] focus:outline-none dark:border-[var(--ip-border)] dark:bg-[var(--ip-bg-secondary)] dark:text-[var(--ip-text)]"
                >
                  <option value="FAQ">FAQ (Questions & Answers)</option>
                  <option value="POLICY">Store Policy (Returns, Shipping, etc.)</option>
                  <option value="SIZE_GUIDE">Size & Fit Guide</option>
                  <option value="CARE_INSTRUCTIONS">Product Care Instructions</option>
                  <option value="INGREDIENTS_INFO">Ingredients & Shelf Life</option>
                  <option value="CUSTOM_TEXT">Custom Store Guidance</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--ip-text-secondary)] dark:text-[var(--ip-text-secondary)]">
                  Content (Markdown or Plain Text)
                </label>
                <textarea
                  rows={6}
                  placeholder="Paste FAQ questions, sizing chart details, or policy text..."
                  value={newContent}
                  onChange={(e) => setNewContent(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--ip-border)] p-2 text-xs text-[var(--ip-text)] focus:border-[#833AB4] focus:outline-none dark:border-[var(--ip-border)] dark:bg-[var(--ip-bg-secondary)] dark:text-[var(--ip-text)]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="rounded-lg border border-[var(--ip-border)] px-4 py-2 text-xs font-medium text-[var(--ip-text-secondary)] hover:bg-[var(--ip-bg-secondary)] dark:border-[var(--ip-border)] dark:text-[var(--ip-text-secondary)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="rounded-lg bg-[#833AB4] px-4 py-2 text-xs font-semibold text-white hover:bg-[#712F9D] disabled:opacity-50"
                >
                  {isSubmitting ? "Indexing..." : "Save & Index"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(confirmDeleteDocId)}
        title="Delete Knowledge Document"
        description="Are you sure you want to delete this knowledge document? All associated vector embeddings will be permanently removed."
        note="Your AI assistant will immediately stop referencing this document when answering customer DMs."
        confirmLabel="Delete Document"
        loading={deletingDoc}
        onConfirm={confirmDeleteDoc}
        onClose={() => setConfirmDeleteDocId(null)}
      />
    </div>
  );
}
