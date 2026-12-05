import { useMemo } from "react";
import {
  useInfiniteQuery,
  useQuery,
  useMutation,
  useQueryClient,
  keepPreviousData,
} from "@tanstack/react-query";
import {
  conversationsApi,
  ConversationListParams,
} from "../services/api/conversations";
import { MobileConversation, MobileMessage } from "../types";
import { useIsAppActive } from "./use-app-state";

export type InboxFilterType =
  | "ALL"
  | "UNREAD"
  | "ASSIGNED_TO_ME"
  | "AI_ACTIVE"
  | "HUMAN_ACTIVE"
  | "PAUSED";

export function buildConversationFilterParams(
  filter: InboxFilterType,
  search: string
): Omit<ConversationListParams, "cursor" | "limit"> {
  const params: Omit<ConversationListParams, "cursor" | "limit"> = {
    search: search.trim() || undefined,
  };

  switch (filter) {
    case "UNREAD":
      params.unreadOnly = true;
      break;
    case "ASSIGNED_TO_ME":
      params.assignedToMe = true;
      break;
    case "AI_ACTIVE":
      params.controlMode = "AI_ACTIVE";
      break;
    case "HUMAN_ACTIVE":
      params.controlMode = "HUMAN_ACTIVE";
      break;
    case "PAUSED":
      params.controlMode = "PAUSED";
      break;
    default:
      break;
  }

  return params;
}

export function deduplicateConversations(
  items: MobileConversation[]
): MobileConversation[] {
  const seen = new Set<string>();
  const result: MobileConversation[] = [];
  for (const item of items) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      result.push(item);
    }
  }
  return result;
}

export function deduplicateAndSortMessages(
  messages: MobileMessage[]
): MobileMessage[] {
  const map = new Map<string, MobileMessage>();
  for (const msg of messages) {
    map.set(msg.id, msg);
  }
  return Array.from(map.values()).sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );
}

/**
 * Infinite-scrolling, AppState-aware conversation list hook.
 */
export function useInboxConversations(
  slug: string | undefined,
  filter: InboxFilterType,
  debouncedSearch: string
) {
  const queryClient = useQueryClient();
  const filterParams = useMemo(
    () => buildConversationFilterParams(filter, debouncedSearch),
    [filter, debouncedSearch]
  );

  const isAppActive = useIsAppActive(() => {
    if (slug) {
      queryClient.invalidateQueries({ queryKey: ["inbox_conversations", slug] });
    }
  });

  const query = useInfiniteQuery({
    queryKey: ["inbox_conversations", slug, filter, debouncedSearch],
    queryFn: ({ pageParam }) =>
      conversationsApi.list(slug!, {
        ...filterParams,
        limit: 20,
        cursor: pageParam,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor || undefined,
    enabled: !!slug,
    placeholderData: keepPreviousData,
    refetchInterval: isAppActive ? 15000 : false,
  });

  const conversations = useMemo(() => {
    const flat = query.data?.pages.flatMap((page) => page.conversations) || [];
    return deduplicateConversations(flat);
  }, [query.data]);

  return {
    ...query,
    conversations,
  };
}

/**
 * AppState-aware conversation thread hook with automatic foreground refresh.
 */
export function useConversationThread(
  slug: string | undefined,
  conversationId: string | undefined
) {
  const queryClient = useQueryClient();
  const isAppActive = useIsAppActive(() => {
    if (slug && conversationId) {
      queryClient.invalidateQueries({
        queryKey: ["mobile_chat_thread", slug, conversationId],
      });
    }
  });

  const query = useQuery({
    queryKey: ["mobile_chat_thread", slug, conversationId],
    queryFn: () => conversationsApi.getById(slug!, conversationId!, { limit: 50 }),
    enabled: !!slug && !!conversationId,
    refetchInterval: isAppActive ? 8000 : false,
  });

  return query;
}

export function useMarkConversationRead(
  slug: string | undefined,
  conversationId: string | undefined
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => conversationsApi.markAsRead(slug!, conversationId!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["inbox_conversations", slug] });
      queryClient.invalidateQueries({ queryKey: ["dashboard_summary", slug] });
    },
  });
}
