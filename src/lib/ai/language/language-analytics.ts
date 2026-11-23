/**
 * Workspace Multilingual Analytics Engine
 * Aggregates conversation language demographics, AI performance by language,
 * and conversational intelligence without exposing private customer data.
 */

import { prisma } from "@/lib/prisma";
import { getLanguageEntry } from "./language-registry";
import { WorkspaceLanguageAnalytics } from "./language-types";

export interface ConversationLanguageRecord {
  controlMode: string;
  detectedLanguage?: string | null;
  languageConfidence?: number | null;
  messages?: Array<{ metadata?: unknown }>;
}

export function aggregateLanguageStats(
  tenantId: string,
  conversations: ConversationLanguageRecord[]
): WorkspaceLanguageAnalytics {
  const totalEnquiries = conversations.length;
  if (totalEnquiries === 0) {
    return {
      workspaceId: tenantId,
      totalEnquiries: 0,
      breakdown: [],
      topLanguage: "en",
      codeMixedPercentage: 0,
      multilingualInsights: [
        "No customer conversations recorded yet. Multilingual analytics will appear automatically as customers chat.",
      ],
    };
  }

  // Count by language
  const languageStats: Record<
    string,
    {
      count: number;
      aiHandled: number;
      humanHandoff: number;
      confidenceSum: number;
      codeMixedCount: number;
    }
  > = {};

  for (const conv of conversations) {
    const lang = conv.detectedLanguage || "en";
    if (!languageStats[lang]) {
      languageStats[lang] = {
        count: 0,
        aiHandled: 0,
        humanHandoff: 0,
        confidenceSum: 0,
        codeMixedCount: 0,
      };
    }

    const stat = languageStats[lang];
    stat.count++;
    stat.confidenceSum += conv.languageConfidence || 1.0;

    if (conv.controlMode === "AI_ACTIVE") {
      stat.aiHandled++;
    } else {
      stat.humanHandoff++;
    }

    // Check if latest message was code-mixed
    const meta = conv.messages?.[0]?.metadata as Record<string, unknown> | null;
    if (meta?.isCodeMixed) {
      stat.codeMixedCount++;
    }
  }

  // Build sorted breakdown
  const breakdown = Object.entries(languageStats)
    .map(([code, stat]) => {
      const entry = getLanguageEntry(code);
      return {
        languageCode: code,
        languageName: entry?.name || code.toUpperCase(),
        nativeName: entry?.nativeName || code.toUpperCase(),
        count: stat.count,
        percentage: Math.round((stat.count / totalEnquiries) * 100),
        aiHandledCount: stat.aiHandled,
        humanHandoffCount: stat.humanHandoff,
        avgConfidence: Number((stat.confidenceSum / stat.count).toFixed(2)),
      };
    })
    .sort((a, b) => b.count - a.count);

  const topLanguage = breakdown[0]?.languageName || "English";
  const totalCodeMixed = Object.values(languageStats).reduce((sum, s) => sum + s.codeMixedCount, 0);
  const codeMixedPercentage = Math.round((totalCodeMixed / totalEnquiries) * 100);

  // Generate automated natural language insights
  const multilingualInsights: string[] = [];
  if (breakdown[0]) {
    multilingualInsights.push(
      `${breakdown[0].percentage}% of your customer enquiries were received in ${breakdown[0].languageName} (${breakdown[0].nativeName}).`
    );
  }
  if (breakdown.length > 1) {
    multilingualInsights.push(
      `Your top 3 enquiry languages are ${breakdown.slice(0, 3).map((b) => `${b.languageName} (${b.percentage}%)`).join(", ")}.`
    );
  }
  if (codeMixedPercentage > 15) {
    multilingualInsights.push(
      `${codeMixedPercentage}% of customer messages use conversational transliterated slang (e.g. Hinglish / Tanglish).`
    );
  }

  return {
    workspaceId: tenantId,
    totalEnquiries,
    breakdown,
    topLanguage,
    codeMixedPercentage,
    multilingualInsights,
  };
}

export async function getWorkspaceLanguageAnalytics(
  tenantId: string
): Promise<WorkspaceLanguageAnalytics> {
  const conversations = await prisma.conversation.findMany({
    where: { tenantId },
    select: {
      id: true,
      controlMode: true,
      detectedLanguage: true,
      languageConfidence: true,
      messages: {
        take: 1,
        orderBy: { createdAt: "desc" },
        select: { metadata: true },
      },
    },
  });

  return aggregateLanguageStats(tenantId, conversations);
}
