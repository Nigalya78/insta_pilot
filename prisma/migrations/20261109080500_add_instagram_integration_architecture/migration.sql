-- Migration: 20261109080500_add_instagram_integration_architecture
-- Phase 6: Instagram Integration & Conversational Commerce Database Foundation

-- CreateEnum InstagramAccountType
DO $$ BEGIN
  CREATE TYPE "InstagramAccountType" AS ENUM ('BUSINESS', 'CREATOR');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- CreateEnum InstagramAccountStatus
DO $$ BEGIN
  CREATE TYPE "InstagramAccountStatus" AS ENUM ('CONNECTED', 'DISCONNECTED', 'ACTION_REQUIRED', 'EXPIRED');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- CreateEnum ConversationStatus
DO $$ BEGIN
  CREATE TYPE "ConversationStatus" AS ENUM ('OPEN', 'PENDING', 'RESOLVED', 'ARCHIVED');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- CreateEnum MessageDirection
DO $$ BEGIN
  CREATE TYPE "MessageDirection" AS ENUM ('INBOUND', 'OUTBOUND');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- CreateEnum MessageSenderType
DO $$ BEGIN
  CREATE TYPE "MessageSenderType" AS ENUM ('CUSTOMER', 'PAGE', 'SYSTEM');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- CreateEnum MessageType
DO $$ BEGIN
  CREATE TYPE "MessageType" AS ENUM ('TEXT', 'IMAGE', 'VIDEO', 'AUDIO', 'FILE', 'STORY_REPLY', 'OTHER');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- CreateEnum MessageDeliveryStatus
DO $$ BEGIN
  CREATE TYPE "MessageDeliveryStatus" AS ENUM ('PENDING', 'SENT', 'DELIVERED', 'FAILED');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- CreateEnum WebhookProcessStatus
DO $$ BEGIN
  CREATE TYPE "WebhookProcessStatus" AS ENUM ('RECEIVED', 'PROCESSING', 'PROCESSED', 'FAILED', 'IGNORED');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- CreateTable instagram_accounts
CREATE TABLE IF NOT EXISTS "instagram_accounts" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "instagramAccountId" TEXT NOT NULL,
    "pageId" TEXT,
    "username" TEXT NOT NULL,
    "displayName" TEXT,
    "accountType" "InstagramAccountType" NOT NULL DEFAULT 'BUSINESS',
    "status" "InstagramAccountStatus" NOT NULL DEFAULT 'CONNECTED',
    "encryptedAccessToken" TEXT NOT NULL,
    "tokenIV" TEXT NOT NULL,
    "tokenAuthTag" TEXT NOT NULL,
    "tokenExpiresAt" TIMESTAMP(3),
    "grantedPermissions" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "lastSyncAt" TIMESTAMP(3),
    "connectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "disconnectedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "instagram_accounts_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "instagram_accounts_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable conversations
CREATE TABLE IF NOT EXISTS "conversations" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "instagramAccountId" TEXT NOT NULL,
    "externalId" TEXT,
    "customerId" TEXT,
    "participantId" TEXT NOT NULL,
    "participantUsername" TEXT,
    "participantName" TEXT,
    "status" "ConversationStatus" NOT NULL DEFAULT 'OPEN',
    "assignedUserId" TEXT,
    "lastMessageAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "unreadCount" INTEGER NOT NULL DEFAULT 0,
    "isAiEnabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "conversations_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "conversations_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "conversations_instagramAccountId_fkey" FOREIGN KEY ("instagramAccountId") REFERENCES "instagram_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "conversations_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "conversations_assignedUserId_fkey" FOREIGN KEY ("assignedUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable messages
CREATE TABLE IF NOT EXISTS "messages" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "externalMessageId" TEXT,
    "senderExternalId" TEXT NOT NULL,
    "senderType" "MessageSenderType" NOT NULL DEFAULT 'CUSTOMER',
    "direction" "MessageDirection" NOT NULL DEFAULT 'INBOUND',
    "messageType" "MessageType" NOT NULL DEFAULT 'TEXT',
    "content" TEXT,
    "attachments" JSONB DEFAULT '[]',
    "externalTimestamp" TIMESTAMP(3),
    "deliveryStatus" "MessageDeliveryStatus" NOT NULL DEFAULT 'SENT',
    "errorMessage" TEXT,
    "metadata" JSONB DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "messages_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "messages_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "messages_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable instagram_webhook_events
CREATE TABLE IF NOT EXISTS "instagram_webhook_events" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "instagramAccountId" TEXT,
    "externalEventId" TEXT,
    "eventType" TEXT NOT NULL,
    "payloadHash" TEXT NOT NULL,
    "processingStatus" "WebhookProcessStatus" NOT NULL DEFAULT 'RECEIVED',
    "retryCount" INTEGER NOT NULL DEFAULT 0,
    "errorMessage" TEXT,
    "metadata" JSONB DEFAULT '{}',
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "instagram_webhook_events_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "instagram_webhook_events_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "instagram_webhook_events_instagramAccountId_fkey" FOREIGN KEY ("instagramAccountId") REFERENCES "instagram_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable conversation_assignments
CREATE TABLE IF NOT EXISTS "conversation_assignments" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "assignedToId" TEXT NOT NULL,
    "assignedById" TEXT,
    "notes" TEXT,
    "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "unassignedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "conversation_assignments_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "conversation_assignments_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "conversation_assignments_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "conversation_assignments_assignedToId_fkey" FOREIGN KEY ("assignedToId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "conversation_assignments_assignedById_fkey" FOREIGN KEY ("assignedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndexes & Unique Constraints: instagram_accounts
CREATE UNIQUE INDEX IF NOT EXISTS "instagram_accounts_instagramAccountId_key" ON "instagram_accounts"("instagramAccountId");
CREATE INDEX IF NOT EXISTS "instagram_accounts_tenantId_idx" ON "instagram_accounts"("tenantId");
CREATE INDEX IF NOT EXISTS "instagram_accounts_instagramAccountId_idx" ON "instagram_accounts"("instagramAccountId");
CREATE INDEX IF NOT EXISTS "instagram_accounts_tenantId_status_idx" ON "instagram_accounts"("tenantId", "status");
CREATE INDEX IF NOT EXISTS "instagram_accounts_tenantId_username_idx" ON "instagram_accounts"("tenantId", "username");

-- CreateIndexes & Unique Constraints: conversations
CREATE UNIQUE INDEX IF NOT EXISTS "conversations_tenantId_instagramAccountId_participantId_key" ON "conversations"("tenantId", "instagramAccountId", "participantId");
CREATE INDEX IF NOT EXISTS "conversations_tenantId_idx" ON "conversations"("tenantId");
CREATE INDEX IF NOT EXISTS "conversations_instagramAccountId_idx" ON "conversations"("instagramAccountId");
CREATE INDEX IF NOT EXISTS "conversations_customerId_idx" ON "conversations"("customerId");
CREATE INDEX IF NOT EXISTS "conversations_assignedUserId_idx" ON "conversations"("assignedUserId");
CREATE INDEX IF NOT EXISTS "conversations_tenantId_status_idx" ON "conversations"("tenantId", "status");
CREATE INDEX IF NOT EXISTS "conversations_tenantId_lastMessageAt_idx" ON "conversations"("tenantId", "lastMessageAt");
CREATE INDEX IF NOT EXISTS "conversations_tenantId_assignedUserId_idx" ON "conversations"("tenantId", "assignedUserId");

-- CreateIndexes & Unique Constraints: messages
CREATE UNIQUE INDEX IF NOT EXISTS "messages_tenantId_externalMessageId_key" ON "messages"("tenantId", "externalMessageId");
CREATE INDEX IF NOT EXISTS "messages_tenantId_idx" ON "messages"("tenantId");
CREATE INDEX IF NOT EXISTS "messages_conversationId_idx" ON "messages"("conversationId");
CREATE INDEX IF NOT EXISTS "messages_conversationId_createdAt_idx" ON "messages"("conversationId", "createdAt");
CREATE INDEX IF NOT EXISTS "messages_tenantId_externalMessageId_idx" ON "messages"("tenantId", "externalMessageId");

-- CreateIndexes & Unique Constraints: instagram_webhook_events
CREATE UNIQUE INDEX IF NOT EXISTS "instagram_webhook_events_payloadHash_key" ON "instagram_webhook_events"("payloadHash");
CREATE INDEX IF NOT EXISTS "instagram_webhook_events_tenantId_idx" ON "instagram_webhook_events"("tenantId");
CREATE INDEX IF NOT EXISTS "instagram_webhook_events_instagramAccountId_idx" ON "instagram_webhook_events"("instagramAccountId");
CREATE INDEX IF NOT EXISTS "instagram_webhook_events_externalEventId_idx" ON "instagram_webhook_events"("externalEventId");
CREATE INDEX IF NOT EXISTS "instagram_webhook_events_processingStatus_receivedAt_idx" ON "instagram_webhook_events"("processingStatus", "receivedAt");
CREATE INDEX IF NOT EXISTS "instagram_webhook_events_processingStatus_retryCount_idx" ON "instagram_webhook_events"("processingStatus", "retryCount");

-- CreateIndexes & Constraints: conversation_assignments
CREATE INDEX IF NOT EXISTS "conversation_assignments_tenantId_idx" ON "conversation_assignments"("tenantId");
CREATE INDEX IF NOT EXISTS "conversation_assignments_conversationId_idx" ON "conversation_assignments"("conversationId");
CREATE INDEX IF NOT EXISTS "conversation_assignments_assignedToId_idx" ON "conversation_assignments"("assignedToId");
CREATE INDEX IF NOT EXISTS "conversation_assignments_tenantId_assignedToId_idx" ON "conversation_assignments"("tenantId", "assignedToId");

