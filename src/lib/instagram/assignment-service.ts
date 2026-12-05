import { prisma } from "@/lib/prisma";
import { assertTenantAccess } from "@/lib/tenant/context";
import {
  TenantRole,
  ConversationControlMode,
  ConversationActivityType,
  type ConversationActivity,
} from "@prisma/client";

export interface AssignAgentOptions {
  userId: string;
  slug: string;
  conversationId: string;
  assignToUserId: string | null; // null to unassign
  notes?: string;
}

export interface ControlModeOptions {
  userId: string;
  slug: string;
  conversationId: string;
  controlMode: ConversationControlMode;
  notes?: string;
}

export interface HumanTakeoverOptions {
  userId: string;
  slug: string;
  conversationId: string;
}

/**
 * Assigns or reassigns a conversation to an eligible workspace member.
 * If assignToUserId is null, unassigns the conversation.
 */
export async function assignConversation(options: AssignAgentOptions) {
  const { userId, slug, conversationId, assignToUserId, notes } = options;

  const context = await assertTenantAccess(userId, slug, [
    TenantRole.OWNER,
    TenantRole.ADMIN,
    TenantRole.AGENT,
  ]);

  return prisma.$transaction(async (tx) => {
    // 1. Resolve conversation
    const conversation = await tx.conversation.findFirst({
      where: { id: conversationId, tenantId: context.tenant.id },
      include: { assignedUser: true },
    });

    if (!conversation) {
      throw new Error("Conversation not found in workspace");
    }

    const previousAssigneeId = conversation.assignedUserId;

    // 2. If assigning to a user, verify that user belongs to the same workspace
    let newAssigneeUser = null;
    if (assignToUserId) {
      const membership = await tx.tenantMembership.findUnique({
        where: {
          userId_tenantId: {
            userId: assignToUserId,
            tenantId: context.tenant.id,
          },
        },
        include: { user: true },
      });

      if (!membership || !membership.user) {
        throw new Error("Target user is not an active member of this workspace");
      }
      newAssigneeUser = membership.user;
    }

    // 3. Close existing active assignment record if any
    if (previousAssigneeId) {
      await tx.conversationAssignment.updateMany({
        where: {
          conversationId,
          assignedToId: previousAssigneeId,
          unassignedAt: null,
        },
        data: {
          unassignedAt: new Date(),
        },
      });
    }

    // 4. Create new assignment record if assigning
    if (assignToUserId) {
      await tx.conversationAssignment.create({
        data: {
          tenantId: context.tenant.id,
          conversationId,
          assignedToId: assignToUserId,
          assignedById: userId,
          notes: notes || null,
        },
      });
    }

    // 5. Update Conversation assignedUserId
    const updatedConversation = await tx.conversation.update({
      where: { id: conversation.id },
      data: {
        assignedUserId: assignToUserId,
        updatedAt: new Date(),
      },
      include: {
        assignedUser: {
          select: { id: true, name: true, email: true },
        },
      },
    });

    // 6. Record Activity Log
    let activityType: ConversationActivityType = ConversationActivityType.ASSIGNED;
    if (!assignToUserId) {
      activityType = ConversationActivityType.UNASSIGNED;
    } else if (previousAssigneeId) {
      activityType = ConversationActivityType.REASSIGNED;
    }

    await tx.conversationActivity.create({
      data: {
        tenantId: context.tenant.id,
        conversationId,
        actorUserId: userId,
        activityType,
        previousValue: previousAssigneeId || "UNASSIGNED",
        newValue: assignToUserId || "UNASSIGNED",
        metadata: {
          notes: notes || null,
          assigneeName: newAssigneeUser?.name || null,
        },
      },
    });

    return updatedConversation;
  });
}

/**
 * Updates the conversation control mode (AI_ACTIVE, HUMAN_ACTIVE, PAUSED).
 */
export async function updateConversationControlMode(options: ControlModeOptions) {
  const { userId, slug, conversationId, controlMode, notes } = options;

  const context = await assertTenantAccess(userId, slug, [
    TenantRole.OWNER,
    TenantRole.ADMIN,
    TenantRole.AGENT,
  ]);

  return prisma.$transaction(async (tx) => {
    const conversation = await tx.conversation.findFirst({
      where: { id: conversationId, tenantId: context.tenant.id },
    });

    if (!conversation) {
      throw new Error("Conversation not found in workspace");
    }

    const previousMode = conversation.controlMode;

    const updated = await tx.conversation.update({
      where: { id: conversationId },
      data: {
        controlMode,
        isAiEnabled: controlMode === ConversationControlMode.AI_ACTIVE,
        updatedAt: new Date(),
      },
    });

    if (controlMode !== ConversationControlMode.AI_ACTIVE) {
      await tx.aIAutoReplyJob.updateMany({
        where: {
          tenantId: context.tenant.id,
          conversationId,
          status: "PENDING",
        },
        data: {
          status: "CANCELLED",
          lastError: `Cancelled due to control mode change to ${controlMode}`,
          completedAt: new Date(),
        },
      });
    }

    // Record Activity
    await tx.conversationActivity.create({
      data: {
        tenantId: context.tenant.id,
        conversationId,
        actorUserId: userId,
        activityType: ConversationActivityType.CONTROL_MODE_CHANGED,
        previousValue: previousMode,
        newValue: controlMode,
        metadata: { notes: notes || null },
      },
    });

    return updated;
  });
}

/**
 * Executes an instant human takeover:
 * 1. Switches conversation to HUMAN_ACTIVE (disables AI auto-replies)
 * 2. Assigns conversation to the executing human agent
 * 3. Records a TAKEOVER activity event
 */
export async function takeoverConversation(options: HumanTakeoverOptions) {
  const { userId, slug, conversationId } = options;

  const context = await assertTenantAccess(userId, slug, [
    TenantRole.OWNER,
    TenantRole.ADMIN,
    TenantRole.AGENT,
  ]);

  return prisma.$transaction(async (tx) => {
    const conversation = await tx.conversation.findFirst({
      where: { id: conversationId, tenantId: context.tenant.id },
      include: { assignedUser: true },
    });

    if (!conversation) {
      throw new Error("Conversation not found in workspace");
    }

    const previousMode = conversation.controlMode;
    const previousAssignee = conversation.assignedUserId;

    // Unassign previous if different
    if (previousAssignee && previousAssignee !== userId) {
      await tx.conversationAssignment.updateMany({
        where: {
          conversationId,
          assignedToId: previousAssignee,
          unassignedAt: null,
        },
        data: { unassignedAt: new Date() },
      });
    }

    // Create new assignment for takeover actor
    await tx.conversationAssignment.create({
      data: {
        tenantId: context.tenant.id,
        conversationId,
        assignedToId: userId,
        assignedById: userId,
        notes: "Automated assignment via human takeover",
      },
    });

    // Update conversation
    const updated = await tx.conversation.update({
      where: { id: conversationId },
      data: {
        controlMode: ConversationControlMode.HUMAN_ACTIVE,
        isAiEnabled: false,
        assignedUserId: userId,
        updatedAt: new Date(),
      },
      include: {
        assignedUser: { select: { id: true, name: true, email: true } },
      },
    });

    await tx.aIAutoReplyJob.updateMany({
      where: {
        tenantId: context.tenant.id,
        conversationId,
        status: "PENDING",
      },
      data: {
        status: "CANCELLED",
        lastError: "Cancelled due to human agent takeover",
        completedAt: new Date(),
      },
    });

    // Record Takeover Activity
    await tx.conversationActivity.create({
      data: {
        tenantId: context.tenant.id,
        conversationId,
        actorUserId: userId,
        activityType: ConversationActivityType.TAKEOVER,
        previousValue: `${previousMode} / ${previousAssignee || "UNASSIGNED"}`,
        newValue: `${ConversationControlMode.HUMAN_ACTIVE} / ${userId}`,
      },
    });

    return updated;
  });
}

/**
 * Returns conversation assignment and activity history.
 */
export async function getConversationActivityHistory(
  userId: string,
  slug: string,
  conversationId: string
): Promise<ConversationActivity[]> {
  const context = await assertTenantAccess(userId, slug);

  return prisma.conversationActivity.findMany({
    where: {
      conversationId,
      tenantId: context.tenant.id,
    },
    include: {
      actorUser: {
        select: { id: true, name: true, email: true },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
}

/**
 * Lists eligible assignees (active workspace members).
 */
export async function listEligibleAssignees(userId: string, slug: string) {
  const context = await assertTenantAccess(userId, slug);

  const memberships = await prisma.tenantMembership.findMany({
    where: { tenantId: context.tenant.id },
    include: {
      user: {
        select: { id: true, name: true, email: true, image: true },
      },
    },
    orderBy: { user: { name: "asc" } },
  });

  return memberships.map((m) => ({
    id: m.user.id,
    name: m.user.name,
    email: m.user.email,
    role: m.role,
  }));
}
