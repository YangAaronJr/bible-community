export type ReaderFontId =
  | "editorial"
  | "sans"
  | "classic"
  | "humanist"
  | "mono";

export interface ReaderFontOption {
  id: ReaderFontId;
  label: string;
  description: string;
  fontFamily: string;
}

export const READER_FONT_STORAGE_KEY = "selah_reader_font";
export const DEFAULT_READER_FONT: ReaderFontId = "editorial";

export const READER_TEXT_SCALE_STORAGE_KEY = "bible-community-reader-text-scale";
export const MIN_READER_TEXT_SCALE = 0.8;
export const MAX_READER_TEXT_SCALE = 1.5;
export const READER_TEXT_SCALE_STEP = 0.1;

export function clampReaderTextScale(value: number): number {
  if (!Number.isFinite(value)) return 1;
  const clamped = Math.min(
    MAX_READER_TEXT_SCALE,
    Math.max(MIN_READER_TEXT_SCALE, value)
  );
  return Math.round(clamped * 10) / 10;
}

export type ReaderLineSpacingId = "compact" | "cozy" | "airy";

export interface ReaderLineSpacingOption {
  id: ReaderLineSpacingId;
  label: string;
  lineHeight: number;
}

export const READER_LINE_SPACING_STORAGE_KEY = "selah_reader_line_spacing";
export const DEFAULT_READER_LINE_SPACING: ReaderLineSpacingId = "cozy";

export const READER_LINE_SPACING_OPTIONS: ReaderLineSpacingOption[] = [
  { id: "compact", label: "Compact", lineHeight: 1.45 },
  { id: "cozy", label: "Cozy", lineHeight: 1.65 },
  { id: "airy", label: "Airy", lineHeight: 1.9 },
];

const VALID_LINE_SPACING_IDS = new Set<string>(
  READER_LINE_SPACING_OPTIONS.map((o) => o.id)
);

export function isValidReaderLineSpacing(
  value: string | null | undefined
): value is ReaderLineSpacingId {
  return Boolean(value && VALID_LINE_SPACING_IDS.has(value));
}

export function getReaderLineSpacingOption(
  id: ReaderLineSpacingId | string | null | undefined
): ReaderLineSpacingOption {
  return (
    READER_LINE_SPACING_OPTIONS.find((o) => o.id === id) ??
    READER_LINE_SPACING_OPTIONS[1]
  );
}

export const READER_FONT_OPTIONS: ReaderFontOption[] = [
  {
    id: "editorial",
    label: "Newsreader",
    description: "Warm editorial book serif (Default)",
    fontFamily: 'var(--font-serif), Georgia, "Times New Roman", serif',
  },
  {
    id: "sans",
    label: "Inter",
    description: "Clean modern sans-serif",
    fontFamily: "var(--font-sans), system-ui, -apple-system, sans-serif",
  },
  {
    id: "classic",
    label: "Georgia",
    description: "Classic print Bible serif",
    fontFamily: 'Georgia, "Times New Roman", Times, serif',
  },
  {
    id: "humanist",
    label: "System",
    description: "Native device sans-serif",
    fontFamily:
      'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  },
  {
    id: "mono",
    label: "Typewriter",
    description: "Structured study monospace",
    fontFamily:
      'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace',
  },
];

const VALID_FONT_IDS = new Set<string>(READER_FONT_OPTIONS.map((f) => f.id));

export function isValidReaderFont(
  value: string | null | undefined
): value is ReaderFontId {
  return Boolean(value && VALID_FONT_IDS.has(value));
}

export function getReaderFontOption(
  id: ReaderFontId | string | null | undefined
): ReaderFontOption {
  return (
    READER_FONT_OPTIONS.find((f) => f.id === id) ?? READER_FONT_OPTIONS[0]
  );
}
