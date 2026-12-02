"use client";

import { Check } from "lucide-react";
import {
  BIBLE_BOOKS,
  BOOK_GROUP_PRESETS,
  READING_PLAN_PRESETS,
  WEEKDAYS,
  formatPlanDurationSummary,
  type PresetPlanId,
} from "@/lib/plans/reading-plans";

export interface OnboardingPlanState {
  mode: "preset" | "custom";
  presetId: PresetPlanId;
  customTitle: string;
  customBooks: string[];
  chaptersPerDay: number;
  restDays: number[];
}

interface StepReadingPlanProps {
  plan: OnboardingPlanState;
  onChange: (next: OnboardingPlanState) => void;
}

export default function StepReadingPlan({
  plan,
  onChange,
}: StepReadingPlanProps) {
  function toggleBook(bookName: string) {
    const exists = plan.customBooks.includes(bookName);
    const nextBooks = exists
      ? plan.customBooks.filter((b) => b !== bookName)
      : [...plan.customBooks, bookName];
    onChange({ ...plan, customBooks: nextBooks });
  }

  function applyBookGroup(books: string[]) {
    onChange({ ...plan, customBooks: books });
  }

  function toggleRestDay(day: number) {
    const exists = plan.restDays.includes(day);
    const nextRest = exists
      ? plan.restDays.filter((d) => d !== day)
      : [...plan.restDays, day];
    onChange({ ...plan, restDays: nextRest });
  }

  const totalChapters = plan.customBooks.reduce((sum, name) => {
    const found = BIBLE_BOOKS.find((b) => b.name === name);
    return sum + (found?.chapters ?? 0);
  }, 0);

  const durationSummary =
    plan.mode === "custom" && plan.customBooks.length > 0
      ? formatPlanDurationSummary(totalChapters, plan.chaptersPerDay)
      : null;

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <h2 className="text-xl font-serif font-semibold text-[#1F2937]">
          Choose a reading plan
        </h2>
        <p className="text-sm text-[#6B7280]">
          Start with a guided preset or build your own daily schedule.
        </p>
      </div>

      {/* Mode Switcher */}
      <div className="grid grid-cols-2 p-1 rounded-xl bg-[#F4F1EA] border border-[#E6E1D6]">
        <button
          type="button"
          onClick={() => onChange({ ...plan, mode: "preset" })}
          className={`py-2 text-xs font-medium rounded-lg transition-colors ${
            plan.mode === "preset"
              ? "bg-white text-[#1F2937] shadow-2xs"
              : "text-[#6B7280] hover:text-[#1F2937]"
          }`}
        >
          Preset Plans
        </button>
        <button
          type="button"
          onClick={() => onChange({ ...plan, mode: "custom" })}
          className={`py-2 text-xs font-medium rounded-lg transition-colors ${
            plan.mode === "custom"
              ? "bg-white text-[#1F2937] shadow-2xs"
              : "text-[#6B7280] hover:text-[#1F2937]"
          }`}
        >
          Custom Schedule
        </button>
      </div>

      {plan.mode === "preset" ? (
        <div className="space-y-3">
          {READING_PLAN_PRESETS.map((preset) => {
            const active = plan.presetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onChange({ ...plan, presetId: preset.id })}
                className={`w-full text-left p-4 rounded-xl border transition-all ${
                  active
                    ? "bg-[#EBF1EE] border-[#4A6B5D] shadow-2xs"
                    : "bg-white border-[#E6E1D6] hover:border-[#CFE0D6]"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-[#1F2937]">
                      {preset.title}
                    </p>
                    <p className="text-xs font-medium text-[#4A6B5D]">
                      {preset.subtitle}
                    </p>
                    <p className="text-xs text-[#6B7280] leading-relaxed">
                      {preset.description}
                    </p>
                  </div>
                  {active && (
                    <span className="w-5 h-5 rounded-full bg-[#4A6B5D] text-white flex items-center justify-center shrink-0 mt-0.5">
                      <Check className="w-3 h-3" />
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="onboarding-plan-title"
              className="block text-xs font-medium text-[#1F2937]"
            >
              Plan Title (optional)
            </label>
            <input
              id="onboarding-plan-title"
              type="text"
              value={plan.customTitle}
              onChange={(e) =>
                onChange({ ...plan, customTitle: e.target.value })
              }
              placeholder="e.g., Morning Gospels"
              maxLength={60}
              className="w-full px-3 py-2 rounded-xl bg-white border border-[#E6E1D6] text-sm text-[#1F2937] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#4A6B5D]"
            />
          </div>

          {/* Quick Book Groups */}
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-[#1F2937]">
              Quick Select
            </span>
            <div className="flex flex-wrap gap-1.5">
              {BOOK_GROUP_PRESETS.slice(0, 4).map((group) => (
                <button
                  key={group.id}
                  type="button"
                  onClick={() => applyBookGroup(group.books)}
                  className="px-2.5 py-1 rounded-full text-xs bg-[#F4F1EA] hover:bg-[#EBF1EE] border border-[#E6E1D6] text-[#1F2937] transition-colors"
                >
                  {group.label}
                </button>
              ))}
            </div>
          </div>

          {/* Book Multi-Select */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#1F2937]">
                Books ({plan.customBooks.length} selected)
              </span>
              {plan.customBooks.length > 0 && (
                <button
                  type="button"
                  onClick={() => onChange({ ...plan, customBooks: [] })}
                  className="text-xs text-[#6B7280] hover:text-[#1F2937]"
                >
                  Clear
                </button>
              )}
            </div>
            <div className="max-h-36 overflow-y-auto p-2 rounded-xl bg-[#F4F1EA] border border-[#E6E1D6] flex flex-wrap gap-1.5">
              {BIBLE_BOOKS.map((book) => {
                const selected = plan.customBooks.includes(book.name);
                return (
                  <button
                    key={book.name}
                    type="button"
                    onClick={() => toggleBook(book.name)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                      selected
                        ? "bg-[#4A6B5D] text-white"
                        : "bg-white text-[#1F2937] border border-[#E6E1D6] hover:border-[#4A6B5D]"
                    }`}
                  >
                    {book.name}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Pace & Rest Days */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-[#1F2937]">
                Chapters per day
              </span>
              <div className="flex gap-1.5">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => onChange({ ...plan, chaptersPerDay: n })}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                      plan.chaptersPerDay === n
                        ? "bg-[#4A6B5D] text-white border-[#4A6B5D]"
                        : "bg-white text-[#1F2937] border-[#E6E1D6]"
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-[#1F2937]">
                Rest days (optional)
              </span>
              <div className="flex gap-1">
                {WEEKDAYS.map((wd) => {
                  const active = plan.restDays.includes(wd.day);
                  return (
                    <button
                      key={wd.day}
                      type="button"
                      onClick={() => toggleRestDay(wd.day)}
                      className={`flex-1 py-1.5 rounded-lg text-[11px] font-medium border transition-colors ${
                        active
                          ? "bg-[#EBF1EE] text-[#4A6B5D] border-[#4A6B5D]"
                          : "bg-white text-[#6B7280] border-[#E6E1D6]"
                      }`}
                    >
                      {wd.short.slice(0, 2)}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {durationSummary && (
            <p className="text-xs text-[#4A6B5D] bg-[#EBF1EE] border border-[#CFE0D6] rounded-xl px-3 py-2">
              {durationSummary}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
