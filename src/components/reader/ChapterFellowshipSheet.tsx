"use client";

import { useEffect } from "react";
import { ArrowRight, BookOpen, Users, X } from "lucide-react";
import Avatar from "@/components/ui/Avatar";
import type { EnrichedVerseNote } from "@/components/reader/VerseNotesDrawer";
import {
  filterFellowshipNotes,
  formatFellowshipSourceLabel,
  formatVerseRangeShort,
  type FellowshipFilter,
} from "@/lib/bible/fellowship-margins";

interface CircleOption {
  id: string;
  name: string;
}

interface ChapterFellowshipSheetProps {
  book: string;
  chapter: number;
  fellowshipNotes: EnrichedVerseNote[];
  circles: CircleOption[];
  filter: FellowshipFilter;
  onFilterChange: (next: FellowshipFilter) => void;
  showMargins: boolean;
  onToggleMargins: () => void;
  onSelectNote: (note: EnrichedVerseNote) => void;
  onClose: () => void;
}

export default function ChapterFellowshipSheet({
  book,
  chapter,
  fellowshipNotes,
  circles,
  filter,
  onFilterChange,
  showMargins,
  onToggleMargins,
  onSelectNote,
  onClose,
}: ChapterFellowshipSheetProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const circleNameById = new Map(circles.map((c) => [c.id, c.name]));
  const filteredNotes = filterFellowshipNotes(fellowshipNotes, filter);

  const hasFriendsNotes = fellowshipNotes.some(
    (n) => n.visibility === "friends" || n.visibility === "friends_and_circles"
  );
  const relevantCircles = circles.filter(
    (c) =>
      (filter.kind === "circle" && filter.circleId === c.id) ||
      fellowshipNotes.some(
        (n) =>
          (n.visibility === "circles" ||
            n.visibility === "friends_and_circles") &&
          (n.target_circle_ids.includes(c.id) || n.circle_id === c.id)
      )
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-stretch sm:justify-end bg-black/30 backdrop-blur-[1px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Fellowship reflections in ${book} ${chapter}`}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md max-h-[85vh] sm:max-h-full sm:h-full bg-[#FAF9F6] rounded-t-3xl sm:rounded-none sm:border-l border-t sm:border-t-0 border-[#E6E1D6] shadow-xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-4 bg-white border-b border-[#E6E1D6] flex items-start justify-between gap-3">
          <div className="space-y-0.5">
            <span className="inline-flex items-center gap-1.5 text-[10.5px] uppercase tracking-wider text-[#B47B44] dark:text-[#D49B63] font-semibold">
              <BookOpen className="w-3 h-3" />
              Borrowed Bible
            </span>
            <h3 className="text-lg font-editorial font-semibold text-[#1F2937]">
              {book} {chapter} · Fellowship Notes
            </h3>
            <p className="text-xs text-[#6B7280]">
              Shared reflections from your Friends &amp; Circles
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close fellowship notes sheet"
            className="p-1.5 rounded-lg text-[#6B7280] hover:text-[#1F2937] hover:bg-[#F4F1EA] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Filter Chips & Margin Visibility Toggle */}
        <div className="px-5 py-3 bg-white border-b border-[#E6E1D6] space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-[#6B7280]">
              Filter by source
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={showMargins}
              onClick={onToggleMargins}
              className="inline-flex items-center gap-2 pl-2.5 pr-1.5 py-1 rounded-full bg-[#FAF9F6] border border-[#E6E1D6] text-[11px] font-medium text-[#6B7280] hover:text-[#1F2937] transition-colors cursor-pointer"
            >
              <span>Show on verses</span>
              <span
                aria-hidden="true"
                className={`relative inline-flex h-4 w-7 items-center rounded-full transition-colors ${
                  showMargins
                    ? "bg-[#B47B44] dark:bg-[#D49B63]"
                    : "bg-[#D6D1C6] dark:bg-[#3F3E39]"
                }`}
              >
                <span
                  className={`inline-block h-3 w-3 rounded-full bg-white dark:bg-[#FAF9F6] shadow-xs transition-transform ${
                    showMargins ? "translate-x-3.5" : "translate-x-0.5"
                  }`}
                />
              </span>
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => onFilterChange({ kind: "all" })}
              className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                filter.kind === "all"
                  ? "bg-[#B47B44] dark:bg-[#B8834E] text-white border-[#B47B44] dark:border-[#B8834E]"
                  : "bg-white text-[#6B7280] border-[#E6E1D6] hover:border-[#B47B44]/50"
              }`}
            >
              All ({fellowshipNotes.length})
            </button>

            {(hasFriendsNotes || filter.kind === "friends") && (
              <button
                type="button"
                onClick={() => onFilterChange({ kind: "friends" })}
                className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                  filter.kind === "friends"
                    ? "bg-[#B47B44] dark:bg-[#B8834E] text-white border-[#B47B44] dark:border-[#B8834E]"
                    : "bg-white text-[#6B7280] border-[#E6E1D6] hover:border-[#B47B44]/50"
                }`}
              >
                <Users className="w-3 h-3" />
                Friends
              </button>
            )}

            {relevantCircles.map((circle) => {
              const active =
                filter.kind === "circle" && filter.circleId === circle.id;
              return (
                <button
                  key={circle.id}
                  type="button"
                  onClick={() =>
                    onFilterChange({ kind: "circle", circleId: circle.id })
                  }
                  className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors cursor-pointer max-w-[180px] truncate ${
                    active
                      ? "bg-[#B47B44] dark:bg-[#B8834E] text-white border-[#B47B44] dark:border-[#B8834E]"
                      : "bg-white text-[#6B7280] border-[#E6E1D6] hover:border-[#B47B44]/50"
                  }`}
                >
                  {circle.name}
                </button>
              );
            })}
          </div>
        </div>

        {/* Reflections List */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-3">
          {filteredNotes.length === 0 ? (
            <div className="p-6 text-center rounded-2xl bg-white border border-[#E6E1D6] space-y-2.5">
              <p className="text-xs text-[#6B7280]">
                No fellowship notes match this filter in {book} {chapter}.
              </p>
              {filter.kind !== "all" && (
                <button
                  type="button"
                  onClick={() => onFilterChange({ kind: "all" })}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#FBF6EE] dark:bg-[#282118] text-[#9A6533] dark:text-[#D49B63] text-xs font-medium hover:opacity-85 cursor-pointer"
                >
                  Show all fellowship notes
                </button>
              )}
            </div>
          ) : (
            filteredNotes.map((note) => {
              const rangeLabel = formatVerseRangeShort(
                note.verse_start,
                note.verse_end
              );
              const sourceLabel = formatFellowshipSourceLabel(
                note,
                circleNameById
              );
              return (
                <button
                  key={note.id}
                  type="button"
                  onClick={() => onSelectNote(note)}
                  className="w-full text-left p-4 rounded-2xl bg-[var(--paper-card)] border border-[var(--paper-border)] border-l-2 border-l-[#B47B44] dark:border-l-[#D49B63] hover:bg-[#FBF6EE]/55 dark:hover:bg-[#282118] transition-colors space-y-2.5 shadow-2xs cursor-pointer group"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Avatar
                        name={note.author_name}
                        avatarUrl={note.author_avatar_url}
                        sizePx={26}
                        className="text-[10px] ring-1 ring-[#E3CFAF] dark:ring-[#5C462D]"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#1F2937] truncate">
                          {note.author_name}
                        </p>
                        <p className="text-[10.5px] text-[#6B7280] truncate">
                          {sourceLabel}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="px-2 py-0.5 rounded-full bg-[#FBF6EE] dark:bg-[#282118] text-[#9A6533] dark:text-[#D49B63] text-[10.5px] font-semibold">
                        {rangeLabel}
                      </span>
                      <span className="text-[10.5px] text-[#6B7280]">
                        {new Date(note.created_at).toLocaleDateString(
                          undefined,
                          { month: "short", day: "numeric" }
                        )}
                      </span>
                    </div>
                  </div>

                  <p className="font-editorial text-[15px] text-[#1F2937] whitespace-pre-wrap leading-relaxed line-clamp-4">
                    {note.content}
                  </p>

                  <div className="flex items-center justify-end text-[11px] font-medium text-[#9A6533] dark:text-[#D49B63] group-hover:translate-x-0.5 transition-transform">
                    <span>Read in context &amp; reflect</span>
                    <ArrowRight className="w-3 h-3 ml-1" />
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
