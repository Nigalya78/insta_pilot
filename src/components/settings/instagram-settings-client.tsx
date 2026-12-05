"use client";

import React, { useState, useEffect } from "react";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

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
  const [confirmDisconnectId, setConfirmDisconnectId] = useState<string | null>(null);
  const [disconnecting, setDisconnecting] = useState(false);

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

  const handleDisconnect = (accountId: string) => {
    setConfirmDisconnectId(accountId);
  };

  const confirmDisconnect = async () => {
    if (!confirmDisconnectId) return;
    setDisconnecting(true);
    try {
      const res = await fetch(
        `/api/workspaces/${slug}/instagram/${confirmDisconnectId}/disconnect`,
        { method: "POST" }
      );
      if (res.ok) {
        fetchAccounts();
        setConfirmDisconnectId(null);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setDisconnecting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto p-6 space-y-6">
      <div className="flex items-center justify-between border-b border-[var(--ip-border)] pb-4 dark:border-[var(--ip-border)]">
        <div>
          <h1 className="text-xl font-bold text-[var(--ip-text)] dark:text-[var(--ip-text)] flex items-center gap-2">
            <svg className="w-6 h-6 text-[#833AB4]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><rect x="2" y="2" width="20" height="20" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="1" /></svg>
            Instagram Account Integration
          </h1>
          <p className="text-xs text-[var(--ip-text-secondary)] mt-1">
            Connect your Instagram Professional (Business or Creator) account via Meta Login for Business.
          </p>
        </div>
      </div>

      {/* Meta App Configuration Notice */}
      {!isConfigured && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-900/50 dark:bg-amber-950/20">
          <div className="flex items-start gap-3">
            <svg className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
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
      <div className="rounded-xl border border-[var(--ip-border)] bg-[var(--ip-surface)] p-6 shadow-sm dark:border-[var(--ip-border)] dark:bg-[var(--ip-surface)] space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-[var(--ip-text)] dark:text-[var(--ip-text)]">
            Connected Accounts
          </h2>
          <button
            onClick={handleConnect}
            disabled={connecting || !isConfigured}
            className="flex items-center gap-2 rounded-lg bg-[#833AB4] px-4 py-2 text-xs font-semibold text-white hover:bg-[#712F9D] disabled:opacity-50"
          >
            
            {connecting ? "Connecting..." : "Connect Instagram Account"}
          </button>
        </div>

        {loading ? (
          <p className="text-xs text-[var(--ip-text-secondary)] py-4 text-center">Loading accounts...</p>
        ) : accounts.length === 0 ? (
          <div className="py-8 text-center text-xs text-[var(--ip-text-secondary)] border border-dashed rounded-lg border-[var(--ip-border)] dark:border-[var(--ip-border)]">
            No Instagram accounts connected yet.
          </div>
        ) : (
          <div className="divide-y divide-[var(--ip-divider)] dark:divide-[var(--ip-divider)]">
            {accounts.map((acc) => (
              <div key={acc.id} className="py-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-pink-100 text-pink-600 font-bold">
                    @
                  </div>
                  <div>
                    <h3 className="font-semibold text-xs text-[var(--ip-text)] dark:text-[var(--ip-text)]">
                      @{acc.username}
                    </h3>
                    <p className="text-[11px] text-[var(--ip-text-secondary)]">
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
                      
                      Disconnect
                    </button>
                  ) : (
                    <button
                      onClick={handleConnect}
                      className="flex items-center gap-1.5 text-xs text-[#833AB4] hover:text-[#833AB4] font-medium"
                    >
                      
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
      <div className="rounded-xl border border-[var(--ip-border)] bg-[var(--ip-bg-secondary)] p-4 flex items-start gap-3">
        <svg className="h-5 w-5 shrink-0 text-[#833AB4] dark:text-[#D8B4FE] mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
        </svg>
        <div className="text-xs text-[var(--ip-text-secondary)] dark:text-[var(--ip-text-muted)]">
          <p className="font-semibold text-[var(--ip-text)] dark:text-[var(--ip-text)]">
            Encrypted Token Vault &amp; Meta Permissions
          </p>
          <p className="mt-1">
            Meta Page Access Tokens are encrypted with AES-256-GCM authenticated encryption before being saved. InstaPilot only requests permissions required to read incoming Instagram DMs, send replies, and sync your connected business profile.
          </p>
        </div>
      </div>

      <ConfirmDialog
        isOpen={Boolean(confirmDisconnectId)}
        title="Disconnect Instagram Account"
        description="Are you sure you want to disconnect this Instagram account from your workspace?"
        note="Automated AI DM replies and incoming message sync for this account will pause immediately until you reconnect."
        confirmLabel="Disconnect Account"
        variant="warning"
        loading={disconnecting}
        onConfirm={confirmDisconnect}
        onClose={() => setConfirmDisconnectId(null)}
      />
    </div>
  );
}
