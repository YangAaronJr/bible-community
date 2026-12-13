"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Loader2 } from "lucide-react";
import Navbar from "@/components/ui/Navbar";
import StepCircleFriends from "@/components/onboarding/StepCircleFriends";
import StepProfile from "@/components/onboarding/StepProfile";
import StepReadingPlan, {
  type OnboardingPlanState,
} from "@/components/onboarding/StepReadingPlan";
import StepReminders from "@/components/onboarding/StepReminders";
import {
  DEFAULT_TRANSLATION,
  TRANSLATION_STORAGE_KEY,
  isValidTranslation,
  type BibleTranslationId,
} from "@/lib/bible/bible-api";
import type { CustomScheduleSlot } from "@/lib/plans/reading-plans";
import { createClient } from "@/lib/supabase/client";
import type { Json } from "@/lib/types/database";

interface OnboardingWizardProps {
  userId: string;
  initialDisplayName: string;
  initialAvatarUrl: string | null;
}

export default function OnboardingWizard({
  userId,
  initialDisplayName,
  initialAvatarUrl,
}: OnboardingWizardProps) {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Step 1 state
  const [displayName, setDisplayName] = useState(initialDisplayName);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(initialAvatarUrl);
  const [translation, setTranslation] =
    useState<BibleTranslationId>(DEFAULT_TRANSLATION);

  // Step 2 state
  const [plan, setPlan] = useState<OnboardingPlanState>({
    mode: "preset",
    presetId: "nt-90",
    customTitle: "",
    customBooks: ["John"],
    chaptersPerDay: 2,
    restDays: [],
  });

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active || typeof window === "undefined") return;
      const saved = localStorage.getItem(TRANSLATION_STORAGE_KEY);
      if (isValidTranslation(saved)) {
        setTranslation(saved);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  async function completeOnboarding() {
    setSaving(true);
    setError(null);
    const supabase = createClient();
    try {
      const { error: upsertErr } = await supabase.from("profiles").upsert(
        {
          id: userId,
          display_name: displayName.trim() || initialDisplayName || "Reader",
          avatar_url: avatarUrl,
          onboarding_completed_at: new Date().toISOString(),
        },
        { onConflict: "id" }
      );
      if (upsertErr) throw upsertErr;

      router.push("/");
      router.refresh();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Could not finish onboarding."
      );
      setSaving(false);
    }
  }

  async function handleNext() {
    setError(null);

    if (step === 1) {
      const cleanName = displayName.trim();
      if (!cleanName) {
        setError("Please enter a display name.");
        return;
      }
      setSaving(true);
      const supabase = createClient();
      try {
        const { error: profileErr } = await supabase.from("profiles").upsert(
          {
            id: userId,
            display_name: cleanName,
            avatar_url: avatarUrl,
          },
          { onConflict: "id" }
        );
        if (profileErr) throw profileErr;

        if (typeof window !== "undefined") {
          localStorage.setItem(TRANSLATION_STORAGE_KEY, translation);
        }
        setStep(2);
      } catch (err: unknown) {
        setError(
          err instanceof Error ? err.message : "Could not save profile."
        );
      } finally {
        setSaving(false);
      }
      return;
    }

    if (step === 2) {
      if (plan.mode === "custom" && plan.customBooks.length === 0) {
        setError("Please select at least one book for your custom schedule.");
        return;
      }

      setSaving(true);
      const supabase = createClient();
      try {
        if (plan.mode === "preset") {
          const [{ error: profileErr }, { error: deactivateErr }] =
            await Promise.all([
              supabase
                .from("profiles")
                .update({ active_plan_id: plan.presetId })
                .eq("id", userId),
              supabase
                .from("custom_schedules")
                .update({ is_active: false })
                .eq("user_id", userId),
            ]);
          if (profileErr) throw profileErr;
          if (deactivateErr) throw deactivateErr;

          if (typeof window !== "undefined") {
            localStorage.setItem("selected_reading_plan", plan.presetId);
          }
        } else {
          const { error: deactivateErr } = await supabase
            .from("custom_schedules")
            .update({ is_active: false })
            .eq("user_id", userId);
          if (deactivateErr) throw deactivateErr;

          const items: CustomScheduleSlot[] = [
            {
              timeOfDay: "Morning",
              track: plan.customBooks.join(", "),
              chaptersPerDay: plan.chaptersPerDay,
            },
          ];

          const fallbackTitle =
            plan.customBooks.length <= 2
              ? plan.customBooks.join(" & ")
              : `${plan.customBooks[0]} + ${plan.customBooks.length - 1} more`;

          const { error: insertErr } = await supabase
            .from("custom_schedules")
            .insert({
              user_id: userId,
              title: plan.customTitle.trim() || fallbackTitle,
              rest_days: plan.restDays,
              schedule_items: items as unknown as Json,
              is_active: true,
            });
          if (insertErr) throw insertErr;
        }

        setStep(3);
      } catch (err: unknown) {
        setError(
          err instanceof Error ? err.message : "Could not save reading plan."
        );
      } finally {
        setSaving(false);
      }
      return;
    }

    if (step === 3) {
      setStep(4);
      return;
    }

    await completeOnboarding();
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9F6] text-[#1F2937]">
      <Navbar variant="login" />

      <main className="flex-1 flex flex-col items-center justify-center px-4 py-8">
        <div className="w-full max-w-lg bg-white border border-[#E6E1D6] rounded-2xl p-5 sm:p-8 shadow-xs space-y-6">
          {/* Progress & Skip */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[#4A6B5D]">
                Step {step} of 4
              </span>
              <button
                type="button"
                onClick={completeOnboarding}
                disabled={saving}
                className="text-[#6B7280] hover:text-[#1F2937] disabled:opacity-50 transition-colors"
              >
                Skip for now
              </button>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {[1, 2, 3, 4].map((idx) => (
                <div
                  key={idx}
                  className={`h-1.5 rounded-full transition-colors ${
                    idx <= step ? "bg-[#4A6B5D]" : "bg-[#E6E1D6]"
                  }`}
                />
              ))}
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-[#2D1F1F] border border-red-200 dark:border-[#4A2C2C] text-xs text-red-700 dark:text-[#E08A8A]">
              {error}
            </div>
          )}

          {/* Active Step */}
          {step === 1 && (
            <StepProfile
              userId={userId}
              displayName={displayName}
              onDisplayNameChange={setDisplayName}
              avatarUrl={avatarUrl}
              onAvatarUrlChange={setAvatarUrl}
              translation={translation}
              onTranslationChange={setTranslation}
              onError={setError}
            />
          )}
          {step === 2 && <StepReadingPlan plan={plan} onChange={setPlan} />}
          {step === 3 && <StepCircleFriends userId={userId} />}
          {step === 4 && <StepReminders userId={userId} />}

          {/* Footer Navigation */}
          <div className="flex items-center justify-between gap-3 pt-2 border-t border-[#E6E1D6]">
            {step > 1 ? (
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setStep((prev) => (prev > 1 ? ((prev - 1) as 1 | 2 | 3 | 4) : 1));
                }}
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-[#E6E1D6] hover:bg-[#F4F1EA] text-sm font-medium text-[#1F2937] disabled:opacity-50 transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
                Back
              </button>
            ) : (
              <span />
            )}

            <button
              type="button"
              onClick={handleNext}
              disabled={saving}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#4A6B5D] hover:bg-[#3D5A4E] disabled:opacity-50 text-white text-sm font-medium transition-colors"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              {step === 4 ? "Finish & Go Home" : "Continue"}
              {step < 4 && !saving && <ArrowRight className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
