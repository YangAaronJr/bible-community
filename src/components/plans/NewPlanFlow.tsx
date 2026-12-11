"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Loader2,
  MoreHorizontal,
  Sparkles,
  X,
} from "lucide-react";
import {
  BIBLE_BOOKS,
  BOOK_GROUP_PRESETS,
  MAX_CHAPTERS_PER_DAY,
  MIN_CHAPTERS_PER_DAY,
  READING_PLAN_PRESETS,
  WEEKDAYS,
  clampChaptersPerDay,
  formatPlanDurationSummary,
  type ReadingPlanPreset,
} from "@/lib/plans/reading-plans";

export interface NewPlanResult {
  kind: "preset" | "custom";
  presetId?: "nt-90" | "gospels-psalms";
  title: string;
  books: string[];
  chaptersPerDay: number;
  restDays: number[];
  countPreviouslyRead?: boolean;
}

interface NewPlanFlowProps {
  open: boolean;
  mode: "personal" | "circle";
  saving?: boolean;
  initialPresetId?: "nt-90" | "gospels-psalms";
  onClose: () => void;
  onComplete: (result: NewPlanResult) => Promise<void> | void;
}

const CANONICAL_ORDER = new Map(BIBLE_BOOKS.map((b, i) => [b.name, i]));

function sortBooksCanonical(names: Iterable<string>): string[] {
  return Array.from(new Set(names)).sort(
    (a, b) => (CANONICAL_ORDER.get(a) ?? 999) - (CANONICAL_ORDER.get(b) ?? 999)
  );
}

export default function NewPlanFlow(props: NewPlanFlowProps) {
  if (!props.open) return null;
  return (
    <NewPlanFlowInner
      key={props.initialPresetId ?? "nt-90"}
      {...props}
    />
  );
}

function NewPlanFlowInner({
  mode,
  saving = false,
  initialPresetId = "nt-90",
  onClose,
  onComplete,
}: NewPlanFlowProps) {
  const [step, setStep] = useState<1 | 2>(1);
  const [tab, setTab] = useState<"presets" | "custom">("presets");
  const [selectedPresetId, setSelectedPresetId] = useState<
    "nt-90" | "gospels-psalms"
  >(initialPresetId);
  const [expandedPresetIds, setExpandedPresetIds] = useState<Set<string>>(
    () => new Set()
  );

  const [customTitle, setCustomTitle] = useState("");
  const [testamentFilter, setTestamentFilter] = useState<"NT" | "OT">("NT");
  const [selectedBooks, setSelectedBooks] = useState<string[]>(["John"]);

  const [chaptersPerDay, setChaptersPerDay] = useState<number>(2);
  const [isCustomPace, setIsCustomPace] = useState(false);
  const [customPaceInput, setCustomPaceInput] = useState("6");
  const [restDays, setRestDays] = useState<number[]>([]);
  const [countPreviouslyRead, setCountPreviouslyRead] = useState(false);

  const [testamentMenuOpen, setTestamentMenuOpen] = useState(false);
  const [groupMenuOpen, setGroupMenuOpen] = useState(false);
  const [bookMenuOpen, setBookMenuOpen] = useState(false);
  const [restDropdownOpen, setRestDropdownOpen] = useState(false);
  const testamentMenuRef = useRef<HTMLDivElement>(null);
  const groupMenuRef = useRef<HTMLDivElement>(null);
  const bookMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!testamentMenuOpen && !groupMenuOpen && !bookMenuOpen) return;
    function handleOutside(e: MouseEvent) {
      const target = e.target as Node;
      if (
        testamentMenuRef.current &&
        !testamentMenuRef.current.contains(target)
      ) {
        setTestamentMenuOpen(false);
      }
      if (groupMenuRef.current && !groupMenuRef.current.contains(target)) {
        setGroupMenuOpen(false);
      }
      if (bookMenuRef.current && !bookMenuRef.current.contains(target)) {
        setBookMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [testamentMenuOpen, groupMenuOpen, bookMenuOpen]);

  function togglePresetDescription(presetId: string) {
    setExpandedPresetIds((prev) => {
      const next = new Set(prev);
      if (next.has(presetId)) {
        next.delete(presetId);
      } else {
        next.add(presetId);
      }
      return next;
    });
  }

  const selectedPreset: ReadingPlanPreset = useMemo(
    () =>
      READING_PLAN_PRESETS.find((p) => p.id === selectedPresetId) ||
      READING_PLAN_PRESETS[0],
    [selectedPresetId]
  );

  const totalCustomChapters = useMemo(() => {
    return selectedBooks.reduce((sum, name) => {
      const found = BIBLE_BOOKS.find((b) => b.name === name);
      return sum + (found ? found.chapters : 0);
    }, 0);
  }, [selectedBooks]);

  const filteredBooks = useMemo(
    () => BIBLE_BOOKS.filter((b) => b.testament === testamentFilter),
    [testamentFilter]
  );

  function toggleBook(bookName: string) {
    setSelectedBooks((prev) =>
      prev.includes(bookName)
        ? prev.filter((b) => b !== bookName)
        : sortBooksCanonical([...prev, bookName])
    );
  }

  function toggleBookGroup(groupBooks: string[]) {
    const allSelected = groupBooks.every((name) =>
      selectedBooks.includes(name)
    );
    if (allSelected) {
      setSelectedBooks((prev) =>
        prev.filter((name) => !groupBooks.includes(name))
      );
    } else {
      setSelectedBooks((prev) => sortBooksCanonical([...prev, ...groupBooks]));
    }
  }

  function toggleVisibleTestament() {
    const visibleNames = filteredBooks.map((b) => b.name);
    const allSelected = visibleNames.every((n) => selectedBooks.includes(n));
    if (allSelected) {
      setSelectedBooks((prev) => prev.filter((n) => !visibleNames.includes(n)));
    } else {
      setSelectedBooks((prev) => sortBooksCanonical([...prev, ...visibleNames]));
    }
    setBookMenuOpen(false);
  }

  function toggleRestDay(day: number) {
    setRestDays((prev) => {
      if (prev.includes(day)) return prev.filter((d) => d !== day);
      if (prev.length >= 6) return prev;
      return [...prev, day];
    });
  }

  function handlePresetSelect(preset: ReadingPlanPreset) {
    setSelectedPresetId(preset.id);
  }

  function selectQuickPace(count: 2 | 4) {
    setIsCustomPace(false);
    setChaptersPerDay(count);
  }

  function handleCustomPaceSelect() {
    setIsCustomPace(true);
    const parsed = Number.parseInt(customPaceInput, 10);
    if (Number.isFinite(parsed)) {
      setChaptersPerDay(clampChaptersPerDay(parsed));
    }
  }

  function handleCustomPaceChange(raw: string) {
    const digitsOnly = raw.replace(/[^0-9]/g, "");
    setIsCustomPace(true);
    setCustomPaceInput(digitsOnly);
    if (digitsOnly.length > 0) {
      const parsed = Number.parseInt(digitsOnly, 10);
      if (Number.isFinite(parsed) && parsed >= MIN_CHAPTERS_PER_DAY) {
        setChaptersPerDay(clampChaptersPerDay(parsed));
      }
    }
  }

  function handleCustomPaceBlur() {
    const parsed = Number.parseInt(customPaceInput, 10);
    const clamped = clampChaptersPerDay(
      Number.isFinite(parsed) ? parsed : chaptersPerDay
    );
    setChaptersPerDay(clamped);
    setCustomPaceInput(String(clamped));
  }

  function resolvedCustomTitle(): string {
    if (customTitle.trim()) return customTitle.trim();
    if (selectedBooks.length === 1) return selectedBooks[0];
    if (selectedBooks.length <= 3) return selectedBooks.join(", ");
    return `${selectedBooks[0]} + ${selectedBooks.length - 1} more`;
  }

  const totalChapters =
    tab === "presets" ? selectedPreset.sequence.length : totalCustomChapters;
  const effectiveChaptersPerDay =
    tab === "presets"
      ? selectedPreset.dailyTargetCount
      : clampChaptersPerDay(chaptersPerDay);
  const canProceedStep1 =
    tab === "presets" || (tab === "custom" && selectedBooks.length > 0);
  const allVisibleSelected = filteredBooks.every((b) =>
    selectedBooks.includes(b.name)
  );

  const restSummary =
    restDays.length === 0
      ? "None"
      : WEEKDAYS.filter((w) => restDays.includes(w.day))
          .map((w) => w.short)
          .join(", ");

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !saving) {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose, saving]);

  async function handleSubmit() {
    if (saving) return;
    if (tab === "presets") {
      await onComplete({
        kind: "preset",
        presetId: selectedPreset.id,
        title: selectedPreset.title,
        books: [],
        chaptersPerDay: selectedPreset.dailyTargetCount,
        restDays: [],
        countPreviouslyRead,
      });
    } else {
      const resolvedPace = isCustomPace
        ? (() => {
            const parsed = Number.parseInt(customPaceInput, 10);
            return clampChaptersPerDay(
              Number.isFinite(parsed) ? parsed : chaptersPerDay
            );
          })()
        : clampChaptersPerDay(chaptersPerDay);
      await onComplete({
        kind: "custom",
        title: resolvedCustomTitle(),
        books: selectedBooks,
        chaptersPerDay: resolvedPace,
        restDays,
        countPreviouslyRead,
      });
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={mode === "circle" ? "Set Circle Reading Plan" : "New Reading Plan"}
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div className="w-full sm:max-w-lg max-h-[90vh] flex flex-col bg-[#FAF9F6] dark:bg-[#141413] border border-[#E6E1D6] dark:border-[#2C2C28] rounded-t-2xl sm:rounded-2xl shadow-xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E6E1D6] dark:border-[#2C2C28] bg-white dark:bg-[#1C1C1A]">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#4A6B5D] dark:text-[#7C9A82]">
              {tab === "presets"
                ? `Step 1 of 1 · ${mode === "circle" ? "Circle Plan" : "Personal Plan"}`
                : `Step ${step} of 2 · ${mode === "circle" ? "Circle Plan" : "Personal Plan"}`}
            </p>
            <h2 className="font-editorial text-lg font-semibold text-[#1F2937] dark:text-[#F3F2EE]">
              {step === 1
                ? "Choose a reading plan"
                : "Daily pace & Sabbath rest"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-2 rounded-lg text-[#6B7280] hover:text-[#1F2937] dark:text-[#A1A19A] dark:hover:text-[#F3F2EE] hover:bg-[#F4F1EA] dark:hover:bg-[#242422] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {step === 1 ? (
            <>
              {/* Presets | Custom toggle */}
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#F4F1EA] dark:bg-[#1C1C1A] border border-[#E6E1D6] dark:border-[#2C2C28]">
                <button
                  type="button"
                  onClick={() => setTab("presets")}
                  className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    tab === "presets"
                      ? "bg-white dark:bg-[#262623] text-[#1F2937] dark:text-[#F3F2EE] shadow-xs"
                      : "text-[#6B7280] dark:text-[#A1A19A] hover:text-[#1F2937] dark:hover:text-[#F3F2EE]"
                  }`}
                >
                  Presets
                </button>
                <button
                  type="button"
                  onClick={() => setTab("custom")}
                  className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    tab === "custom"
                      ? "bg-white dark:bg-[#262623] text-[#1F2937] dark:text-[#F3F2EE] shadow-xs"
                      : "text-[#6B7280] dark:text-[#A1A19A] hover:text-[#1F2937] dark:hover:text-[#F3F2EE]"
                  }`}
                >
                  Custom
                </button>
              </div>

              {tab === "presets" ? (
                <div className="space-y-2.5">
                  {READING_PLAN_PRESETS.map((preset) => {
                    const isSelected = selectedPresetId === preset.id;
                    const isExpanded = expandedPresetIds.has(preset.id);
                    return (
                      <div
                        key={preset.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => handlePresetSelect(preset)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            handlePresetSelect(preset);
                          }
                        }}
                        className={`w-full text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                          isSelected
                            ? "bg-[#EBF1EE]/70 dark:bg-[#202923] border-[#4A6B5D] dark:border-[#63826A]"
                            : "bg-white dark:bg-[#1C1C1A] border-[#E6E1D6] dark:border-[#2C2C28] hover:border-[#4A6B5D]/60"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="space-y-1 min-w-0 flex-1">
                            <h3 className="font-editorial text-base font-semibold text-[#1F2937] dark:text-[#F3F2EE]">
                              {preset.title}
                            </h3>
                            <p className="text-xs font-medium text-[#4A6B5D] dark:text-[#7C9A82]">
                              {preset.subtitle}
                            </p>
                          </div>
                          <span
                            className={`mt-0.5 w-5 h-5 rounded-full flex items-center justify-center shrink-0 border ${
                              isSelected
                                ? "bg-[#4A6B5D] dark:bg-[#63826A] border-[#4A6B5D] dark:border-[#63826A] text-white"
                                : "border-[#D6D0C4] dark:border-[#3A3A35]"
                            }`}
                          >
                            {isSelected && <Check className="w-3 h-3" />}
                          </span>
                        </div>

                        <div className="mt-2 pt-2 border-t border-[#E6E1D6]/60 dark:border-[#2C2C28]">
                          <button
                            type="button"
                            aria-expanded={isExpanded}
                            onClick={(e) => {
                              e.stopPropagation();
                              togglePresetDescription(preset.id);
                            }}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-[#6B7280] dark:text-[#A1A19A] hover:text-[#1F2937] dark:hover:text-[#F3F2EE] transition-colors cursor-pointer"
                          >
                            <span>{isExpanded ? "Hide description" : "View description"}</span>
                            <ChevronDown
                              className={`w-3.5 h-3.5 transition-transform ${
                                isExpanded ? "rotate-180" : ""
                              }`}
                            />
                          </button>

                          {isExpanded && (
                            <p className="text-xs text-[#6B7280] dark:text-[#A1A19A] leading-relaxed pt-1.5">
                              {preset.description}
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  {mode === "personal" && (
                    <label className="flex items-start gap-2.5 rounded-xl border border-[#E6E1D6] dark:border-[#2C2C28] bg-white dark:bg-[#1C1C1A] px-3.5 py-3 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={countPreviouslyRead}
                        onChange={(e) => setCountPreviouslyRead(e.target.checked)}
                        className="mt-0.5 rounded border-[#D4CFC4] text-[#4A6B5D] focus:ring-[#4A6B5D]"
                      />
                      <span className="space-y-0.5">
                        <span className="block text-xs font-medium text-[#1F2937] dark:text-[#F3F2EE]">
                          Count previously read chapters
                        </span>
                        <span className="block text-[11px] text-[#6B7280] dark:text-[#A1A19A]">
                          Off starts fresh at 0% while keeping your lifetime Journey totals intact.
                        </span>
                      </span>
                    </label>
                  )}
                </div>
              ) : (
                <div className="space-y-3.5">
                  {/* Optional title */}
                  <div>
                    <label
                      htmlFor="custom-plan-title"
                      className="block text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#A1A19A] mb-1.5"
                    >
                      Plan Name (Optional)
                    </label>
                    <input
                      id="custom-plan-title"
                      type="text"
                      value={customTitle}
                      onChange={(e) => setCustomTitle(e.target.value)}
                      placeholder="e.g. Epistles & Psalms"
                      className="w-full px-3.5 py-2 rounded-xl border border-[#E6E1D6] dark:border-[#2C2C28] bg-white dark:bg-[#1C1C1A] text-sm text-[#1F2937] dark:text-[#F3F2EE] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#4A6B5D]"
                    />
                  </div>

                  {/* Compact toolbar: Testament dropdown + Quick-select groups dropdown + Options menu */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {/* Testament selector pill (matches Bible Reader version selector) */}
                        <div className="relative" ref={testamentMenuRef}>
                          <button
                            type="button"
                            aria-label="Select Testament"
                            aria-haspopup="menu"
                            aria-expanded={testamentMenuOpen}
                            onClick={() => setTestamentMenuOpen((v) => !v)}
                            className="inline-flex items-center gap-1.5 bg-white dark:bg-[#1C1C1A] border border-[#E6E1D6] dark:border-[#2C2C28] hover:bg-[#F4F1EA] dark:hover:bg-[#242422] rounded-full px-3.5 py-1.5 text-xs font-semibold text-[#4A6B5D] dark:text-[#7C9A82] shadow-2xs transition-colors cursor-pointer"
                          >
                            <span>
                              {testamentFilter === "NT"
                                ? "New Testament"
                                : "Old Testament"}
                            </span>
                            <ChevronDown
                              className={`w-3.5 h-3.5 transition-transform ${
                                testamentMenuOpen ? "rotate-180" : ""
                              }`}
                            />
                          </button>

                          {testamentMenuOpen && (
                            <div
                              role="menu"
                              className="absolute left-0 mt-1.5 w-44 rounded-xl border border-[#E6E1D6] dark:border-[#2C2C28] bg-white dark:bg-[#1C1C1A] shadow-lg py-1 z-20"
                            >
                              {(
                                [
                                  { id: "NT", label: "New Testament" },
                                  { id: "OT", label: "Old Testament" },
                                ] as const
                              ).map((t) => {
                                const active = testamentFilter === t.id;
                                return (
                                  <button
                                    key={t.id}
                                    type="button"
                                    role="menuitemradio"
                                    aria-checked={active}
                                    onClick={() => {
                                      setTestamentFilter(t.id);
                                      setTestamentMenuOpen(false);
                                    }}
                                    className={`w-full text-left px-3 py-2 text-xs transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                                      active
                                        ? "bg-[#EBF1EE]/70 dark:bg-[#202923] font-semibold text-[#4A6B5D] dark:text-[#7C9A82]"
                                        : "text-[#1F2937] dark:text-[#F3F2EE] hover:bg-[#F4F1EA] dark:hover:bg-[#262623]"
                                    }`}
                                  >
                                    <span>{t.label}</span>
                                    {active && (
                                      <Check className="w-3.5 h-3.5 shrink-0" />
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        {/* Quick-select groups dropdown */}
                        <div className="relative" ref={groupMenuRef}>
                          <button
                            type="button"
                            aria-haspopup="menu"
                            aria-expanded={groupMenuOpen}
                            onClick={() => setGroupMenuOpen((v) => !v)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#E6E1D6] dark:border-[#2C2C28] bg-white dark:bg-[#1C1C1A] hover:bg-[#F4F1EA] dark:hover:bg-[#242422] text-xs font-medium text-[#1F2937] dark:text-[#F3F2EE] shadow-2xs transition-colors cursor-pointer"
                          >
                            <span>Quick-select</span>
                            <ChevronDown
                              className={`w-3.5 h-3.5 text-[#6B7280] dark:text-[#A1A19A] transition-transform ${
                                groupMenuOpen ? "rotate-180" : ""
                              }`}
                            />
                          </button>

                          {groupMenuOpen && (
                            <div
                              role="menu"
                              className="absolute left-0 mt-1.5 w-48 rounded-xl border border-[#E6E1D6] dark:border-[#2C2C28] bg-white dark:bg-[#1C1C1A] shadow-lg py-1 z-20"
                            >
                              {BOOK_GROUP_PRESETS.map((group) => {
                                const active = group.books.every((b) =>
                                  selectedBooks.includes(b)
                                );
                                return (
                                  <button
                                    key={group.id}
                                    type="button"
                                    role="menuitemcheckbox"
                                    aria-checked={active}
                                    onClick={() => toggleBookGroup(group.books)}
                                    className="w-full text-left px-3 py-2 text-xs text-[#1F2937] dark:text-[#F3F2EE] hover:bg-[#F4F1EA] dark:hover:bg-[#262623] transition-colors cursor-pointer flex items-center justify-between gap-2"
                                  >
                                    <span>{group.label}</span>
                                    {active && (
                                      <Check className="w-3.5 h-3.5 text-[#4A6B5D] dark:text-[#7C9A82]" />
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="relative shrink-0" ref={bookMenuRef}>
                        <button
                          type="button"
                          aria-label="Book selection options"
                          aria-haspopup="menu"
                          aria-expanded={bookMenuOpen}
                          onClick={() => setBookMenuOpen((v) => !v)}
                          className="p-1.5 rounded-lg border border-[#E6E1D6] dark:border-[#2C2C28] bg-white dark:bg-[#1C1C1A] text-[#6B7280] dark:text-[#A1A19A] hover:text-[#1F2937] dark:hover:text-[#F3F2EE] transition-colors cursor-pointer"
                        >
                          <MoreHorizontal className="w-4 h-4" />
                        </button>

                        {bookMenuOpen && (
                          <div
                            role="menu"
                            className="absolute right-0 mt-1.5 w-44 rounded-xl border border-[#E6E1D6] dark:border-[#2C2C28] bg-white dark:bg-[#1C1C1A] shadow-lg py-1 z-20"
                          >
                            <button
                              type="button"
                              role="menuitem"
                              onClick={toggleVisibleTestament}
                              className="w-full text-left px-3 py-2 text-xs text-[#1F2937] dark:text-[#F3F2EE] hover:bg-[#F4F1EA] dark:hover:bg-[#262623] transition-colors cursor-pointer"
                            >
                              {allVisibleSelected
                                ? `Deselect all ${testamentFilter}`
                                : `Select all ${testamentFilter}`}
                            </button>
                            {selectedBooks.length > 0 && (
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setSelectedBooks([]);
                                  setBookMenuOpen(false);
                                }}
                                className="w-full text-left px-3 py-2 text-xs text-red-600 dark:text-red-400 hover:bg-[#F4F1EA] dark:hover:bg-[#262623] transition-colors cursor-pointer"
                              >
                                Clear all ({selectedBooks.length})
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Compact book grid without "ch" */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 max-h-60 overflow-y-auto pr-1">
                      {filteredBooks.map((book) => {
                        const active = selectedBooks.includes(book.name);
                        return (
                          <button
                            key={book.name}
                            type="button"
                            aria-pressed={active}
                            onClick={() => toggleBook(book.name)}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer flex items-center justify-between gap-1.5 min-w-0 ${
                              active
                                ? "bg-[#4A6B5D] dark:bg-[#63826A] text-white border-[#4A6B5D] dark:border-[#63826A]"
                                : "bg-white dark:bg-[#1C1C1A] text-[#1F2937] dark:text-[#F3F2EE] border-[#E6E1D6] dark:border-[#2C2C28] hover:border-[#4A6B5D]/60"
                            }`}
                          >
                            <span className="truncate">{book.name}</span>
                            <span
                              className={`text-[10px] shrink-0 tabular-nums ${
                                active
                                  ? "text-white/80"
                                  : "text-[#6B7280] dark:text-[#A1A19A]"
                              }`}
                            >
                              {book.chapters}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Live summary preview */}
                    <p className="text-xs text-[#6B7280] dark:text-[#A1A19A]">
                      {selectedBooks.length === 0
                        ? "Select at least one book to continue."
                        : `${selectedBooks.length} ${
                            selectedBooks.length === 1 ? "book" : "books"
                          } · ${formatPlanDurationSummary(
                            totalCustomChapters,
                            chaptersPerDay
                          )}`}
                    </p>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="space-y-4">
              {/* Live plan summary pill */}
              <div className="p-3.5 rounded-xl bg-white dark:bg-[#1C1C1A] border border-[#E6E1D6] dark:border-[#2C2C28] space-y-0.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#A1A19A]">
                  Selected Plan
                </p>
                <p className="font-editorial text-sm font-semibold text-[#1F2937] dark:text-[#F3F2EE] truncate">
                  {resolvedCustomTitle()}
                </p>
                <p className="text-xs font-medium text-[#4A6B5D] dark:text-[#7C9A82]">
                  {formatPlanDurationSummary(
                    totalChapters,
                    effectiveChaptersPerDay
                  )}
                </p>
              </div>

              {/* Chapters per day: 2, 4, or custom typable number */}
              <div className="space-y-2">
                <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#A1A19A]">
                  Chapters per day
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {([2, 4] as const).map((count) => {
                    const active = !isCustomPace && chaptersPerDay === count;
                    return (
                      <button
                        key={count}
                        type="button"
                        aria-pressed={active}
                        onClick={() => selectQuickPace(count)}
                        className={`py-2 px-3 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                          active
                            ? "bg-[#4A6B5D] dark:bg-[#63826A] text-white border-[#4A6B5D] dark:border-[#63826A]"
                            : "bg-white dark:bg-[#1C1C1A] text-[#1F2937] dark:text-[#F3F2EE] border-[#E6E1D6] dark:border-[#2C2C28] hover:border-[#4A6B5D]/60"
                        }`}
                      >
                        {count} chapters
                      </button>
                    );
                  })}

                  <div
                    onClick={handleCustomPaceSelect}
                    className={`py-2 px-2.5 rounded-xl border flex items-center justify-between gap-1.5 transition-colors cursor-text ${
                      isCustomPace
                        ? "bg-[#EBF1EE]/70 dark:bg-[#202923] border-[#4A6B5D] dark:border-[#63826A]"
                        : "bg-white dark:bg-[#1C1C1A] border-[#E6E1D6] dark:border-[#2C2C28] hover:border-[#4A6B5D]/60"
                    }`}
                  >
                    <label
                      htmlFor="custom-pace-input"
                      className="text-[11px] font-semibold text-[#6B7280] dark:text-[#A1A19A] shrink-0"
                    >
                      Custom
                    </label>
                    <input
                      id="custom-pace-input"
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      aria-label="Custom chapters per day"
                      value={isCustomPace ? customPaceInput : ""}
                      placeholder="1-50"
                      onFocus={handleCustomPaceSelect}
                      onChange={(e) => handleCustomPaceChange(e.target.value)}
                      onBlur={handleCustomPaceBlur}
                      className="w-10 text-right bg-transparent text-xs font-semibold text-[#1F2937] dark:text-[#F3F2EE] placeholder:text-[#9CA3AF] focus:outline-none tabular-nums"
                    />
                  </div>
                </div>
                <p className="text-[11px] text-[#6B7280] dark:text-[#A1A19A]">
                  Enter {MIN_CHAPTERS_PER_DAY}–{MAX_CHAPTERS_PER_DAY} chapters per day.
                </p>
              </div>

              {/* Sabbath rest days collapsible dropdown */}
              <div className="rounded-xl border border-[#E6E1D6] dark:border-[#2C2C28] bg-white dark:bg-[#1C1C1A] overflow-hidden">
                <button
                  type="button"
                  aria-expanded={restDropdownOpen}
                  onClick={() => setRestDropdownOpen((v) => !v)}
                  className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-[#FAF9F6] dark:hover:bg-[#222220] transition-colors cursor-pointer"
                >
                  <span className="text-xs font-medium text-[#1F2937] dark:text-[#F3F2EE]">
                    Sabbath rest days{" "}
                    <span className="text-[#6B7280] dark:text-[#A1A19A]">
                      · {restSummary}
                    </span>
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-[#6B7280] dark:text-[#A1A19A] transition-transform shrink-0 ${
                      restDropdownOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>

                {restDropdownOpen && (
                  <div className="px-3.5 pb-3.5 pt-2 border-t border-[#E6E1D6] dark:border-[#2C2C28] space-y-2">
                    <div className="grid grid-cols-7 gap-1.5">
                      {WEEKDAYS.map((w) => {
                        const active = restDays.includes(w.day);
                        return (
                          <button
                            key={w.day}
                            type="button"
                            onClick={() => toggleRestDay(w.day)}
                            aria-pressed={active}
                            className={`py-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                              active
                                ? "bg-[#4A6B5D] dark:bg-[#63826A] text-white border-[#4A6B5D] dark:border-[#63826A]"
                                : "bg-[#FAF9F6] dark:bg-[#141413] text-[#6B7280] dark:text-[#A1A19A] border-[#E6E1D6] dark:border-[#2C2C28] hover:border-[#4A6B5D]/60"
                            }`}
                          >
                            {w.short}
                          </button>
                        );
                      })}
                    </div>
                    <p className="text-[11px] text-[#6B7280] dark:text-[#A1A19A]">
                      Rest days pause daily portions so you can reflect without falling behind.
                    </p>
                  </div>
                )}
              </div>

              {mode === "personal" && (
                <label className="flex items-start gap-2.5 rounded-xl border border-[#E6E1D6] dark:border-[#2C2C28] bg-white dark:bg-[#1C1C1A] px-3.5 py-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={countPreviouslyRead}
                    onChange={(e) => setCountPreviouslyRead(e.target.checked)}
                    className="mt-0.5 rounded border-[#D4CFC4] text-[#4A6B5D] focus:ring-[#4A6B5D]"
                  />
                  <span className="space-y-0.5">
                    <span className="block text-xs font-medium text-[#1F2937] dark:text-[#F3F2EE]">
                      Count previously read chapters
                    </span>
                    <span className="block text-[11px] text-[#6B7280] dark:text-[#A1A19A]">
                      Off starts fresh at 0% while keeping your lifetime Journey totals intact.
                    </span>
                  </span>
                </label>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-t border-[#E6E1D6] dark:border-[#2C2C28] bg-white dark:bg-[#1C1C1A]">
          {step === 1 ? (
            <>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl text-xs font-semibold text-[#6B7280] dark:text-[#A1A19A] hover:text-[#1F2937] dark:hover:text-[#F3F2EE] cursor-pointer"
              >
                Cancel
              </button>
              {tab === "presets" ? (
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSubmit}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#4A6B5D] hover:bg-[#3D5A4E] dark:bg-[#63826A] dark:hover:bg-[#7C9A82] disabled:opacity-50 text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  {saving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {mode === "circle" ? "Save Circle Plan" : "Start Plan"}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!canProceedStep1}
                  onClick={() => setStep(2)}
                  className="px-5 py-2.5 rounded-xl bg-[#4A6B5D] hover:bg-[#3D5A4E] dark:bg-[#63826A] dark:hover:bg-[#7C9A82] disabled:opacity-40 text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  Next: Pace & Rest →
                </button>
              )}
            </>
          ) : (
            <>
              <button
                type="button"
                disabled={saving}
                onClick={() => setStep(1)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold text-[#6B7280] dark:text-[#A1A19A] hover:text-[#1F2937] dark:hover:text-[#F3F2EE] cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSubmit}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#4A6B5D] hover:bg-[#3D5A4E] dark:bg-[#63826A] dark:hover:bg-[#7C9A82] disabled:opacity-50 text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                {saving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                <span>
                  {mode === "circle" ? "Save Circle Plan" : "Start Plan"}
                </span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
