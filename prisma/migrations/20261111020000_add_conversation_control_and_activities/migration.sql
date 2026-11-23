-- Migration: 20261111020000_add_conversation_control_and_activities
-- Phase 6, Prompt 47: Human Takeover & Agent Assignment

-- CreateEnum ConversationControlMode
DO $$ BEGIN
  CREATE TYPE "ConversationControlMode" AS ENUM ('AI_ACTIVE', 'HUMAN_ACTIVE', 'PAUSED');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- CreateEnum ConversationActivityType
DO $$ BEGIN
  CREATE TYPE "ConversationActivityType" AS ENUM (
    'CONTROL_MODE_CHANGED',
    'ASSIGNED',
    'REASSIGNED',
    'UNASSIGNED',
    'TAKEOVER',
    'STATUS_CHANGED'
  );
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- AlterTable conversations
ALTER TABLE "conversations" 
ADD COLUMN IF NOT EXISTS "controlMode" "ConversationControlMode" NOT NULL DEFAULT 'AI_ACTIVE';

-- CreateTable conversation_activities
CREATE TABLE IF NOT EXISTS "conversation_activities" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "actorUserId" TEXT,
    "activityType" "ConversationActivityType" NOT NULL,
    "previousValue" TEXT,
    "newValue" TEXT,
    "metadata" JSONB DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "conversation_activities_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "conversation_activities_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "conversation_activities_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "conversation_activities_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndexes
CREATE INDEX IF NOT EXISTS "conversations_tenantId_controlMode_idx" ON "conversations"("tenantId", "controlMode");
CREATE INDEX IF NOT EXISTS "conversation_activities_tenantId_idx" ON "conversation_activities"("tenantId");
CREATE INDEX IF NOT EXISTS "conversation_activities_conversationId_idx" ON "conversation_activities"("conversationId");
CREATE INDEX IF NOT EXISTS "conversation_activities_conversationId_createdAt_idx" ON "conversation_activities"("conversationId", "createdAt");
CREATE INDEX IF NOT EXISTS "conversation_activities_tenantId_activityType_idx" ON "conversation_activities"("tenantId", "activityType");

