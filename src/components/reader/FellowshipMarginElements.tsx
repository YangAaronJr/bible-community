"use client";

import Avatar from "@/components/ui/Avatar";
import type { EnrichedVerseNote } from "@/components/reader/VerseNotesDrawer";
import {
  formatFellowshipSourceLabel,
  formatVerseRangeShort,
  getUniqueAuthors,
} from "@/lib/bible/fellowship-margins";

interface FellowshipAvatarPillProps {
  notes: EnrichedVerseNote[];
  ariaLabel: string;
  onClick: (e: React.MouseEvent<HTMLButtonElement>) => void;
  className?: string;
}

/**
 * Compact warm ochre pill showing up to 3 overlapping author avatars for fellowship notes on a verse/range.
 */
export function FellowshipAvatarPill({
  notes,
  ariaLabel,
  onClick,
  className = "",
}: FellowshipAvatarPillProps) {
  const { authors, overflowCount } = getUniqueAuthors(notes, 3);
  if (authors.length === 0) return null;

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      className={`inline-flex items-center gap-1 ml-1.5 pl-1 pr-2 py-0.5 rounded-full bg-[#FBF6EE] dark:bg-[#282118] border border-[#E3CFAF] dark:border-[#5C462D] text-[#9A6533] dark:text-[#D49B63] font-sans text-[10.5px] font-semibold align-middle hover:opacity-85 transition-opacity cursor-pointer ${className}`.trim()}
    >
      <span className="inline-flex items-center -space-x-1.5">
        {authors.map((author) => (
          <Avatar
            key={author.userId}
            name={author.name}
            avatarUrl={author.avatarUrl}
            sizePx={16}
            className="text-[8px] ring-1 ring-[#FAF9F6] dark:ring-[#1C1C1A]"
          />
        ))}
      </span>
      <span>
        {overflowCount > 0 ? `+${overflowCount}` : notes.length}
      </span>
    </button>
  );
}

interface DesktopMarginCardProps {
  notes: EnrichedVerseNote[];
  circleNameById: Map<string, string>;
  onOpen: () => void;
}

/**
 * Wide-screen (lg+) verse-aligned side margin card styled like a handwritten note in a borrowed paper Bible.
 */
export function DesktopMarginCard({
  notes,
  circleNameById,
  onOpen,
}: DesktopMarginCardProps) {
  if (notes.length === 0) return null;

  const primary = notes[0];
  const extraCount = notes.length - 1;
  const sourceLabel = formatFellowshipSourceLabel(primary, circleNameById);
  const rangeLabel = formatVerseRangeShort(
    primary.verse_start,
    primary.verse_end
  );

  return (
    <button
      type="button"
      onClick={onOpen}
      className="w-full text-left p-3 rounded-xl bg-[#FBF6EE]/75 dark:bg-[#241E17] border border-[#E8D9BE] dark:border-[#4A3A26] hover:border-[#B47B44]/60 dark:hover:border-[#D49B63]/60 transition-colors space-y-1.5 cursor-pointer group font-sans"
    >
      <div className="flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <Avatar
            name={primary.author_name}
            avatarUrl={primary.author_avatar_url}
            sizePx={20}
            className="text-[9px] ring-1 ring-[#E3CFAF] dark:ring-[#5C462D]"
          />
          <span className="text-[11px] font-semibold text-[#1F2937] truncate">
            {primary.author_name}
          </span>
        </div>
        <span className="text-[10px] font-medium text-[#9A6533] dark:text-[#D49B63] shrink-0">
          {rangeLabel}
        </span>
      </div>

      <p className="font-editorial text-[13px] leading-snug text-[#374151] dark:text-[#D6D3CD] line-clamp-3 whitespace-pre-wrap">
        {primary.content}
      </p>

      <div className="flex items-center justify-between gap-2 text-[10px] text-[#6B7280] pt-0.5">
        <span className="truncate">{sourceLabel}</span>
        {extraCount > 0 ? (
          <span className="font-semibold text-[#9A6533] dark:text-[#D49B63] shrink-0">
            +{extraCount} more
          </span>
        ) : (
          <span className="text-[#9A6533] dark:text-[#D49B63] opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
            Open →
          </span>
        )}
      </div>
    </button>
  );
}
