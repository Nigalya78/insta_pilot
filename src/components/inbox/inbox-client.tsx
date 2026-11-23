"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { getLanguageEntry } from "@/lib/ai/language/language-registry";

interface ConversationItem {
  id: string;
  participantId: string;
  participantUsername: string | null;
  participantName: string | null;
  status: "OPEN" | "PENDING" | "RESOLVED" | "ARCHIVED";
  controlMode: "AI_ACTIVE" | "HUMAN_ACTIVE" | "PAUSED";
  assignedUserId: string | null;
  assignedUser?: {
    id: string;
    name: string;
    email: string;
  } | null;
  detectedLanguage?: string | null;
  languageConfidence?: number | null;
  lastMessageAt: string;
  unreadCount: number;
  instagramAccount: {
    username: string;
    displayName: string | null;
  };
  customer: {
    id: string;
    name: string;
    email: string | null;
    phone: string | null;
  } | null;
  lastMessage?: {
    content: string | null;
    direction: "INBOUND" | "OUTBOUND";
    createdAt: string;
  } | null;
}

interface MessageItem {
  id: string;
  direction: "INBOUND" | "OUTBOUND";
  messageType: string;
  content: string | null;
  attachments: unknown;
  createdAt: string;
}

interface CustomerOrder {
  id: string;
  orderNumber: string;
  totalAmount: string;
  orderStatus: string;
  paymentStatus: string;
  createdAt: string;
}

interface ConversationDetail {
  conversation: ConversationItem & {
    customer?: {
      id: string;
      name: string;
      email: string | null;
      phone: string | null;
      orders: CustomerOrder[];
    } | null;
  };
  messages: MessageItem[];
}

interface ActivityItem {
  id: string;
  activityType: string;
  previousValue: string | null;
  newValue: string | null;
  notes: string | null;
  createdAt: string;
  actorUser: {
    id: string;
    name: string | null;
    email: string;
  } | null;
}

interface CartItem {
  id: string;
  productName: string;
  variantName: string | null;
  sku: string;
  unitPrice: string;
  quantity: number;
  lineTotal: string;
}

interface CartSummary {
  cartId: string;
  status: string;
  items: CartItem[];
  itemCount: number;
  subtotal: string;
  totalAmount: string;
  missingFields: string[];
  canPlaceOrder: boolean;
  createdOrderId: string | null;
}

export function InboxClient({ slug }: { slug: string }) {
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<ConversationDetail | null>(null);
  const [loadingList, setLoadingList] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [assignmentFilter, setAssignmentFilter] = useState<string>("ALL");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [replyText, setReplyText] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [assignees, setAssignees] = useState<Array<{ id: string; name: string; email: string }>>([]);
  const [activities, setActivities] = useState<ActivityItem[]>([]);
  const [isGeneratingAi, setIsGeneratingAi] = useState(false);
  const [aiNotice, setAiNotice] = useState<string | null>(null);
  const [cartSummary, setCartSummary] = useState<CartSummary | null>(null);
  const [translatedMessages, setTranslatedMessages] = useState<
    Record<string, { translatedText: string; isTranslating: boolean; targetLang: string }>
  >({});
  const [isTranslatingDraft, setIsTranslatingDraft] = useState(false);
  const [translatedDraft, setTranslatedDraft] = useState<string | null>(null);

  const handleTranslateMessage = async (messageId: string, text: string) => {
    if (!text.trim()) return;

    if (translatedMessages[messageId]?.translatedText) {
      setTranslatedMessages((prev) => {
        const next = { ...prev };
        delete next[messageId];
        return next;
      });
      return;
    }

    setTranslatedMessages((prev) => ({
      ...prev,
      [messageId]: { translatedText: "", isTranslating: true, targetLang: "" },
    }));

    try {
      const res = await fetch(`/api/workspaces/${slug}/ai/language/translate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text,
          direction: "CUSTOMER_TO_SELLER",
        }),
      });

      const data = await res.json();
      if (res.ok && data.translation) {
        setTranslatedMessages((prev) => ({
          ...prev,
          [messageId]: {
            translatedText: data.translation.translatedText,
            isTranslating: false,
            targetLang: data.translation.targetLanguage,
          },
        }));
      } else {
        setTranslatedMessages((prev) => {
          const next = { ...prev };
          delete next[messageId];
          return next;
        });
      }
    } catch (err) {
      console.error("Message translation failed:", err);
      setTranslatedMessages((prev) => {
        const next = { ...prev };
        delete next[messageId];
        return next;
      });
    }
  };

  const handleTranslateDraft = async () => {
    if (!replyText.trim()) return;
    setIsTranslatingDraft(true);
    try {
      const targetLang = detail?.conversation.detectedLanguage || "en";
      const res = await fetch(`/api/workspaces/${slug}/ai/language/translate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: replyText.trim(),
          direction: "SELLER_TO_CUSTOMER",
          targetLanguage: targetLang,
        }),
      });

      const data = await res.json();
      if (res.ok && data.translation) {
        setTranslatedDraft(data.translation.translatedText);
      }
    } catch (err) {
      console.error("Draft translation failed:", err);
    } finally {
      setIsTranslatingDraft(false);
    }
  };

  useEffect(() => {
    let ignore = false;
    async function loadAssignees() {
      try {
        const res = await fetch(`/api/workspaces/${slug}/conversations/assignees`);
        if (res.ok && !ignore) {
          const data = await res.json();
          setAssignees(data.assignees || []);
        }
      } catch (err) {
        console.error("Failed to load assignees:", err);
      }
    }
    loadAssignees();
    return () => {
      ignore = true;
    };
  }, [slug]);

  const fetchConversations = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (statusFilter !== "ALL") params.set("status", statusFilter);
      if (assignmentFilter === "UNASSIGNED") params.set("unassignedOnly", "true");
      if (assignmentFilter === "MINE") params.set("assignedToMe", "true");
      if (unreadOnly) params.set("unreadOnly", "true");
      if (searchQuery) params.set("search", searchQuery);

      const res = await fetch(`/api/workspaces/${slug}/conversations?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setConversations(data.conversations || []);
      }
    } catch (err) {
      console.error("Failed to load conversations:", err);
    } finally {
      setLoadingList(false);
    }
  }, [slug, statusFilter, assignmentFilter, unreadOnly, searchQuery]);

  // Initial load and filter change
  useEffect(() => {
    let ignore = false;
    async function load() {
      try {
        const params = new URLSearchParams();
        if (statusFilter !== "ALL") params.set("status", statusFilter);
        if (unreadOnly) params.set("unreadOnly", "true");
        if (searchQuery) params.set("search", searchQuery);

        const res = await fetch(`/api/workspaces/${slug}/conversations?${params.toString()}`);
        if (res.ok && !ignore) {
          const data = await res.json();
          setConversations(data.conversations || []);
        }
      } catch (err) {
        console.error("Failed to load conversations:", err);
      } finally {
        if (!ignore) {
          setLoadingList(false);
        }
      }
    }
    load();
    return () => {
      ignore = true;
    };
  }, [slug, statusFilter, assignmentFilter, unreadOnly, searchQuery]);

  // Polling update every 8 seconds
  useEffect(() => {
    const timer = setInterval(() => {
      fetchConversations();
    }, 8000);
    return () => clearInterval(timer);
  }, [fetchConversations]);

  const loadConversation = async (id: string) => {
    setSelectedId(id);
    try {
      const res = await fetch(`/api/workspaces/${slug}/conversations/${id}`);
      if (res.ok) {
        const data = await res.json();
        setDetail(data);

        // Mark as read
        await fetch(`/api/workspaces/${slug}/conversations/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ markAsRead: true }),
        });

        // Update local list unread count
        setConversations((prev) =>
          prev.map((c) => (c.id === id ? { ...c, unreadCount: 0 } : c))
        );

        // Fetch activity history
        const actRes = await fetch(`/api/workspaces/${slug}/conversations/${id}/assignment`);
        if (actRes.ok) {
          const actData = await actRes.json();
          setActivities(actData.history || []);
        }

        // Fetch cart summary
        try {
          const cartRes = await fetch(`/api/workspaces/${slug}/conversations/${id}/cart`);
          if (cartRes.ok) {
            const cartData = await cartRes.json();
            setCartSummary(cartData);
          } else {
            setCartSummary(null);
          }
        } catch {
          setCartSummary(null);
        }
      }
    } catch (err) {
      console.error("Failed to fetch detail:", err);
    }
  };

  const handleTakeover = async () => {
    if (!selectedId) return;
    try {
      const res = await fetch(`/api/workspaces/${slug}/conversations/${selectedId}/assignment`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "takeover" }),
      });
      if (res.ok) {
        await loadConversation(selectedId);
        await fetchConversations();
      }
    } catch (err) {
      console.error("Failed takeover:", err);
    }
  };

  const handleControlModeChange = async (mode: "AI_ACTIVE" | "HUMAN_ACTIVE" | "PAUSED") => {
    if (!selectedId) return;
    try {
      const res = await fetch(`/api/workspaces/${slug}/conversations/${selectedId}/assignment`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "control_mode", controlMode: mode }),
      });
      if (res.ok) {
        await loadConversation(selectedId);
        await fetchConversations();
      }
    } catch (err) {
      console.error("Failed control mode update:", err);
    }
  };

  const handleAssigneeChange = async (assignToUserId: string) => {
    if (!selectedId) return;
    try {
      const res = await fetch(`/api/workspaces/${slug}/conversations/${selectedId}/assignment`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "assign",
          assignToUserId: assignToUserId === "UNASSIGNED" ? null : assignToUserId,
        }),
      });
      if (res.ok) {
        await loadConversation(selectedId);
        await fetchConversations();
      }
    } catch (err) {
      console.error("Failed assignment update:", err);
    }
  };

  const handleGenerateAiSuggestion = async () => {
    if (!selectedId) return;
    setIsGeneratingAi(true);
    setAiNotice(null);
    try {
      const res = await fetch(
        `/api/workspaces/${slug}/conversations/${selectedId}/ai-suggest`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setAiNotice(`AI generation failed: ${data.error || "Unknown error"}`);
        return;
      }
      if (data.status === "BLOCKED") {
        setAiNotice(`AI blocked: ${data.blockedReason || "Conversation is in Human Active or Paused mode"}`);
      } else if (data.response) {
        const resp = data.response;
        if (resp.responseType === "HUMAN_HANDOFF") {
          setAiNotice(`🤖 AI recommends Human Handoff: ${resp.handoffReason || "Customer needs manual assistance"}`);
        } else if (resp.text) {
          setReplyText(resp.text);
          if (resp.responseType === "CLARIFICATION" && resp.clarificationFields?.length > 0) {
            setAiNotice(`💡 AI drafted clarification for: ${resp.clarificationFields.join(", ")}`);
          }
        }
      }
    } catch (err) {
      setAiNotice(`AI suggestion error: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setIsGeneratingAi(false);
    }
  };

  const handleStatusChange = async (newStatus: string) => {
    if (!selectedId) return;
    try {
      const res = await fetch(`/api/workspaces/${slug}/conversations/${selectedId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      if (res.ok) {
        fetchConversations();
        if (detail) {
          setDetail({
            ...detail,
            conversation: {
              ...detail.conversation,
              status: newStatus as "OPEN" | "PENDING" | "RESOLVED" | "ARCHIVED",
            },
          });
        }
      }
    } catch (err) {
      console.error("Failed to update status:", err);
    }
  };

  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!selectedId || !replyText.trim() || isSending) return;

    setIsSending(true);
    setSendError(null);

    const messageText = replyText.trim();

    try {
      const res = await fetch(`/api/workspaces/${slug}/conversations/${selectedId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: messageText,
          idempotencyKey: `client_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setSendError(data.error || "Failed to send Instagram message");
      } else {
        setReplyText("");
        // Reload conversation thread and conversation list
        if (selectedId) {
          await loadConversation(selectedId);
        }
        await fetchConversations();
      }
    } catch (err: unknown) {
      setSendError((err as Error).message || "Network error while sending message");
    } finally {
      setIsSending(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  return (
    <div className="flex h-[calc(100vh-4rem)] flex-col bg-slate-50 dark:bg-slate-900">
      {/* Top action bar */}
      <div className="flex items-center justify-between border-b border-slate-200 bg-white px-6 py-3 dark:border-slate-800 dark:bg-slate-950">
        <div className="flex items-center gap-3">
          <span className="text-xl">💬</span>
          <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100">
            Instagram Inbox
          </h1>
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            {conversations.length} active threads
          </span>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => {
              fetchConversations();
            }}
            className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-750 dark:bg-slate-900 dark:text-slate-200"
          >
            <span>🔄</span>
            Refresh
          </button>
          <Link
            href={`/dashboard/settings/instagram`}
            className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-750 dark:bg-slate-900 dark:text-slate-200"
          >
            Accounts
          </Link>
          <Link
            href={`/dashboard/settings/ai`}
            className="flex items-center gap-1.5 rounded-lg border border-purple-200 bg-purple-50 px-3 py-1.5 text-xs font-medium text-purple-700 hover:bg-purple-100 dark:border-purple-800 dark:bg-purple-950 dark:text-purple-300"
          >
            <span>🇮🇳</span>
            AI & Languages
          </Link>
        </div>
      </div>

      {/* Main 3-panel layout */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left Panel: Conversation List */}
        <div className="flex w-full flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950 sm:w-80 md:w-96">
          {/* Search & Filters */}
          <div className="border-b border-slate-200 p-3 space-y-2 dark:border-slate-800">
            <div className="relative">
              <span className="absolute left-2.5 top-2 text-xs text-slate-400">🔍</span>
              <input
                type="text"
                placeholder="Search username or participant..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-md border border-slate-200 bg-slate-50 pl-8 pr-3 py-1.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
            <div className="flex items-center justify-between text-xs pt-1">
              <div className="flex gap-1">
                {[
                  { id: "ALL", label: "All" },
                  { id: "MINE", label: "Assigned to Me" },
                  { id: "UNASSIGNED", label: "Unassigned" },
                ].map((af) => (
                  <button
                    key={af.id}
                    onClick={() => setAssignmentFilter(af.id)}
                    className={`rounded px-1.5 py-0.5 text-[10px] font-semibold transition-colors ${
                      assignmentFilter === af.id
                        ? "bg-slate-800 text-white dark:bg-slate-200 dark:text-slate-900"
                        : "text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-850"
                    }`}
                  >
                    {af.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center justify-between text-xs">
              <div className="flex gap-1">
                {["ALL", "OPEN", "PENDING", "RESOLVED"].map((st) => (
                  <button
                    key={st}
                    onClick={() => setStatusFilter(st)}
                    className={`rounded px-2 py-0.5 font-medium transition-colors ${
                      statusFilter === st
                        ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300"
                        : "text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
              <label className="flex items-center gap-1 text-slate-600 dark:text-slate-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={unreadOnly}
                  onChange={(e) => setUnreadOnly(e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                Unread
              </label>
            </div>
          </div>

          {/* List items */}
          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-850">
            {loadingList ? (
              <div className="p-4 text-center text-xs text-slate-500">Loading inbox...</div>
            ) : conversations.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                <div className="mx-auto mb-2 text-2xl">💬</div>
                No conversations found.
              </div>
            ) : (
              conversations.map((c) => {
                const isSelected = c.id === selectedId;
                const displayName =
                  c.participantUsername || c.participantName || `IG User ${c.participantId.slice(0, 8)}`;

                return (
                  <button
                    key={c.id}
                    onClick={() => loadConversation(c.id)}
                    className={`w-full text-left p-3.5 transition-colors flex items-start gap-3 hover:bg-slate-50 dark:hover:bg-slate-900 ${
                      isSelected
                        ? "bg-indigo-50/60 dark:bg-indigo-950/40 border-l-4 border-indigo-600"
                        : ""
                    }`}
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-indigo-700 dark:bg-indigo-900/50 dark:text-indigo-300 font-bold text-xs">
                      {displayName.charAt(0).toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <span className="truncate font-semibold text-xs text-slate-900 dark:text-slate-100">
                          {displayName}
                        </span>
                        <span className="text-[10px] text-slate-400">
                          {new Date(c.lastMessageAt).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      </div>
                      <p className="truncate text-xs text-slate-500 mt-0.5">
                        {c.lastMessage?.content || "Attachment or media"}
                      </p>
                      <div className="flex items-center gap-1.5 mt-1.5">
                        <span className="text-[10px] text-slate-400 truncate">
                          @{c.instagramAccount.username}
                        </span>
                        {c.detectedLanguage && (
                          <span className="rounded bg-sky-50 px-1.5 py-0.2 text-[9px] font-semibold text-sky-700 border border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800">
                            {getLanguageEntry(c.detectedLanguage)?.nativeName || c.detectedLanguage.toUpperCase()}
                          </span>
                        )}
                        {c.unreadCount > 0 && (
                          <span className="ml-auto rounded-full bg-indigo-600 px-1.5 py-0.2 text-[10px] font-bold text-white">
                            {c.unreadCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Middle Panel: Active Conversation Thread */}
        <div className="flex flex-1 flex-col border-r border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900">
          {selectedId && detail ? (
            <>
              {/* Header */}
              <div className="flex items-center justify-between border-b border-slate-200 bg-white px-5 py-3 dark:border-slate-800 dark:bg-slate-950">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                      {detail.conversation.participantUsername ||
                        detail.conversation.participantName ||
                        `User ${detail.conversation.participantId}`}
                    </h2>
                    {/* Control Mode Badge */}
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        detail.conversation.controlMode === "AI_ACTIVE"
                          ? "bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300"
                          : detail.conversation.controlMode === "HUMAN_ACTIVE"
                          ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                          : "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300"
                      }`}
                    >
                      {detail.conversation.controlMode === "AI_ACTIVE"
                        ? "🤖 AI Active"
                        : detail.conversation.controlMode === "HUMAN_ACTIVE"
                        ? "👤 Human Active"
                        : "⏸️ Paused"}
                    </span>
                    {/* Detected Customer Language Badge */}
                    {detail.conversation.detectedLanguage && (
                      <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700 border border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800 flex items-center gap-1">
                        <span>🌐</span>
                        <span>
                          {getLanguageEntry(detail.conversation.detectedLanguage)?.name ||
                            detail.conversation.detectedLanguage.toUpperCase()}{" "}
                          ({getLanguageEntry(detail.conversation.detectedLanguage)?.nativeName || ""})
                        </span>
                        {detail.conversation.languageConfidence !== null &&
                          detail.conversation.languageConfidence !== undefined && (
                            <span className="opacity-75 font-mono">
                              • {Math.round(detail.conversation.languageConfidence * 100)}%
                            </span>
                          )}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Via @{detail.conversation.instagramAccount.username} • Assigned:{" "}
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      {detail.conversation.assignedUser?.name || "Unassigned"}
                    </span>
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {/* Human Takeover / Return to AI */}
                  {detail.conversation.controlMode === "AI_ACTIVE" ? (
                    <button
                      onClick={handleTakeover}
                      className="rounded bg-indigo-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-indigo-700"
                    >
                      Takeover
                    </button>
                  ) : (
                    <button
                      onClick={() => handleControlModeChange("AI_ACTIVE")}
                      className="rounded border border-purple-300 bg-purple-50 px-2.5 py-1 text-xs font-semibold text-purple-700 hover:bg-purple-100 dark:border-purple-800 dark:bg-purple-950 dark:text-purple-300"
                    >
                      Return to AI
                    </button>
                  )}

                  {/* Pause / Resume */}
                  <select
                    value={detail.conversation.controlMode}
                    onChange={(e) =>
                      handleControlModeChange(
                        e.target.value as "AI_ACTIVE" | "HUMAN_ACTIVE" | "PAUSED"
                      )
                    }
                    className="rounded border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
                  >
                    <option value="AI_ACTIVE">AI_ACTIVE</option>
                    <option value="HUMAN_ACTIVE">HUMAN_ACTIVE</option>
                    <option value="PAUSED">PAUSED</option>
                  </select>

                  {/* Status Dropdown */}
                  <select
                    value={detail.conversation.status}
                    onChange={(e) => handleStatusChange(e.target.value)}
                    className="rounded border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
                  >
                    <option value="OPEN">OPEN</option>
                    <option value="PENDING">PENDING</option>
                    <option value="RESOLVED">RESOLVED</option>
                    <option value="ARCHIVED">ARCHIVED</option>
                  </select>
                </div>
              </div>

              {/* Language / Low Confidence Warning Banner */}
              {detail.conversation.controlMode === "HUMAN_ACTIVE" &&
                detail.conversation.languageConfidence !== null &&
                detail.conversation.languageConfidence !== undefined &&
                detail.conversation.languageConfidence < 0.75 && (
                  <div className="bg-amber-50 px-5 py-2 border-b border-amber-200 text-xs text-amber-800 dark:bg-amber-950/40 dark:border-amber-900 dark:text-amber-300 flex items-center justify-between">
                    <span>
                      ⚠️ <strong>Human Takeover Active:</strong> AI handed over this conversation for manual assistance due to language dialect or confidence requirements.
                    </span>
                  </div>
                )}

              {/* Message History */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {detail.messages.map((m) => {
                  const isOutbound = m.direction === "OUTBOUND";
                  return (
                    <div
                      key={m.id}
                      className={`flex ${isOutbound ? "justify-end" : "justify-start"}`}
                    >
                      <div
                        className={`max-w-[70%] rounded-2xl px-4 py-2.5 text-xs shadow-sm ${
                          isOutbound
                            ? "bg-indigo-600 text-white rounded-br-none"
                            : "bg-white text-slate-800 border border-slate-200 rounded-bl-none dark:bg-slate-800 dark:border-slate-700 dark:text-slate-200"
                        }`}
                      >
                        <p className="whitespace-pre-wrap">{m.content}</p>

                        {/* Translation view for inbound customer messages */}
                        {!isOutbound && m.content && (
                          <div className="mt-1.5 pt-1.5 border-t border-slate-100 dark:border-slate-700/60 flex flex-col gap-1">
                            {translatedMessages[m.id]?.translatedText ? (
                              <div className="text-[11px] text-indigo-900 bg-indigo-50/70 dark:bg-indigo-950/40 dark:text-indigo-200 p-1.5 rounded">
                                <div className="flex items-center justify-between text-[10px] text-indigo-600 dark:text-indigo-400 font-semibold mb-0.5">
                                  <span>🌐 Translated ({translatedMessages[m.id].targetLang})</span>
                                  <button
                                    onClick={() => handleTranslateMessage(m.id, m.content!)}
                                    className="hover:underline text-[9px]"
                                  >
                                    Hide
                                  </button>
                                </div>
                                <p className="whitespace-pre-wrap">{translatedMessages[m.id].translatedText}</p>
                              </div>
                            ) : (
                              <button
                                onClick={() => handleTranslateMessage(m.id, m.content!)}
                                disabled={translatedMessages[m.id]?.isTranslating}
                                className="self-start text-[10px] font-medium text-indigo-600 hover:text-indigo-800 dark:text-indigo-400 dark:hover:text-indigo-300 flex items-center gap-1 disabled:opacity-50"
                              >
                                <span>🌐</span>
                                <span>
                                  {translatedMessages[m.id]?.isTranslating ? "Translating..." : "Translate"}
                                </span>
                              </button>
                            )}
                          </div>
                        )}

                        <span
                          className={`mt-1 block text-[10px] ${
                            isOutbound ? "text-indigo-200 text-right" : "text-slate-400"
                          }`}
                        >
                          {new Date(m.createdAt).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Outbound Message Composer */}
              <div className="border-t border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-950">
                {/* AI Notification Banner */}
                {aiNotice && (
                  <div className="mb-2 flex items-center justify-between rounded bg-purple-50 p-2 text-xs text-purple-700 dark:bg-purple-950/40 dark:text-purple-300">
                    <span>{aiNotice}</span>
                    <button
                      onClick={() => setAiNotice(null)}
                      className="ml-2 text-purple-500 hover:text-purple-700 text-xs font-bold"
                    >
                      ✕
                    </button>
                  </div>
                )}

                {sendError && (
                  <div className="mb-2 rounded bg-rose-50 p-2 text-xs text-rose-600 dark:bg-rose-950/40 dark:text-rose-400">
                    ⚠️ {sendError}
                  </div>
                )}

                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[11px] text-slate-400">
                    Draft reply or use AI suggestion for review
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleTranslateDraft}
                      disabled={isTranslatingDraft || isSending || !replyText.trim()}
                      className="flex items-center gap-1 rounded-md border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-700 hover:bg-sky-100 disabled:opacity-50 dark:border-sky-800 dark:bg-sky-950 dark:text-sky-300"
                    >
                      <span>{isTranslatingDraft ? "⏳ Translating..." : "🌐 Translate to Customer Lang"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleGenerateAiSuggestion}
                      disabled={isGeneratingAi || isSending}
                      className="flex items-center gap-1.5 rounded-md border border-purple-200 bg-purple-50 px-2.5 py-1 text-xs font-semibold text-purple-700 hover:bg-purple-100 disabled:opacity-50 dark:border-purple-800 dark:bg-purple-950 dark:text-purple-300"
                    >
                      <span>{isGeneratingAi ? "⏳ Thinking..." : "✨ AI Suggest"}</span>
                    </button>
                  </div>
                </div>

                {/* Translated Draft Preview Banner */}
                {translatedDraft && (
                  <div className="mb-2 rounded-lg border border-sky-200 bg-sky-50/80 p-2.5 dark:border-sky-900 dark:bg-sky-950/40 text-xs">
                    <div className="flex items-center justify-between font-semibold text-sky-900 dark:text-sky-300 mb-1">
                      <span>🌐 Translated Draft Preview ({detail.conversation.detectedLanguage || "en"}):</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setReplyText(translatedDraft);
                            setTranslatedDraft(null);
                          }}
                          className="text-[11px] font-bold text-sky-700 hover:underline dark:text-sky-300"
                        >
                          Use this draft
                        </button>
                        <button
                          type="button"
                          onClick={() => setTranslatedDraft(null)}
                          className="text-slate-400 hover:text-slate-600 text-[10px]"
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                    <p className="whitespace-pre-wrap text-slate-800 dark:text-slate-200 text-xs">{translatedDraft}</p>
                    <span className="block mt-1 text-[10px] text-slate-500">
                      Product names, SKUs, and prices are preserved intact.
                    </span>
                  </div>
                )}

                <form onSubmit={handleSendMessage} className="flex items-end gap-2">
                  <textarea
                    rows={2}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder="Type an Instagram reply (Press Enter to send, Shift+Enter for new line)..."
                    disabled={isSending}
                    className="flex-1 resize-none rounded-lg border border-slate-200 p-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 disabled:opacity-50"
                  />
                  <button
                    type="submit"
                    disabled={isSending || !replyText.trim()}
                    className="flex h-9 items-center justify-center rounded-lg bg-indigo-600 px-4 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                  >
                    {isSending ? "Sending..." : "Send"}
                  </button>
                </form>
              </div>
            </>
          ) : (
            <div className="flex flex-1 items-center justify-center text-xs text-slate-400">
              Select a conversation to view messages
            </div>
          )}
        </div>

        {/* Right Panel: Customer Context & Recent Orders */}
        {selectedId && detail && (
          <div className="hidden w-72 border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950 lg:block">
            <div className="space-y-4">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Customer Context
                </h3>
                <div className="mt-3 flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200 font-bold">
                    👤
                  </div>
                  <div>
                    <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {detail.conversation.customer?.name || "Unlinked Participant"}
                    </h4>
                    <p className="text-xs text-slate-500">
                      {detail.conversation.customer?.phone || "No phone recorded"}
                    </p>
                  </div>
                </div>
              </div>

              {/* Assignment Controls */}
              <div className="border-t border-slate-200 pt-3 dark:border-slate-800">
                <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                  Assigned Agent
                </h4>
                <select
                  value={detail.conversation.assignedUserId || "UNASSIGNED"}
                  onChange={(e) => handleAssigneeChange(e.target.value)}
                  className="w-full rounded border border-slate-200 bg-white p-1.5 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
                >
                  <option value="UNASSIGNED">Unassigned</option>
                  {assignees.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.email})
                    </option>
                  ))}
                </select>
              </div>

              {/* Active Conversation Cart & Draft */}
              <div className="border-t border-slate-200 pt-3 dark:border-slate-800">
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Active Cart & Draft
                  </h4>
                  <span className="text-xs">🛒</span>
                </div>
                {cartSummary && cartSummary.items && cartSummary.items.length > 0 ? (
                  <div className="rounded border border-indigo-100 bg-indigo-50/50 p-2.5 dark:border-indigo-900/40 dark:bg-indigo-950/20">
                    <div className="space-y-1.5 max-h-36 overflow-y-auto">
                      {cartSummary.items.map((it) => (
                        <div key={it.id} className="flex justify-between text-xs">
                          <span className="font-medium text-slate-800 dark:text-slate-200">
                            {it.quantity}x {it.productName}
                            {it.variantName ? ` (${it.variantName})` : ""}
                          </span>
                          <span className="font-semibold text-slate-700 dark:text-slate-300">
                            ₹{it.lineTotal}
                          </span>
                        </div>
                      ))}
                    </div>
                    <div className="mt-2.5 border-t border-indigo-200/60 pt-2 flex justify-between text-xs font-bold text-slate-900 dark:text-slate-100">
                      <span>Grand Total:</span>
                      <span className="text-indigo-600 dark:text-indigo-400">₹{cartSummary.totalAmount}</span>
                    </div>

                    {cartSummary.missingFields.length > 0 ? (
                      <div className="mt-2 rounded bg-amber-50 p-1.5 text-[10px] text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
                        Missing: {cartSummary.missingFields.join(", ")}
                      </div>
                    ) : cartSummary.status === "ACTIVE" ? (
                      <div className="mt-2 rounded bg-emerald-50 p-1.5 text-[10px] text-emerald-700 font-semibold dark:bg-emerald-950/40 dark:text-emerald-300">
                        ✓ Details complete. Ready to confirm!
                      </div>
                    ) : null}

                    {cartSummary.status === "ORDERED" && cartSummary.createdOrderId && (
                      <Link
                        href={`/dashboard/orders/${cartSummary.createdOrderId}`}
                        className="mt-2 block rounded bg-emerald-600 px-2 py-1 text-center text-[11px] font-semibold text-white hover:bg-emerald-700"
                      >
                        ✓ Order Placed – View Order →
                      </Link>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400">Cart is empty.</p>
                )}
              </div>

              {/* Order History */}
              <div className="border-t border-slate-200 pt-3 dark:border-slate-800">
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Recent Orders
                  </h4>
                  <span className="text-xs">🛍️</span>
                </div>
                {detail.conversation.customer?.orders &&
                detail.conversation.customer.orders.length > 0 ? (
                  <div className="space-y-2">
                    {detail.conversation.customer.orders.map((ord) => (
                      <Link
                        key={ord.id}
                        href={`/dashboard/orders/${ord.id}`}
                        className="block rounded border border-slate-200 p-2 text-xs hover:border-indigo-400 dark:border-slate-800"
                      >
                        <div className="flex justify-between font-medium">
                          <span>{ord.orderNumber}</span>
                          <span>₹{ord.totalAmount}</span>
                        </div>
                        <div className="mt-1 flex justify-between text-[10px] text-slate-400">
                          <span>{ord.orderStatus}</span>
                          <span>{ord.paymentStatus}</span>
                        </div>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400">No order history available.</p>
                )}
              </div>
              {/* Activity & Audit History */}
              <div className="border-t border-slate-200 pt-3 dark:border-slate-800">
                <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                  Activity History
                </h4>
                {activities.length > 0 ? (
                  <div className="space-y-1.5 max-h-48 overflow-y-auto">
                    {activities.map((act) => (
                      <div key={act.id} className="text-[10px] text-slate-500 border-l-2 border-slate-300 pl-2">
                        <span className="font-semibold text-slate-700 dark:text-slate-300">
                          {act.activityType}
                        </span>{" "}
                        by {act.actorUser?.name || "System"}
                        <p className="text-[9px] text-slate-400">
                          {new Date(act.createdAt).toLocaleString()}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400">No activity logged.</p>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
