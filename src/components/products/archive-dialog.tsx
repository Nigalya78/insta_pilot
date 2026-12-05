"use client";

interface ArchiveDialogProps {
  isOpen: boolean;
  productName: string;
  isArchiving: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

export function ArchiveDialog({
  isOpen,
  productName,
  isArchiving,
  onConfirm,
  onClose,
}: ArchiveDialogProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-xs transition-opacity"
        onClick={!isArchiving ? onClose : undefined}
      />

      <div className="flex min-h-full items-center justify-center p-4 text-center sm:p-0">
        <div className="relative transform overflow-hidden rounded-2xl bg-[var(--ip-surface)] text-left shadow-xl transition-all sm:my-8 sm:w-full sm:max-w-lg border border-[var(--ip-border)]">
          <div className="bg-[var(--ip-surface)] p-6 sm:p-7">
            <div className="sm:flex sm:items-start">
              <div className="mx-auto flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-rose-100 sm:mx-0 sm:h-10 sm:w-10 text-rose-600">
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
              </div>

              <div className="mt-3 text-center sm:mt-0 sm:ml-4 sm:text-left">
                <h3 className="text-lg font-semibold leading-6 text-[var(--ip-text)]">
                  Archive Product
                </h3>
                <div className="mt-2 text-sm text-[var(--ip-text-secondary)] space-y-2">
                  <p>
                    Are you sure you want to archive{" "}
                    <strong className="text-[var(--ip-text)] font-semibold">
                      &quot;{productName}&quot;
                    </strong>
                    ?
                  </p>
                  <p className="text-xs bg-amber-50 p-2.5 rounded-lg border border-amber-200 text-amber-800 dark:bg-amber-950/40 dark:border-amber-800/60 dark:text-amber-300">
                    Archived products will no longer be visible to buyers on your Instagram store or active catalogue. You can restore or review them anytime by filtering for archived items.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-[var(--ip-bg-secondary)] px-6 py-4 sm:flex sm:flex-row-reverse sm:px-6 gap-2 border-t border-[var(--ip-divider)]">
            <button
              type="button"
              disabled={isArchiving}
              onClick={onConfirm}
              className="inline-flex w-full justify-center rounded-lg bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-rose-700 sm:w-auto disabled:opacity-50 transition"
            >
              {isArchiving ? (
                <span className="flex items-center">
                  <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                  </svg>
                  Archiving...
                </span>
              ) : (
                "Archive Product"
              )}
            </button>
            <button
              type="button"
              disabled={isArchiving}
              onClick={onClose}
              className="mt-3 inline-flex w-full justify-center rounded-lg bg-[var(--ip-surface)] px-4 py-2.5 text-sm font-semibold text-[var(--ip-text-secondary)] shadow-xs ring-1 ring-inset ring-slate-300 hover:bg-[var(--ip-bg-secondary)] sm:mt-0 sm:w-auto transition"
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

