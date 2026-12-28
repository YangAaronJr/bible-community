"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Clock, Loader2, Sparkles, X } from "lucide-react";
import { isPrayerExpired } from "@/lib/circle/prayer-timeline";
import {
  safeGetStorageItem,
  safeSetStorageItem,
} from "@/lib/storage/safe-storage";
import { createClient } from "@/lib/supabase/client";

export interface ConcludedPrayerCandidate {
  id: string;
  user_id: string;
  content: string;
  is_answered: boolean;
  expires_at: string | null;
}

interface ConcludedPrayerPromptProps {
  prayers: ReadonlyArray<ConcludedPrayerCandidate>;
  currentUserId: string;
  onUpdated?: () => void;
}

function dismissKey(prayerId: string): string {
  return `dismissed_concluded_prayer_${prayerId}`;
}

export default function ConcludedPrayerPrompt({
  prayers,
  currentUserId,
  onUpdated,
}: ConcludedPrayerPromptProps) {
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(() => {
    const set = new Set<string>();
    for (const p of prayers) {
      if (safeGetStorageItem(dismissKey(p.id)) === "1") {
        set.add(p.id);
      }
    }
    return set;
  });
  const [activePrayer, setActivePrayer] =
    useState<ConcludedPrayerCandidate | null>(null);
  const [praiseNote, setPraiseNote] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const pendingPrayers = prayers.filter(
    (p) =>
      p.user_id === currentUserId &&
      !p.is_answered &&
      isPrayerExpired(p.expires_at, p.is_answered) &&
      !dismissedIds.has(p.id) &&
      safeGetStorageItem(dismissKey(p.id)) !== "1"
  );

  const current = pendingPrayers[0] ?? null;

  useEffect(() => {
    if (!activePrayer) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busyId) {
        setActivePrayer(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activePrayer, busyId]);

  const handleDismiss = useCallback((prayerId: string) => {
    safeSetStorageItem(dismissKey(prayerId), "1");
    setDismissedIds((prev) => new Set(prev).add(prayerId));
  }, []);

  async function handleKeepOpen(prayer: ConcludedPrayerCandidate) {
    if (busyId) return;
    setBusyId(prayer.id);
    setError(null);
    const nextExpires = new Date(
      Date.now() + 7 * 24 * 60 * 60 * 1000
    ).toISOString();
    const supabase = createClient();
    const { error: updErr } = await supabase
      .from("prayer_requests")
      .update({ expires_at: nextExpires })
      .eq("id", prayer.id)
      .eq("user_id", currentUserId);

    setBusyId(null);
    if (updErr) {
      setError("Could not extend prayer window. Please try again.");
      return;
    }
    onUpdated?.();
  }

  async function handleSubmitPraise(e: React.FormEvent) {
    e.preventDefault();
    if (!activePrayer || busyId) return;
    setBusyId(activePrayer.id);
    setError(null);

    const supabase = createClient();
    const trimmed = praiseNote.trim();

    const { error: ansErr } = await supabase
      .from("prayer_requests")
      .update({ is_answered: true })
      .eq("id", activePrayer.id)
      .eq("user_id", currentUserId);

    if (ansErr) {
      setError(ansErr.message || "Could not mark prayer as answered.");
      setBusyId(null);
      return;
    }

    if (trimmed) {
      await supabase.from("prayer_updates").insert({
        prayer_id: activePrayer.id,
        user_id: currentUserId,
        kind: "answered",
        content: trimmed,
      });
    }

    setBusyId(null);
    setPraiseNote("");
    setActivePrayer(null);
    onUpdated?.();
  }

  if (!current && !activePrayer) return null;

  return (
    <>
      {current && (
        <section className="bg-[#FBF4E4]/75 dark:bg-[#292318] border border-[#EBD8B0] dark:border-[#433722] rounded-2xl p-4 space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#9A6B1F] dark:text-[#E2B354]">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Prayer Check-In</span>
            </div>
            <button
              type="button"
              onClick={() => handleDismiss(current.id)}
              aria-label="Dismiss prayer check-in"
              className="text-[#6B7280] dark:text-[#A1A19A] hover:text-[#1F2937] dark:hover:text-[#F3F2EE] p-0.5 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-1">
            <p className="font-editorial text-base font-medium text-[#1F2937] dark:text-[#F3F2EE] leading-snug">
              Your prayer window concluded — how did things go?
            </p>
            <p className="text-xs text-[#6B7280] dark:text-[#A1A19A] line-clamp-2 italic">
              &ldquo;{current.content}&rdquo;
            </p>
          </div>

          {error && !activePrayer && (
            <p className="text-[11px] text-red-700 dark:text-red-300">{error}</p>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <button
              type="button"
              disabled={busyId === current.id}
              onClick={() => {
                setError(null);
                setPraiseNote("");
                setActivePrayer(current);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#4A6B5D] hover:bg-[#3D5A4E] dark:bg-[#63826A] dark:hover:bg-[#7C9A82] text-white text-xs font-medium transition-colors cursor-pointer disabled:opacity-60"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Share Praise &amp; Add Stone</span>
            </button>

            <button
              type="button"
              disabled={busyId === current.id}
              onClick={() => void handleKeepOpen(current)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white dark:bg-[#1C1C1A] border border-[#E6E1D6] dark:border-[#2C2C28] text-xs font-medium text-[#1F2937] dark:text-[#F3F2EE] hover:bg-[#F4F1EA] dark:hover:bg-[#252522] transition-colors cursor-pointer disabled:opacity-60"
            >
              {busyId === current.id ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <Clock className="w-3 h-3 text-[#6B7280]" />
              )}
              <span>Keep Open (+7d)</span>
            </button>
          </div>
        </section>
      )}

      {/* Praise Note Popup */}
      {activePrayer && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Share how God answered"
          onClick={(e) => {
            if (e.target === e.currentTarget && !busyId) {
              setActivePrayer(null);
            }
          }}
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[1px] flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleSubmitPraise}
            className="w-full max-w-md bg-white dark:bg-[#1C1C1A] border border-[#E6E1D6] dark:border-[#2C2C28] rounded-2xl p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[#4A6B5D] dark:text-[#7C9A82]">
                  Stones of Remembrance
                </span>
                <h3 className="font-editorial text-lg font-medium text-[#1F2937] dark:text-[#F3F2EE]">
                  Mark Answered &amp; Share Praise
                </h3>
              </div>
              <button
                type="button"
                disabled={Boolean(busyId)}
                onClick={() => setActivePrayer(null)}
                aria-label="Close"
                className="w-7 h-7 rounded-full bg-[#F4F1EA] dark:bg-[#262623] text-[#6B7280] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl p-3 bg-[#FAF9F6] dark:bg-[#141413] border border-[#E6E1D6] dark:border-[#2C2C28] text-xs text-[#6B7280] dark:text-[#A1A19A]">
              <span className="block text-[10px] font-semibold uppercase tracking-wider mb-1">
                Original Request
              </span>
              <p className="text-[#1F2937] dark:text-[#E5E4DF] leading-relaxed">
                {activePrayer.content}
              </p>
            </div>

            {error && (
              <p className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 rounded-xl px-3 py-2">
                {error}
              </p>
            )}

            <label className="block space-y-1">
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#A1A19A]">
                Praise Note (optional)
              </span>
              <textarea
                rows={3}
                maxLength={600}
                value={praiseNote}
                onChange={(e) => setPraiseNote(e.target.value)}
                placeholder="Share a quick note of thanks or how God showed up — this will be saved as a stone for your circle."
                className="w-full px-3 py-2 rounded-xl border border-[#E6E1D6] dark:border-[#2C2C28] bg-[#FAF9F6] dark:bg-[#141413] text-xs text-[#1F2937] dark:text-[#F3F2EE] resize-none"
              />
            </label>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={Boolean(busyId)}
                onClick={() => setActivePrayer(null)}
                className="px-3.5 py-2 rounded-xl border border-[#E6E1D6] dark:border-[#2C2C28] text-xs font-medium text-[#1F2937] dark:text-[#F3F2EE] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={Boolean(busyId)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#4A6B5D] hover:bg-[#3D5A4E] dark:bg-[#63826A] dark:hover:bg-[#7C9A82] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {busyId && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{busyId ? "Saving..." : "Mark Answered"}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
