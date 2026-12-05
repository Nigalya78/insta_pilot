"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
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

interface PendingAiDraft {
  type?: string;
  text: string;
  intent?: string;
  confidence?: number;
  handoffReason?: string | null;
  jobId?: string;
}

interface ConversationDetail {
  conversation: ConversationItem & {
    pendingAiDraft?: PendingAiDraft | null;
    lastAutoReplyError?: string | null;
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

  // Debounce search so we don't hit the API on every keystroke
  const [debouncedSearch, setDebouncedSearch] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchQuery.trim()), 300);
    return () => clearTimeout(t);
  }, [searchQuery]);

  const listInFlight = useRef(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
  const [isOffline, setIsOffline] = useState(false);

  const fetchConversations = useCallback(async () => {
    if (listInFlight.current) return;
    listInFlight.current = true;
    try {
      const params = new URLSearchParams();
      if (statusFilter !== "ALL") params.set("status", statusFilter);
      if (assignmentFilter === "UNASSIGNED") params.set("unassignedOnly", "true");
      if (assignmentFilter === "MINE") params.set("assignedToMe", "true");
      if (unreadOnly) params.set("unreadOnly", "true");
      if (debouncedSearch) params.set("search", debouncedSearch);

      const res = await fetch(`/api/workspaces/${slug}/conversations?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setConversations(data.conversations || []);
        setLastSyncedAt(new Date());
        setIsOffline(false);
      } else {
        setIsOffline(true);
      }
    } catch (err) {
      console.error("Failed to load conversations:", err);
      setIsOffline(true);
    } finally {
      listInFlight.current = false;
      setLoadingList(false);
    }
  }, [slug, statusFilter, assignmentFilter, unreadOnly, debouncedSearch]);

  // Refresh the open thread without resetting UI (silent background sync)
  const selectedIdRef = useRef<string | null>(null);
  useEffect(() => {
    selectedIdRef.current = selectedId;
  }, [selectedId]);
  const threadInFlight = useRef(false);

  const refreshThread = useCallback(async () => {
    const id = selectedIdRef.current;
    if (!id || threadInFlight.current) return;
    threadInFlight.current = true;
    try {
      const res = await fetch(`/api/workspaces/${slug}/conversations/${id}`);
      if (!res.ok || selectedIdRef.current !== id) return;
      const data = await res.json();
      setDetail((prev) => {
        if (!prev || prev.conversation.id !== id) return prev;
        const prevLast = prev.messages[prev.messages.length - 1]?.id;
        const nextLast = data.messages?.[data.messages.length - 1]?.id;
        const sameMessages =
          prev.messages.length === data.messages?.length && prevLast === nextLast;
        // Keep the same reference when nothing changed to avoid re-render/scroll churn
        if (sameMessages && prev.conversation.status === data.conversation.status &&
            prev.conversation.controlMode === data.conversation.controlMode &&
            prev.conversation.assignedUserId === data.conversation.assignedUserId &&
            JSON.stringify(prev.conversation.pendingAiDraft ?? null) ===
              JSON.stringify(data.conversation.pendingAiDraft ?? null) &&
            (prev.conversation.lastAutoReplyError ?? null) === (data.conversation.lastAutoReplyError ?? null)) {
          return prev;
        }
        return data;
      });
      // Customer message arrived while the thread is open -> keep it marked as read
      if (data.conversation?.unreadCount > 0) {
        fetch(`/api/workspaces/${slug}/conversations/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ markAsRead: true }),
        }).catch(() => {});
      }
    } catch {
      /* transient network error; next tick retries */
    } finally {
      threadInFlight.current = false;
    }
  }, [slug]);

  // Initial load and whenever a filter changes
  useEffect(() => {
    const t = setTimeout(fetchConversations, 0);
    return () => clearTimeout(t);
  }, [fetchConversations]);

  // Smart polling: list every 8s, open thread every 4s; paused while the tab is hidden,
  // and an immediate sync when the tab becomes visible / the network returns.
  useEffect(() => {
    const tick = () => {
      if (document.visibilityState !== "visible") return;
      fetchConversations();
      refreshThread();
    };
    const listTimer = setInterval(() => {
      if (document.visibilityState === "visible") fetchConversations();
    }, 8000);
    const threadTimer = setInterval(() => {
      if (document.visibilityState === "visible") refreshThread();
    }, 4000);
    const onOnline = () => {
      setIsOffline(false);
      tick();
    };
    const onOffline = () => setIsOffline(true);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("focus", tick);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      clearInterval(listTimer);
      clearInterval(threadTimer);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("focus", tick);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [fetchConversations, refreshThread]);

  // Auto-scroll to newest message when switching threads or when new messages arrive
  const messagesContainerRef = useRef<HTMLDivElement | null>(null);
  const lastMessageIdRef = useRef<string | null>(null);
  const lastThreadIdRef = useRef<string | null>(null);
  useEffect(() => {
    const el = messagesContainerRef.current;
    if (!el || !detail) return;
    const lastId = detail.messages[detail.messages.length - 1]?.id ?? null;
    const threadChanged = lastThreadIdRef.current !== detail.conversation.id;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 160;
    if (threadChanged || (lastId !== lastMessageIdRef.current && nearBottom)) {
      el.scrollTop = el.scrollHeight;
    }
    lastThreadIdRef.current = detail.conversation.id;
    lastMessageIdRef.current = lastId;
  }, [detail]);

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
          setAiNotice(`AI recommends Human Handoff: ${resp.handoffReason || "Customer needs manual assistance"}`);
        } else if (resp.text) {
          setReplyText(resp.text);
          if (resp.responseType === "CLARIFICATION" && resp.clarificationFields?.length > 0) {
            setAiNotice(`AI drafted clarification for: ${resp.clarificationFields.join(", ")}`);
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
    <div className="flex h-[calc(100vh-4rem)] flex-col bg-[var(--ip-bg-secondary)] dark:bg-[var(--ip-bg-secondary)]">
      {/* Top action bar */}
      <div className="flex items-center justify-between border-b border-[var(--ip-border)] bg-[var(--ip-surface)] px-3 sm:px-6 py-3 dark:border-[var(--ip-border)] dark:bg-[var(--ip-surface)]">
        <div className="flex items-center gap-3">
          <svg className="w-5 h-5 text-[#833AB4]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" /></svg>
          <h1 className="text-lg font-bold text-[var(--ip-text)] dark:text-[var(--ip-text)]">
            Instagram Inbox
          </h1>
          <span className="rounded-full bg-[var(--ip-bg-secondary)] px-2 py-0.5 text-xs font-medium text-[var(--ip-text-secondary)] dark:bg-[var(--ip-bg-secondary)] dark:text-[var(--ip-text-secondary)]">
            {conversations.length} active threads
          </span>
          <span
            className={`hidden sm:inline-flex items-center gap-1.5 text-[11px] ${isOffline ? "text-rose-600" : "text-[var(--ip-text-muted)]"}`}
            title={lastSyncedAt ? `Last synced ${lastSyncedAt.toLocaleTimeString()}` : undefined}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${isOffline ? "bg-rose-500" : "bg-emerald-500 animate-pulse"}`} />
            {isOffline ? "Offline – retrying…" : "Live"}
          </span>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => {
              fetchConversations();
            }}
            className="flex items-center gap-1.5 rounded-lg border border-[var(--ip-border)] bg-[var(--ip-surface)] px-3 py-1.5 text-xs font-medium text-[var(--ip-text-secondary)] hover:bg-[var(--ip-bg-secondary)] dark:border-slate-750 dark:bg-[var(--ip-bg-secondary)] dark:text-[var(--ip-text)]"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" /></svg>
            Refresh
          </button>
          <Link
            href={`/dashboard/settings/instagram`}
            className="flex items-center gap-1.5 rounded-lg border border-[var(--ip-border)] bg-[var(--ip-surface)] px-3 py-1.5 text-xs font-medium text-[var(--ip-text-secondary)] hover:bg-[var(--ip-bg-secondary)] dark:border-slate-750 dark:bg-[var(--ip-bg-secondary)] dark:text-[var(--ip-text)]"
          >
            Accounts
          </Link>
          <Link
            href={`/dashboard/settings/ai`}
            className="flex items-center gap-1.5 rounded-lg border border-purple-200 bg-purple-50 px-3 py-1.5 text-xs font-medium text-purple-700 hover:bg-purple-100 dark:border-purple-800 dark:bg-purple-950 dark:text-purple-300"
          >
            <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 5h12M9 3v2m1.048 9.5A18.022 18.022 0 016.412 9m6.088 9h7M11 21l5-10 5 10M12.751 5C11.783 10.77 8.07 15.61 3 18.129" />
            </svg>
            AI & Languages
          </Link>
        </div>
      </div>

      {/* Main 3-panel layout */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left Panel: Conversation List */}
        <div className={`${selectedId ? "hidden md:flex" : "flex"} w-full flex-col border-r border-[var(--ip-border)] bg-[var(--ip-surface)] dark:border-[var(--ip-border)] dark:bg-[var(--ip-surface)] md:w-80 lg:w-96 md:shrink-0`}>
          {/* Search & Filters */}
          <div className="border-b border-[var(--ip-border)] p-3 space-y-2 dark:border-[var(--ip-border)]">
            <div className="relative">
              <svg className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-[var(--ip-text-muted)]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
              <input
                type="text"
                placeholder="Search username or participant..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-md border border-[var(--ip-border)] bg-[var(--ip-bg-secondary)] pl-8 pr-3 py-1.5 text-xs text-[var(--ip-text)] focus:border-[#833AB4] focus:outline-none dark:border-[var(--ip-border)] dark:bg-[var(--ip-bg-secondary)] dark:text-[var(--ip-text)]"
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
                        ? "bg-slate-800 text-white dark:bg-[var(--ip-border)] dark:text-[var(--ip-text)]"
                        : "text-[var(--ip-text-secondary)] hover:bg-[var(--ip-bg-secondary)] dark:hover:bg-slate-850"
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
                        ? "bg-[var(--ip-lavender)] text-[#833AB4] dark:bg-indigo-950 dark:text-indigo-300"
                        : "text-[var(--ip-text-secondary)] hover:bg-[var(--ip-bg-secondary)] dark:text-[var(--ip-text-muted)] dark:hover:bg-[var(--ip-bg-secondary)]"
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
              <label className="flex items-center gap-1 text-[var(--ip-text-secondary)] dark:text-[var(--ip-text-muted)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={unreadOnly}
                  onChange={(e) => setUnreadOnly(e.target.checked)}
                  className="rounded border-[var(--ip-border)] text-[#833AB4] focus:ring-[#833AB4]/20"
                />
                Unread
              </label>
            </div>
          </div>

          {/* List items */}
          <div className="flex-1 overflow-y-auto divide-y divide-[var(--ip-divider)] dark:divide-[var(--ip-divider)]">
            {loadingList ? (
              <div className="p-4 text-center text-xs text-[var(--ip-text-secondary)]">Loading inbox...</div>
            ) : conversations.length === 0 ? (
              <div className="p-8 text-center text-xs text-[var(--ip-text-secondary)]">
                <div className="mx-auto mb-2 w-9 h-9 rounded-full bg-[var(--ip-lavender)] text-[#833AB4] flex items-center justify-center"><svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" /></svg></div>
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
                    className={`w-full text-left p-3.5 transition-colors flex items-start gap-3 hover:bg-[var(--ip-bg-secondary)] ${
                      isSelected
                        ? "bg-[var(--ip-lavender)] border-l-4 border-[#833AB4]"
                        : ""
                    }`}
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--ip-lavender)] text-[#833AB4] dark:text-[#D8B4FE] font-bold text-xs">
                      {displayName.charAt(0).toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <span className="truncate font-semibold text-xs text-[var(--ip-text)] dark:text-[var(--ip-text)]">
                          {displayName}
                        </span>
                        <span className="text-[10px] text-[var(--ip-text-muted)]">
                          {new Date(c.lastMessageAt).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      </div>
                      <p className="truncate text-xs text-[var(--ip-text-secondary)] mt-0.5">
                        {c.lastMessage?.content || "Attachment or media"}
                      </p>
                      <div className="flex items-center gap-1.5 mt-1.5">
                        <span className="text-[10px] text-[var(--ip-text-muted)] truncate">
                          @{c.instagramAccount.username}
                        </span>
                        {c.detectedLanguage && (
                          <span className="rounded bg-sky-50 px-1.5 py-0.2 text-[9px] font-semibold text-sky-700 border border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800">
                            {getLanguageEntry(c.detectedLanguage)?.nativeName || c.detectedLanguage.toUpperCase()}
                          </span>
                        )}
                        {c.unreadCount > 0 && (
                          <span className="ml-auto rounded-full bg-[#E1306C] px-1.5 py-0.2 text-[10px] font-bold text-white">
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
        <div className={`${selectedId ? "flex" : "hidden md:flex"} min-w-0 flex-1 flex-col border-r border-[var(--ip-border)] bg-[var(--ip-bg-secondary)] dark:border-[var(--ip-border)] dark:bg-[var(--ip-bg-secondary)]`}>
          {selectedId && detail ? (
            <>
              {/* Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--ip-border)] bg-[var(--ip-surface)] px-3 py-3 sm:px-5 dark:border-[var(--ip-border)] dark:bg-[var(--ip-surface)]">
                <button
                  onClick={() => {
                    setSelectedId(null);
                    setDetail(null);
                  }}
                  aria-label="Back to conversations"
                  className="md:hidden rounded border border-[var(--ip-border)] px-2 py-1 text-xs font-medium text-[var(--ip-text-secondary)]"
                >
                  ← Back
                </button>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="font-semibold text-sm text-[var(--ip-text)] dark:text-[var(--ip-text)]">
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
                        ? "AI Active"
                        : detail.conversation.controlMode === "HUMAN_ACTIVE"
                        ? "Human Active"
                        : (
                          <span className="inline-flex items-center gap-1">
                            <svg className="h-2.5 w-2.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                              <path strokeLinecap="round" strokeLinejoin="round" d="M10 9v6m4-6v6" />
                            </svg>
                            Paused
                          </span>
                        )}
                    </span>
                    {/* Detected Customer Language Badge */}
                    {detail.conversation.detectedLanguage && (
                      <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700 border border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800 flex items-center gap-1">
                        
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
                  <p className="text-[11px] text-[var(--ip-text-secondary)]">
                    Via @{detail.conversation.instagramAccount.username} • Assigned:{" "}
                    <span className="font-medium text-[var(--ip-text-secondary)] dark:text-[var(--ip-text-secondary)]">
                      {detail.conversation.assignedUser?.name || "Unassigned"}
                    </span>
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {/* Human Takeover / Return to AI */}
                  {detail.conversation.controlMode === "AI_ACTIVE" ? (
                    <button
                      onClick={handleTakeover}
                      className="rounded bg-[#833AB4] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#712F9D]"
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
                    className="rounded border border-[var(--ip-border)] bg-[var(--ip-surface)] px-2 py-1 text-xs text-[var(--ip-text-secondary)] dark:border-[var(--ip-border)] dark:bg-[var(--ip-bg-secondary)] dark:text-[var(--ip-text-secondary)]"
                  >
                    <option value="AI_ACTIVE">AI_ACTIVE</option>
                    <option value="HUMAN_ACTIVE">HUMAN_ACTIVE</option>
                    <option value="PAUSED">PAUSED</option>
                  </select>

                  {/* Status Dropdown */}
                  <select
                    value={detail.conversation.status}
                    onChange={(e) => handleStatusChange(e.target.value)}
                    className="rounded border border-[var(--ip-border)] bg-[var(--ip-surface)] px-2 py-1 text-xs text-[var(--ip-text-secondary)] dark:border-[var(--ip-border)] dark:bg-[var(--ip-bg-secondary)] dark:text-[var(--ip-text-secondary)]"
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
                      <strong>Human Takeover Active:</strong> AI handed over this conversation for manual assistance due to language dialect or confidence requirements.
                    </span>
                  </div>
                )}

              {/* Last Auto-Reply Error Banner */}
              {detail.conversation.lastAutoReplyError && (
                <div className="bg-rose-50 px-5 py-2 border-b border-rose-200 text-xs text-rose-800 dark:bg-rose-950/40 dark:border-rose-900 dark:text-rose-300">
                  <strong>Auto-Reply Notice:</strong> {detail.conversation.lastAutoReplyError}
                </div>
              )}

              {/* Pending AI Approval Draft Banner */}
              {detail.conversation.pendingAiDraft?.text && (
                <div className="bg-[var(--ip-lavender)] px-5 py-3 border-b border-[#833AB4]/25 text-xs text-indigo-900 dark:bg-indigo-950/40 dark:border-indigo-900 dark:text-indigo-200 flex items-center justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold mb-0.5">
                      AI Draft Awaiting Approval ({detail.conversation.pendingAiDraft.type || "REPLY"})
                    </div>
                    <p className="text-indigo-800 dark:text-indigo-300 line-clamp-2">
                      {detail.conversation.pendingAiDraft.text}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={async () => {
                        const draft = detail.conversation.pendingAiDraft;
                        if (!draft?.text) return;
                        const res = await fetch(
                          `/api/workspaces/${slug}/conversations/${detail.conversation.id}/ai-draft`,
                          {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ text: draft.text, aiJobId: draft.jobId }),
                          }
                        );
                        if (res.ok) {
                          loadConversation(detail.conversation.id);
                        }
                      }}
                      className="rounded-lg bg-[#833AB4] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#712F9D]"
                    >
                      Approve &amp; Send
                    </button>
                    <button
                      onClick={async () => {
                        const res = await fetch(
                          `/api/workspaces/${slug}/conversations/${detail.conversation.id}/ai-draft`,
                          { method: "DELETE" }
                        );
                        if (res.ok) {
                          loadConversation(detail.conversation.id);
                        }
                      }}
                      className="rounded-lg border border-indigo-300 px-2.5 py-1.5 text-[11px] font-medium text-[#833AB4] hover:bg-indigo-100 dark:border-indigo-700 dark:text-indigo-300"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              )}

              {/* Message History */}
              <div ref={messagesContainerRef} className="flex-1 overflow-y-auto p-4 space-y-3">
                {detail.messages.map((m) => {
                  const isOutbound = m.direction === "OUTBOUND";
                  return (
                    <div
                      key={m.id}
                      className={`flex ${isOutbound ? "justify-end" : "justify-start"}`}
                    >
                      <div
                        className={`max-w-[85%] sm:max-w-[70%] rounded-2xl px-4 py-2.5 text-xs shadow-sm ${
                          isOutbound
                            ? "bg-[#833AB4] text-white rounded-br-none"
                            : "bg-[var(--ip-surface)] text-[var(--ip-text)] border border-[var(--ip-border)] rounded-bl-none dark:bg-[var(--ip-bg-secondary)] dark:border-[var(--ip-border)] dark:text-[var(--ip-text)]"
                        }`}
                      >
                        <p className="whitespace-pre-wrap">{m.content}</p>

                        {/* Translation view for inbound customer messages */}
                        {!isOutbound && m.content && (
                          <div className="mt-1.5 pt-1.5 border-t border-[var(--ip-divider)] dark:border-[var(--ip-border)]/60 flex flex-col gap-1">
                            {translatedMessages[m.id]?.translatedText ? (
                              <div className="text-[11px] text-indigo-900 bg-[var(--ip-lavender)]/70 dark:bg-indigo-950/40 dark:text-indigo-200 p-1.5 rounded">
                                <div className="flex items-center justify-between text-[10px] text-[#833AB4] dark:text-indigo-400 font-semibold mb-0.5">
                                  <span>Translated ({translatedMessages[m.id].targetLang})</span>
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
                                className="self-start text-[10px] font-medium text-[#833AB4] hover:text-indigo-800 dark:text-indigo-400 dark:hover:text-indigo-300 flex items-center gap-1 disabled:opacity-50"
                              >
                                
                                <span>
                                  {translatedMessages[m.id]?.isTranslating ? "Translating..." : "Translate"}
                                </span>
                              </button>
                            )}
                          </div>
                        )}

                        <span
                          className={`mt-1 block text-[10px] ${
                            isOutbound ? "text-indigo-200 text-right" : "text-[var(--ip-text-muted)]"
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
              <div className="border-t border-[var(--ip-border)] bg-[var(--ip-surface)] p-3 dark:border-[var(--ip-border)] dark:bg-[var(--ip-surface)]">
                {/* AI Notification Banner */}
                {aiNotice && (
                  <div className="mb-2 flex items-center justify-between rounded bg-purple-50 p-2 text-xs text-purple-700 dark:bg-purple-950/40 dark:text-purple-300">
                    <span>{aiNotice}</span>
                    <button
                      onClick={() => setAiNotice(null)}
                      className="ml-2 text-purple-500 hover:text-purple-700 text-xs font-bold"
                    >
                      ×
                    </button>
                  </div>
                )}

                {sendError && (
                  <div className="mb-2 rounded bg-rose-50 p-2 text-xs text-rose-600 dark:bg-rose-950/40 dark:text-rose-400">
                    {sendError}
                  </div>
                )}

                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[11px] text-[var(--ip-text-muted)]">
                    Draft reply or use AI suggestion for review
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleTranslateDraft}
                      disabled={isTranslatingDraft || isSending || !replyText.trim()}
                      className="flex items-center gap-1 rounded-md border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-700 hover:bg-sky-100 disabled:opacity-50 dark:border-sky-800 dark:bg-sky-950 dark:text-sky-300"
                    >
                      <span>{isTranslatingDraft ? "Translating..." : "Translate to Customer Lang"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleGenerateAiSuggestion}
                      disabled={isGeneratingAi || isSending}
                      className="flex items-center gap-1.5 rounded-md border border-purple-200 bg-purple-50 px-2.5 py-1 text-xs font-semibold text-purple-700 hover:bg-purple-100 disabled:opacity-50 dark:border-purple-800 dark:bg-purple-950 dark:text-purple-300"
                    >
                      <span>{isGeneratingAi ? "Thinking..." : "AI Suggest"}</span>
                    </button>
                  </div>
                </div>

                {/* Translated Draft Preview Banner */}
                {translatedDraft && (
                  <div className="mb-2 rounded-lg border border-sky-200 bg-sky-50/80 p-2.5 dark:border-sky-900 dark:bg-sky-950/40 text-xs">
                    <div className="flex items-center justify-between font-semibold text-sky-900 dark:text-sky-300 mb-1">
                      <span>Translated Draft Preview ({detail.conversation.detectedLanguage || "en"}):</span>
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
                          className="text-[var(--ip-text-muted)] hover:text-[var(--ip-text-secondary)] text-[10px]"
                        >
                          ×
                        </button>
                      </div>
                    </div>
                    <p className="whitespace-pre-wrap text-[var(--ip-text)] dark:text-[var(--ip-text)] text-xs">{translatedDraft}</p>
                    <span className="block mt-1 text-[10px] text-[var(--ip-text-secondary)]">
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
                    className="flex-1 resize-none rounded-lg border border-[var(--ip-border)] p-2 text-xs text-[var(--ip-text)] focus:border-[#833AB4] focus:outline-none dark:border-[var(--ip-border)] dark:bg-[var(--ip-bg-secondary)] dark:text-[var(--ip-text)] disabled:opacity-50"
                  />
                  <button
                    type="submit"
                    disabled={isSending || !replyText.trim()}
                    className="flex h-9 items-center justify-center rounded-lg bg-[#833AB4] px-4 text-xs font-semibold text-white hover:bg-[#712F9D] disabled:opacity-50"
                  >
                    {isSending ? "Sending..." : "Send"}
                  </button>
                </form>
              </div>
            </>
          ) : (
            <div className="flex flex-1 items-center justify-center text-xs text-[var(--ip-text-muted)]">
              Select a conversation to view messages
            </div>
          )}
        </div>

        {/* Right Panel: Customer Context & Recent Orders */}
        {selectedId && detail && (
          <div className="hidden w-72 border-[var(--ip-border)] bg-[var(--ip-surface)] p-4 dark:border-[var(--ip-border)] dark:bg-[var(--ip-surface)] lg:block">
            <div className="space-y-4">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--ip-text-muted)]">
                  Customer Context
                </h3>
                <div className="mt-3 flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--ip-bg-secondary)] text-[var(--ip-text-secondary)] dark:bg-[var(--ip-bg-secondary)] dark:text-[var(--ip-text)] font-bold">
                    User
                  </div>
                  <div>
                    <h4 className="text-sm font-semibold text-[var(--ip-text)] dark:text-[var(--ip-text)]">
                      {detail.conversation.customer?.name || "Unlinked Participant"}
                    </h4>
                    <p className="text-xs text-[var(--ip-text-secondary)]">
                      {detail.conversation.customer?.phone || "No phone recorded"}
                    </p>
                  </div>
                </div>
              </div>

              {/* Assignment Controls */}
              <div className="border-t border-[var(--ip-border)] pt-3 dark:border-[var(--ip-border)]">
                <h4 className="text-xs font-semibold text-[var(--ip-text-secondary)] dark:text-[var(--ip-text-secondary)] mb-2">
                  Assigned Agent
                </h4>
                <select
                  value={detail.conversation.assignedUserId || "UNASSIGNED"}
                  onChange={(e) => handleAssigneeChange(e.target.value)}
                  className="w-full rounded border border-[var(--ip-border)] bg-[var(--ip-surface)] p-1.5 text-xs text-[var(--ip-text-secondary)] dark:border-[var(--ip-border)] dark:bg-[var(--ip-bg-secondary)] dark:text-[var(--ip-text-secondary)]"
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
              <div className="border-t border-[var(--ip-border)] pt-3 dark:border-[var(--ip-border)]">
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-xs font-semibold text-[var(--ip-text-secondary)] dark:text-[var(--ip-text-secondary)]">
                    Active Cart & Draft
                  </h4>
                  
                </div>
                {cartSummary && cartSummary.items && cartSummary.items.length > 0 ? (
                  <div className="rounded border border-indigo-100 bg-[var(--ip-lavender)]/50 p-2.5 dark:border-indigo-900/40 dark:bg-indigo-950/20">
                    <div className="space-y-1.5 max-h-36 overflow-y-auto">
                      {cartSummary.items.map((it) => (
                        <div key={it.id} className="flex justify-between text-xs">
                          <span className="font-medium text-[var(--ip-text)] dark:text-[var(--ip-text)]">
                            {it.quantity}x {it.productName}
                            {it.variantName ? ` (${it.variantName})` : ""}
                          </span>
                          <span className="font-semibold text-[var(--ip-text-secondary)] dark:text-[var(--ip-text-secondary)]">
                            ₹{it.lineTotal}
                          </span>
                        </div>
                      ))}
                    </div>
                    <div className="mt-2.5 border-t border-[#833AB4]/25/60 pt-2 flex justify-between text-xs font-bold text-[var(--ip-text)] dark:text-[var(--ip-text)]">
                      <span>Grand Total:</span>
                      <span className="text-[#833AB4] dark:text-indigo-400">₹{cartSummary.totalAmount}</span>
                    </div>

                    {cartSummary.missingFields.length > 0 ? (
                      <div className="mt-2 rounded bg-amber-50 p-1.5 text-[10px] text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
                        Missing: {cartSummary.missingFields.join(", ")}
                      </div>
                    ) : cartSummary.status === "ACTIVE" ? (
                      <div className="mt-2 rounded bg-emerald-50 p-1.5 text-[10px] text-emerald-700 font-semibold dark:bg-emerald-950/40 dark:text-emerald-300">
                        Details complete. Ready to confirm!
                      </div>
                    ) : null}

                    {cartSummary.status === "ORDERED" && cartSummary.createdOrderId && (
                      <Link
                        href={`/dashboard/orders/${cartSummary.createdOrderId}`}
                        className="mt-2 block rounded bg-emerald-600 px-2 py-1 text-center text-[11px] font-semibold text-white hover:bg-emerald-700"
                      >
                        Order Placed – View Order →
                      </Link>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-[var(--ip-text-muted)]">Cart is empty.</p>
                )}
              </div>

              {/* Order History */}
              <div className="border-t border-[var(--ip-border)] pt-3 dark:border-[var(--ip-border)]">
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-xs font-semibold text-[var(--ip-text-secondary)] dark:text-[var(--ip-text-secondary)]">
                    Recent Orders
                  </h4>
                  
                </div>
                {detail.conversation.customer?.orders &&
                detail.conversation.customer.orders.length > 0 ? (
                  <div className="space-y-2">
                    {detail.conversation.customer.orders.map((ord) => (
                      <Link
                        key={ord.id}
                        href={`/dashboard/orders/${ord.id}`}
                        className="block rounded border border-[var(--ip-border)] p-2 text-xs hover:border-indigo-400 dark:border-[var(--ip-border)]"
                      >
                        <div className="flex justify-between font-medium">
                          <span>{ord.orderNumber}</span>
                          <span>₹{ord.totalAmount}</span>
                        </div>
                        <div className="mt-1 flex justify-between text-[10px] text-[var(--ip-text-muted)]">
                          <span>{ord.orderStatus}</span>
                          <span>{ord.paymentStatus}</span>
                        </div>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[var(--ip-text-muted)]">No order history available.</p>
                )}
              </div>
              {/* Activity & Audit History */}
              <div className="border-t border-[var(--ip-border)] pt-3 dark:border-[var(--ip-border)]">
                <h4 className="text-xs font-semibold text-[var(--ip-text-secondary)] dark:text-[var(--ip-text-secondary)] mb-2">
                  Activity History
                </h4>
                {activities.length > 0 ? (
                  <div className="space-y-1.5 max-h-48 overflow-y-auto">
                    {activities.map((act) => (
                      <div key={act.id} className="text-[10px] text-[var(--ip-text-secondary)] border-l-2 border-[var(--ip-border)] pl-2">
                        <span className="font-semibold text-[var(--ip-text-secondary)] dark:text-[var(--ip-text-secondary)]">
                          {act.activityType}
                        </span>{" "}
                        by {act.actorUser?.name || "System"}
                        <p className="text-[9px] text-[var(--ip-text-muted)]">
                          {new Date(act.createdAt).toLocaleString()}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[var(--ip-text-muted)]">No activity logged.</p>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
