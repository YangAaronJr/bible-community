"use client";

import { useEffect } from "react";
import { BookOpen, Check, Loader2, RotateCcw, X } from "lucide-react";

export interface SwitchPlanModalProps {
  open: boolean;
  planTitle: string;
  overlapCount: number;
  totalChapters: number;
  saving?: boolean;
  onKeepFinished: () => void | Promise<void>;
  onStartFresh: () => void | Promise<void>;
  onCancel: () => void;
}

export default function SwitchPlanModal({
  open,
  planTitle,
  overlapCount,
  totalChapters,
  saving = false,
  onKeepFinished,
  onStartFresh,
  onCancel,
}: SwitchPlanModalProps) {
  useEffect(() => {
    if (!open) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !saving) {
        onCancel();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, saving, onCancel]);

  if (!open) return null;

  const chapterWord = totalChapters === 1 ? "chapter" : "chapters";

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="switch-plan-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onCancel();
      }}
    >
      <div className="w-full sm:max-w-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E6E1D6] dark:border-[#2C2C28] rounded-t-2xl sm:rounded-2xl shadow-xl overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-[#E6E1D6] dark:border-[#2C2C28] bg-white dark:bg-[#1C1C1A]">
          <div className="flex items-start gap-2.5 min-w-0">
            <span className="mt-0.5 w-8 h-8 rounded-xl bg-[#EBF1EE] dark:bg-[#202923] text-[#4A6B5D] dark:text-[#7C9A82] flex items-center justify-center shrink-0">
              <BookOpen className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#4A6B5D] dark:text-[#7C9A82]">
                Switch Reading Plan
              </p>
              <h2
                id="switch-plan-modal-title"
                className="font-editorial text-lg font-semibold text-[#1F2937] dark:text-[#F3F2EE]"
              >
                Keep finished chapters?
              </h2>
            </div>
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={onCancel}
            aria-label="Close"
            className="p-2 rounded-lg text-[#6B7280] hover:text-[#1F2937] dark:text-[#A1A19A] dark:hover:text-[#F3F2EE] hover:bg-[#F4F1EA] dark:hover:bg-[#242422] disabled:opacity-40 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="px-5 py-4 space-y-3">
          <p className="text-sm text-[#1F2937] dark:text-[#F3F2EE] leading-relaxed">
            You&apos;ve already finished{" "}
            <span className="font-semibold text-[#4A6B5D] dark:text-[#7C9A82] tabular-nums">
              {overlapCount} of {totalChapters}
            </span>{" "}
            {chapterWord} in{" "}
            <span className="font-semibold">&ldquo;{planTitle}&rdquo;</span>.
            Would you like to keep them marked as finished?
          </p>
          <p className="text-xs text-[#6B7280] dark:text-[#A1A19A] leading-relaxed">
            Your lifetime Journey totals are always kept intact either way.
          </p>
        </div>

        {/* Actions */}
        <div className="px-5 py-4 border-t border-[#E6E1D6] dark:border-[#2C2C28] bg-white dark:bg-[#1C1C1A] flex flex-col gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={() => void onKeepFinished()}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#4A6B5D] hover:bg-[#3D5A4E] dark:bg-[#63826A] dark:hover:bg-[#7C9A82] disabled:opacity-50 text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            {saving ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Check className="w-3.5 h-3.5" />
            )}
            <span>Keep finished chapters</span>
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={() => void onStartFresh()}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-[#E6E1D6] dark:border-[#2C2C28] bg-[#FAF9F6] dark:bg-[#141413] hover:bg-[#F4F1EA] dark:hover:bg-[#242422] disabled:opacity-50 text-[#1F2937] dark:text-[#F3F2EE] text-xs font-semibold transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5 text-[#4A6B5D] dark:text-[#7C9A82]" />
            <span>Start fresh (0%)</span>
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={onCancel}
            className="w-full py-1.5 text-xs font-medium text-[#6B7280] dark:text-[#A1A19A] hover:text-[#1F2937] dark:hover:text-[#F3F2EE] disabled:opacity-40 transition-colors cursor-pointer"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
