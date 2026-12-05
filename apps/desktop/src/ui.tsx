import { AlertCircle, CheckCircle2, Inbox, LoaderCircle, X } from "lucide-react";
import { ReactNode, useEffect } from "react";

export function LoadingState({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-16 text-surface-500 dark:text-surface-400">
      <LoaderCircle className="animate-spin text-brand-500" size={28} />
      <p className="text-sm font-medium">{label}</p>
    </div>
  );
}

export function ErrorState({ message, retry }: { message: string; retry?: () => void }) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
      <AlertCircle size={20} className="mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1">
        <strong className="block text-sm font-semibold">Unable to load this area</strong>
        <p className="mt-0.5 text-sm">{message}</p>
        {retry && (
          <button
            onClick={retry}
            className="mt-2 rounded-lg border border-red-300 px-3 py-1.5 text-xs font-semibold text-red-700 transition-colors hover:bg-red-100 dark:border-red-800 dark:text-red-300 dark:hover:bg-red-900/40 cursor-pointer"
          >
            Try again
          </button>
        )}
      </div>
    </div>
  );
}

export function EmptyState({ title, detail, icon }: { title: string; detail: string; icon?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-14 text-center">
      <div className="text-surface-400 dark:text-surface-500">{icon ?? <Inbox size={36} />}</div>
      <h3 className="text-base font-semibold text-surface-800 dark:text-surface-100">{title}</h3>
      <p className="max-w-sm text-sm text-surface-500 dark:text-surface-400">{detail}</p>
    </div>
  );
}

export function Toast({ message, dismiss }: { message: string; dismiss: () => void }) {
  useEffect(() => {
    const timer = window.setTimeout(dismiss, 5000);
    return () => window.clearTimeout(timer);
  }, [dismiss]);
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-6 right-6 z-50 flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-white px-4 py-3 text-sm font-medium text-slate-800 shadow-floating dark:border-emerald-900/60 dark:bg-slate-900 dark:text-slate-100"
    >
      <CheckCircle2 size={18} className="shrink-0 text-emerald-500" />
      <span>{message}</span>
      <button
        aria-label="Dismiss notification"
        onClick={dismiss}
        className="ml-1 rounded-md p-0.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 cursor-pointer"
      >
        <X size={16} />
      </button>
    </div>
  );
}
