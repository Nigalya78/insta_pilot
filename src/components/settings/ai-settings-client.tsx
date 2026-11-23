"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { getAllLanguages } from "@/lib/ai/language/language-registry";
import { WorkspaceLanguageAnalytics } from "@/lib/ai/language/language-types";

interface AISettingsData {
  isEnabled: boolean;
  tone: string;
  language: string;
  appLanguage: string;
  welcomeMessage: string | null;
  customInstructions: string | null;
  autoReplyEnabled: boolean;
  requireHumanApproval: boolean;
}

export function AISettingsClient({ slug }: { slug: string }) {
  const [settings, setSettings] = useState<AISettingsData | null>(null);
  const [analytics, setAnalytics] = useState<WorkspaceLanguageAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ text: string; type: "success" | "error" } | null>(null);

  const languages = getAllLanguages();

  useEffect(() => {
    let ignore = false;
    async function loadData() {
      try {
        const [settingsRes, analyticsRes] = await Promise.all([
          fetch(`/api/workspaces/${slug}/ai/settings`),
          fetch(`/api/workspaces/${slug}/ai/language/analytics`),
        ]);

        if (settingsRes.ok && !ignore) {
          const sData = await settingsRes.json();
          setSettings(sData.settings);
        }

        if (analyticsRes.ok && !ignore) {
          const aData = await analyticsRes.json();
          setAnalytics(aData.analytics);
        }
      } catch (err) {
        console.error("Failed to load AI settings:", err);
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }

    loadData();
    return () => {
      ignore = true;
    };
  }, [slug]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;

    setSaving(true);
    setMessage(null);

    try {
      const res = await fetch(`/api/workspaces/${slug}/ai/settings`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          isEnabled: settings.isEnabled,
          tone: settings.tone,
          language: settings.language,
          appLanguage: settings.appLanguage,
          welcomeMessage: settings.welcomeMessage,
          customInstructions: settings.customInstructions,
          autoReplyEnabled: settings.autoReplyEnabled,
          requireHumanApproval: settings.requireHumanApproval,
        }),
      });

      const data = await res.json();
      if (res.ok) {
        setSettings(data.settings);
        setMessage({ text: "AI & Multilingual settings updated successfully!", type: "success" });
      } else {
        setMessage({ text: data.error || "Failed to update settings", type: "error" });
      }
    } catch (err) {
      setMessage({ text: (err as Error).message || "Network error", type: "error" });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6 dark:bg-slate-900">
        <div className="text-center">
          <div className="animate-spin text-3xl mb-2">⚙️</div>
          <p className="text-sm text-slate-500">Loading AI & Language Settings...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 py-10 dark:bg-slate-900">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Navigation Breadcrumb */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm text-slate-500">
            <Link href={`/dashboard/${slug}`} className="hover:text-indigo-600 font-medium">
              Dashboard
            </Link>
            <span>/</span>
            <span className="text-slate-800 dark:text-slate-200 font-semibold">
              AI & Multilingual Settings
            </span>
          </div>
          <Link
            href="/dashboard/inbox"
            className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 dark:text-indigo-400"
          >
            ← Open Inbox
          </Link>
        </div>

        {/* Universal Multilingual Support Hero Banner */}
        <div className="rounded-2xl border border-indigo-200 bg-gradient-to-r from-indigo-500/10 via-purple-500/10 to-pink-500/10 p-6 dark:border-indigo-900">
          <div className="flex items-start gap-4">
            <div className="text-3xl">🇮🇳</div>
            <div className="space-y-1">
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                Universal Indian Language Support Active
                <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                  All 22 Languages Enabled
                </span>
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                InstaPilot automatically understands customer enquiries in all 22 Eighth Schedule Indian
                languages plus English, including code-mixed dialects and transliterated scripts
                (Hinglish, Tanglish, Manglish, Tenglish, Kanglish, Banglish, Marathlish). Customers
                receive replies in their spoken language without requiring you to whitelist customer
                languages.
              </p>
            </div>
          </div>
        </div>

        {message && (
          <div
            className={`p-4 rounded-xl text-sm font-medium ${
              message.type === "success"
                ? "bg-emerald-50 border border-emerald-200 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                : "bg-rose-50 border border-rose-200 text-rose-800 dark:bg-rose-950/40 dark:text-rose-300"
            }`}
          >
            {message.type === "success" ? "✓ " : "⚠️ "}
            {message.text}
          </div>
        )}

        {/* Settings Form */}
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Language Configurations Card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-950 space-y-6">
            <div className="border-b border-slate-100 pb-4 dark:border-slate-850">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Language Preferences
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Configure your seller communication language and dashboard navigation language.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Primary Business Language */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Primary Business Language
                </label>
                <select
                  value={settings?.language || "en"}
                  onChange={(e) =>
                    setSettings((prev) => (prev ? { ...prev, language: e.target.value } : null))
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  {languages.map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {lang.nativeName} ({lang.name}) {lang.isScheduled ? "• 🇮🇳" : ""}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-500 leading-tight">
                  Your primary communication language. Knowledge documents and seller inbox translations
                  default to this language.
                </p>
              </div>

              {/* App UI Language */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  App Interface Language
                </label>
                <select
                  value={settings?.appLanguage || "en"}
                  onChange={(e) =>
                    setSettings((prev) => (prev ? { ...prev, appLanguage: e.target.value } : null))
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  {languages.map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {lang.nativeName} ({lang.name})
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-500 leading-tight">
                  Language used for dashboard navigation and control labels.
                </p>
              </div>
            </div>
          </div>

          {/* AI Automation Behavior Card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-950 space-y-6">
            <div className="border-b border-slate-100 pb-4 dark:border-slate-850">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                AI Engine & Tone Controls
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Control response personality, approval workflows, and store guidelines.
              </p>
            </div>

            <div className="space-y-4">
              {/* Enable AI Toggle */}
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Enable AI Engine
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Activate AI assistance for message understanding and draft generation.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={settings?.isEnabled ?? true}
                  onChange={(e) =>
                    setSettings((prev) => (prev ? { ...prev, isEnabled: e.target.checked } : null))
                  }
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
              </div>

              {/* Auto Reply Toggle */}
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Direct Auto-Replies
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Send high-confidence AI replies directly to Instagram without manual approval.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={settings?.autoReplyEnabled ?? false}
                  onChange={(e) =>
                    setSettings((prev) =>
                      prev ? { ...prev, autoReplyEnabled: e.target.checked } : null
                    )
                  }
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
              </div>

              {/* Tone Selection */}
              <div className="space-y-1.5 pt-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Response Tone
                </label>
                <select
                  value={settings?.tone || "FRIENDLY"}
                  onChange={(e) =>
                    setSettings((prev) => (prev ? { ...prev, tone: e.target.value } : null))
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <option value="FRIENDLY">Friendly & Welcoming (Recommended for Instagram)</option>
                  <option value="PROFESSIONAL">Professional & Polite</option>
                  <option value="CASUAL">Casual & Conversational</option>
                  <option value="ENTHUSIASTIC">Enthusiastic & Energetic</option>
                  <option value="CONCISE">Concise & Direct</option>
                </select>
              </div>

              {/* Custom Instructions */}
              <div className="space-y-1.5 pt-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Custom Business Directives
                </label>
                <textarea
                  rows={4}
                  value={settings?.customInstructions || ""}
                  onChange={(e) =>
                    setSettings((prev) =>
                      prev ? { ...prev, customInstructions: e.target.value } : null
                    )
                  }
                  placeholder="e.g. Always greet with 'Vanakkam / Namaste'. Mention all sarees include stitched fall and unstitched blouse piece. No COD on orders above ₹5,000."
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 font-mono"
                />
                <p className="text-[11px] text-slate-500">
                  Special directives appended to the AI prompt. Entity preservation rules are enforced
                  automatically.
                </p>
              </div>
            </div>

            <div className="pt-4 flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-indigo-600 px-5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-50"
              >
                {saving ? "Saving Changes..." : "Save AI Settings"}
              </button>
            </div>
          </div>
        </form>

        {/* Workspace Multilingual Analytics Section */}
        {analytics && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-950 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4 dark:border-slate-850">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Customer Language Demographics
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Aggregated insights across {analytics.totalEnquiries} customer conversations
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-900/60">
                <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
                  Top Customer Language
                </span>
                <p className="text-2xl font-bold text-slate-900 dark:text-slate-100 mt-1">
                  {analytics.topLanguage}
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Primary customer enquiry language
                </p>
              </div>

              <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-900/60">
                <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
                  Transliterated & Code-Mixed
                </span>
                <p className="text-2xl font-bold text-purple-600 dark:text-purple-400 mt-1">
                  {analytics.codeMixedPercentage}%
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  DMs using Hinglish / Tanglish / etc.
                </p>
              </div>

              <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-900/60">
                <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
                  Language Coverage
                </span>
                <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">
                  {analytics.breakdown.length} Languages
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Encountered in this workspace
                </p>
              </div>
            </div>

            {/* Language Breakdown List */}
            <div className="space-y-2 pt-2">
              <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Detected Enquiry Breakdown
              </h4>
              <div className="divide-y divide-slate-100 dark:divide-slate-850">
                {analytics.breakdown.map((item) => (
                  <div key={item.languageCode} className="py-2.5 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {item.languageName} ({item.languageCode})
                      </span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                        {item.nativeName}
                      </span>
                    </div>
                    <div className="flex items-center gap-4">
                      <span className="text-slate-500">{item.count} enquiries ({item.aiHandledCount} AI, {item.humanHandoffCount} team)</span>
                      <span className="font-mono font-semibold text-indigo-600 dark:text-indigo-400">
                        {item.percentage}%
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Natural Language Insights */}
            {analytics.multilingualInsights.length > 0 && (
              <div className="rounded-xl bg-indigo-50/60 p-4 border border-indigo-100 dark:bg-indigo-950/30 dark:border-indigo-900/50 space-y-1">
                <span className="text-xs font-bold text-indigo-900 dark:text-indigo-300">
                  Multilingual Intelligence Insights:
                </span>
                <ul className="list-disc list-inside text-xs text-indigo-800 dark:text-indigo-300 space-y-0.5">
                  {analytics.multilingualInsights.map((insight: string, idx: number) => (
                    <li key={idx}>{insight}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
