import { prisma } from "@/lib/prisma";
import { assertTenantAccess } from "@/lib/tenant/context";
import {
  ConversationStatus,
  ConversationControlMode,
  type Conversation,
  type Message,
} from "@prisma/client";

export interface ListConversationsQuery {
  status?: ConversationStatus;
  controlMode?: ConversationControlMode;
  accountId?: string;
  assignedUserId?: string; // specific agent user ID
  unassignedOnly?: boolean;
  assignedToMe?: boolean;
  unreadOnly?: boolean;
  search?: string;
  limit?: number;
  cursor?: string;
}

export interface ConversationListResponse {
  conversations: (Conversation & {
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
    assignedUser?: {
      id: string;
      name: string;
      email: string;
    } | null;
    lastMessage?: Message | null;
  })[];
  nextCursor?: string;
}

/**
 * Lists conversations for a workspace with filtering and cursor pagination.
 */
export async function listConversations(
  userId: string,
  slug: string,
  query: ListConversationsQuery
): Promise<ConversationListResponse> {
  const context = await assertTenantAccess(userId, slug);
  const limit = Math.min(query.limit || 20, 50);

  const whereClause: Record<string, unknown> = {
    tenantId: context.tenant.id,
  };

  if (query.status) {
    whereClause.status = query.status;
  }
  if (query.controlMode) {
    whereClause.controlMode = query.controlMode;
  }
  if (query.accountId) {
    whereClause.instagramAccountId = query.accountId;
  }
  if (query.unassignedOnly) {
    whereClause.assignedUserId = null;
  } else if (query.assignedToMe) {
    whereClause.assignedUserId = userId;
  } else if (query.assignedUserId) {
    whereClause.assignedUserId = query.assignedUserId;
  }
  if (query.unreadOnly) {
    whereClause.unreadCount = { gt: 0 };
  }
  if (query.search) {
    whereClause.OR = [
      { participantUsername: { contains: query.search, mode: "insensitive" } },
      { participantName: { contains: query.search, mode: "insensitive" } },
      { participantId: { contains: query.search } },
    ];
  }

  const conversations = await prisma.conversation.findMany({
    where: whereClause,
    take: limit + 1,
    cursor: query.cursor ? { id: query.cursor } : undefined,
    orderBy: { lastMessageAt: "desc" },
    include: {
      instagramAccount: {
        select: {
          username: true,
          displayName: true,
        },
      },
      assignedUser: {
        select: {
          id: true,
          name: true,
          email: true,
        },
      },
      customer: {
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
        },
      },
      messages: {
        take: 1,
        orderBy: { createdAt: "desc" },
      },
    },
  });

  let nextCursor: string | undefined;
  if (conversations.length > limit) {
    const nextItem = conversations.pop();
    nextCursor = nextItem?.id;
  }

  const formatted = conversations.map((c) => ({
    ...c,
    lastMessage: c.messages[0] || null,
  }));

  return {
    conversations: formatted,
    nextCursor,
  };
}

/**
 * Retrieves conversation details and paginated message history.
 */
export async function getConversationDetails(
  userId: string,
  slug: string,
  conversationId: string,
  messageLimit: number = 50,
  messageCursor?: string
) {
  const context = await assertTenantAccess(userId, slug);

  const conversation = await prisma.conversation.findFirst({
    where: {
      id: conversationId,
      tenantId: context.tenant.id,
    },
    include: {
      instagramAccount: {
        select: {
          id: true,
          username: true,
          displayName: true,
          status: true,
        },
      },
      assignedUser: {
        select: {
          id: true,
          name: true,
          email: true,
        },
      },
      customer: {
        include: {
          orders: {
            take: 5,
            orderBy: { createdAt: "desc" },
            select: {
              id: true,
              orderNumber: true,
              totalAmount: true,
              orderStatus: true,
              paymentStatus: true,
              createdAt: true,
            },
          },
        },
      },
    },
  });

  if (!conversation) {
    throw new Error("Conversation not found in workspace");
  }

  // Fetch the most recent messages first (so long threads show the latest),
  // then return them in chronological order. The cursor pages toward older messages.
  const limit = Math.min(Math.max(Number.isFinite(messageLimit) ? messageLimit : 50, 1), 200);
  const newestFirst = await prisma.message.findMany({
    where: {
      conversationId,
      tenantId: context.tenant.id,
    },
    take: limit + 1,
    cursor: messageCursor ? { id: messageCursor } : undefined,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });

  let nextMessageCursor: string | undefined;
  if (newestFirst.length > limit) {
    const olderMsg = newestFirst.pop();
    nextMessageCursor = olderMsg?.id;
  }
  const messages = newestFirst.reverse();

  return {
    conversation,
    messages,
    nextMessageCursor,
  };
}

/**
 * Marks conversation as read (resets unreadCount to 0).
 */
export async function markConversationAsRead(
  userId: string,
  slug: string,
  conversationId: string
) {
  const context = await assertTenantAccess(userId, slug);

  return prisma.conversation.updateMany({
    where: {
      id: conversationId,
      tenantId: context.tenant.id,
    },
    data: {
      unreadCount: 0,
    },
  });
}

/**
 * Updates conversation status (OPEN, PENDING, RESOLVED, ARCHIVED).
 */
export async function updateConversationStatus(
  userId: string,
  slug: string,
  conversationId: string,
  status: ConversationStatus
) {
  const context = await assertTenantAccess(userId, slug);

  const updated = await prisma.conversation.updateMany({
    where: {
      id: conversationId,
      tenantId: context.tenant.id,
    },
    data: {
      status,
    },
  });

  if (updated.count === 0) {
    throw new Error("Conversation not found");
  }

  return { success: true, status };
}
