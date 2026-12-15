import React from 'react';
import { CheckCircle2, Power, RotateCcw, ShieldCheck, X } from 'lucide-react';

interface ExitConfirmModalProps {
  open: boolean;
  exited: boolean;
  savingBeforeExit: boolean;
  hasActiveSession: boolean;
  onConfirmExit: () => Promise<void>;
  onCancel: () => void;
  onReturnToHome: () => void;
}

export const ExitConfirmModal: React.FC<ExitConfirmModalProps> = ({
  open,
  exited,
  savingBeforeExit,
  hasActiveSession,
  onConfirmExit,
  onCancel,
  onReturnToHome,
}) => {
  if (!open && !exited) return null;

  if (exited) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950 p-6">
        <div className="w-full max-w-md rounded-3xl bg-slate-900 border border-white/15 p-8 text-center space-y-5 shadow-2xl">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
            <CheckCircle2 className="w-7 h-7" />
          </div>
          <div className="space-y-2">
            <h1 className="font-display text-2xl font-extrabold text-white">
              Dream City Saved Safely
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              Your progress and worlds are preserved, and your account remains signed in for your next visit. You can safely close this browser tab.
            </p>
          </div>
          <button
            type="button"
            onClick={onReturnToHome}
            className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-display font-bold text-sm transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Return to Main Home Page</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4">
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/15 p-6 space-y-5 shadow-2xl text-slate-900 dark:text-slate-100">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-500/15 text-rose-500 flex items-center justify-center">
              <Power className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold">
                Exit Dream City?
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                All pending changes will finish saving before closing.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={savingBeforeExit}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
            aria-label="Cancel exit"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-white/10 p-3.5 text-xs space-y-1.5 text-slate-700 dark:text-slate-300">
          <div className="flex items-center gap-2 font-semibold text-emerald-600 dark:text-emerald-400">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>Your account and cities remain safe</span>
          </div>
          <p>
            {hasActiveSession
              ? 'Exiting does not log you out and does not delete any worlds or progress.'
              : 'Your local preview settings are preserved.'}
          </p>
        </div>

        <div className="flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={savingBeforeExit}
            className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void onConfirmExit()}
            disabled={savingBeforeExit}
            className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition-colors"
          >
            {savingBeforeExit ? 'Saving & Exiting...' : 'Confirm Exit'}
          </button>
        </div>
      </div>
    </div>
  );
};
