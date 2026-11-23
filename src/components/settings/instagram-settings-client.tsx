"use client";

import React, { useState, useEffect } from "react";

interface AccountData {
  id: string;
  instagramAccountId: string;
  pageId: string | null;
  username: string;
  displayName: string | null;
  status: "CONNECTED" | "DISCONNECTED" | "ACTION_REQUIRED" | "EXPIRED";
  tokenExpiresAt: string | null;
  grantedPermissions: string[];
  connectedAt: string;
}

export function InstagramSettingsClient({ slug }: { slug: string }) {
  const [accounts, setAccounts] = useState<AccountData[]>([]);
  const [isConfigured, setIsConfigured] = useState<boolean>(true);
  const [missingVariables, setMissingVariables] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [connecting, setConnecting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const fetchAccounts = async () => {
    try {
      const res = await fetch(`/api/workspaces/${slug}/instagram`);
      if (res.ok) {
        const data = await res.json();
        setAccounts(data.accounts || []);
        setIsConfigured(data.isConfigured);
        setMissingVariables(data.missingVariables || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let ignore = false;
    async function load() {
      try {
        const res = await fetch(`/api/workspaces/${slug}/instagram`);
        if (res.ok && !ignore) {
          const data = await res.json();
          setAccounts(data.accounts || []);
          setIsConfigured(data.isConfigured);
          setMissingVariables(data.missingVariables || []);
        }
      } catch (err) {
        console.error(err);
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }
    load();
    return () => {
      ignore = true;
    };
  }, [slug]);

  const handleConnect = async () => {
    setConnecting(true);
    setActionError(null);
    try {
      const res = await fetch(`/api/workspaces/${slug}/instagram`, {
        method: "POST",
      });
      const data = await res.json();
      if (data.authorizationUrl) {
        window.location.href = data.authorizationUrl;
      } else {
        setActionError(data.error || "Failed to start Instagram connection");
      }
    } catch (err) {
      setActionError((err as Error).message);
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnect = async (accountId: string) => {
    if (!confirm("Are you sure you want to disconnect this Instagram account?")) return;
    try {
      const res = await fetch(
        `/api/workspaces/${slug}/instagram/${accountId}/disconnect`,
        { method: "POST" }
      );
      if (res.ok) {
        fetchAccounts();
      }
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="max-w-4xl mx-auto p-6 space-y-6">
      <div className="flex items-center justify-between border-b border-slate-200 pb-4 dark:border-slate-800">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <span className="text-2xl">📸</span>
            Instagram Account Integration
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Connect your Instagram Professional (Business or Creator) account via Meta Login for Business.
          </p>
        </div>
      </div>

      {/* Meta App Configuration Notice */}
      {!isConfigured && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-900/50 dark:bg-amber-950/20">
          <div className="flex items-start gap-3">
            <span className="text-amber-600 mt-0.5 text-lg">⚠️</span>
            <div>
              <h3 className="text-sm font-semibold text-amber-800 dark:text-amber-300">
                Meta App Configuration Incomplete
              </h3>
              <p className="text-xs text-amber-700 dark:text-amber-400 mt-1">
                The server environment is missing the following Meta credentials:
              </p>
              <ul className="mt-2 list-disc list-inside text-xs font-mono text-amber-900 dark:text-amber-200">
                {missingVariables.map((v) => (
                  <li key={v}>{v}</li>
                ))}
              </ul>
              <p className="text-xs text-amber-700 dark:text-amber-400 mt-2">
                See <code className="font-mono">docs/instagram/meta-app-setup.md</code> for setup instructions.
              </p>
            </div>
          </div>
        </div>
      )}

      {actionError && (
        <div className="rounded-lg bg-red-50 p-3 text-xs text-red-700 border border-red-200">
          {actionError}
        </div>
      )}

      {/* Connected Accounts Card */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-950 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Connected Accounts
          </h2>
          <button
            onClick={handleConnect}
            disabled={connecting || !isConfigured}
            className="flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            <span>🔗</span>
            {connecting ? "Connecting..." : "Connect Instagram Account"}
          </button>
        </div>

        {loading ? (
          <p className="text-xs text-slate-500 py-4 text-center">Loading accounts...</p>
        ) : accounts.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-500 border border-dashed rounded-lg border-slate-200 dark:border-slate-800">
            No Instagram accounts connected yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {accounts.map((acc) => (
              <div key={acc.id} className="py-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-pink-100 text-pink-600 font-bold">
                    @
                  </div>
                  <div>
                    <h3 className="font-semibold text-xs text-slate-900 dark:text-slate-100">
                      @{acc.username}
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      ID: {acc.instagramAccountId} • Status:{" "}
                      <span
                        className={`font-semibold ${
                          acc.status === "CONNECTED"
                            ? "text-emerald-600"
                            : "text-rose-600"
                        }`}
                      >
                        {acc.status}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  {acc.status === "CONNECTED" ? (
                    <button
                      onClick={() => handleDisconnect(acc.id)}
                      className="flex items-center gap-1.5 text-xs text-rose-600 hover:text-rose-700 font-medium"
                    >
                      <span>🔌</span>
                      Disconnect
                    </button>
                  ) : (
                    <button
                      onClick={handleConnect}
                      className="flex items-center gap-1.5 text-xs text-indigo-600 hover:text-indigo-700 font-medium"
                    >
                      <span>🔄</span>
                      Reconnect
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Security & Token Vault Note */}
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900 flex items-start gap-3">
        <span className="text-emerald-600 mt-0.5 text-lg">🛡️</span>
        <div className="text-xs text-slate-600 dark:text-slate-400">
          <p className="font-semibold text-slate-800 dark:text-slate-200">
            Encrypted Token Vault
          </p>
          <p className="mt-1">
            Meta Page Access Tokens are encrypted with AES-256-GCM authenticated encryption before being saved. Tokens are never transmitted to the browser or stored in plaintext.
          </p>
        </div>
      </div>
    </div>
  );
}
