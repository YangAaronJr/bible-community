"use client";

import Avatar from "@/components/ui/Avatar";
import type { EnrichedVerseNote } from "@/components/reader/VerseNotesDrawer";
import { getUniqueAuthors } from "@/lib/bible/fellowship-margins";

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
  const { authors } = getUniqueAuthors(notes, 3);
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
      <span>{notes.length}</span>
    </button>
  );
}
