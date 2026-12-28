"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  Copy,
  Loader2,
  LogOut,
  RefreshCw,
  RotateCcw,
  RotateCw,
  UserMinus,
  Users,
  X,
} from "lucide-react";
import Avatar from "@/components/ui/Avatar";
import QuietPageHeader from "@/components/ui/QuietPageHeader";
import NewPlanFlow, { type NewPlanResult } from "@/components/plans/NewPlanFlow";
import SwitchPlanModal from "@/components/plans/SwitchPlanModal";
import {
  chapterKey,
  encodeSharedCustomPlan,
  formatLocalDateKey,
  formatShortCalendarDate,
  getSharedPlanTitle,
  isPresetPlanId,
  parseLocalDateKey,
  parseSharedPlan,
  resolveTrackSequence,
  WEEKDAYS,
  type ChapterRef,
  type CustomScheduleSlot,
  type ParsedSharedPlan,
} from "@/lib/plans/reading-plans";
import {
  buildKeepFinishedChapterRows,
  countOverlappingFinishedChapters,
  makePlanKey,
} from "@/lib/plans/plan-lifecycle";
import { generateInviteCode } from "@/lib/circle/invite-code";
import {
  getEligibleSuccessors,
  getLeaveCircleMode,
  validateLeaveCircleSelection,
} from "@/lib/circle/leave-circle";
import type { Json } from "@/lib/types/database";
import { extractStorageObjectPath } from "@/lib/storage/paths";
import { createClient } from "@/lib/supabase/client";

interface CircleSettingsData {
  id: string;
  name: string;
  invite_code: string;
  created_by: string;
  avatar_url: string | null;
  shared_plan_id: string | null;
  shared_plan_start_date: string | null;
}

interface CircleMemberRow {
  user_id: string;
  role: "member" | "leader";
  joined_at: string;
  display_name: string;
  avatar_url: string | null;
}

export default function CircleSettingsView({
  circleId,
  initialUserId,
  onBack,
  onCircleUpdated,
}: {
  circleId: string;
  initialUserId?: string;
  onBack?: () => void;
  onCircleUpdated?: () => void;
}) {
  const router = useRouter();
  const [userId, setUserId] = useState<string | null>(initialUserId ?? null);
  const [circle, setCircle] = useState<CircleSettingsData | null>(null);
  const [nameInput, setNameInput] = useState("");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [sharedPlanId, setSharedPlanId] = useState<string>("");
  const [sharedPlanStartDate, setSharedPlanStartDate] = useState<string>("");
  const [startDateDraft, setStartDateDraft] = useState<string>("");
  const [savingStartDate, setSavingStartDate] = useState(false);
  const [myPlanSynced, setMyPlanSynced] = useState(false);

  const [loading, setLoading] = useState(true);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [resettingAvatar, setResettingAvatar] = useState(false);
  const [savingName, setSavingName] = useState(false);
  const [savingPlan, setSavingPlan] = useState(false);
  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [pendingPlanChange, setPendingPlanChange] = useState<{
    nextPlanId: string;
    nextPlanTitle: string;
    startDate: string;
  } | null>(null);
  const [syncingMyPlan, setSyncingMyPlan] = useState(false);
  const [pendingSyncSwitch, setPendingSyncSwitch] = useState<{
    parsed: ParsedSharedPlan;
    title: string;
    sequence: ChapterRef[];
    lifetimeKeys: Set<string>;
    existingPlanKeys: Set<string>;
    overlapCount: number;
    totalChapters: number;
  } | null>(null);
  const [confirmingLeave, setConfirmingLeave] = useState(false);
  const [leavingCircle, setLeavingCircle] = useState(false);
  const [selectedSuccessorId, setSelectedSuccessorId] = useState("");
  const [leaderSheetOpen, setLeaderSheetOpen] = useState(false);
  const [confirmingRotate, setConfirmingRotate] = useState(false);
  const [rotatingCode, setRotatingCode] = useState(false);
  const [members, setMembers] = useState<CircleMemberRow[]>([]);
  const [currentUserRole, setCurrentUserRole] = useState<"member" | "leader">(
    "member"
  );
  const [confirmingRemoveId, setConfirmingRemoveId] = useState<string | null>(
    null
  );
  const [removingMemberId, setRemovingMemberId] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!leaderSheetOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLeaderSheetOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [leaderSheetOpen]);

  const loadCircleSettings = useCallback(async () => {
    const supabase = createClient();
    let uid = initialUserId ?? null;
    if (!uid) {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      uid = user?.id ?? null;
    }

    if (!uid) {
      setLoading(false);
      return;
    }
    setUserId(uid);

    const [
      { data: membership },
      { data: circleRow },
      { data: activeCustom },
      { data: profileRow },
      { data: memberRows },
    ] = await Promise.all([
      supabase
        .from("circle_members")
        .select("circle_id, role")
        .eq("circle_id", circleId)
        .eq("user_id", uid)
        .maybeSingle(),
      supabase
        .from("circles")
        .select(
          "id, name, invite_code, created_by, avatar_url, shared_plan_id, shared_plan_start_date"
        )
        .eq("id", circleId)
        .maybeSingle(),
      supabase
        .from("custom_schedules")
        .select("id, title, schedule_items")
        .eq("user_id", uid)
        .eq("is_active", true)
        .limit(1)
        .maybeSingle(),
      supabase
        .from("profiles")
        .select("active_plan_id")
        .eq("id", uid)
        .maybeSingle(),
      supabase
        .from("circle_members")
        .select("user_id, role, joined_at")
        .eq("circle_id", circleId)
        .order("joined_at", { ascending: true }),
    ]);

    if (!membership || !circleRow) {
      setCircle(null);
      setLoading(false);
      return;
    }

    setCircle(circleRow);
    setCurrentUserRole(membership.role);
    setNameInput(circleRow.name);
    setAvatarUrl(circleRow.avatar_url);
    const planVal = circleRow.shared_plan_id || "";
    const startDateVal =
      circleRow.shared_plan_start_date || (planVal ? formatLocalDateKey() : "");
    setSharedPlanId(planVal);
    setSharedPlanStartDate(startDateVal);
    setStartDateDraft(startDateVal);

    const memberIds = (memberRows || []).map((m) => m.user_id);
    if (memberIds.length > 0) {
      const { data: profilesData } = await supabase
        .from("profiles")
        .select("id, display_name, avatar_url")
        .in("id", memberIds);

      const profileMap = new Map(
        (profilesData || []).map((p) => [p.id, p])
      );
      setMembers(
        (memberRows || []).map((m) => {
          const p = profileMap.get(m.user_id);
          return {
            user_id: m.user_id,
            role: m.role,
            joined_at: m.joined_at,
            display_name: p?.display_name || "Member",
            avatar_url: p?.avatar_url ?? null,
          };
        })
      );
    } else {
      setMembers([]);
    }

    if (typeof window !== "undefined" && planVal) {
      const parsedShared = parseSharedPlan(planVal);
      if (parsedShared?.kind === "custom") {
        const items = Array.isArray(activeCustom?.schedule_items)
          ? (activeCustom.schedule_items as unknown as CustomScheduleSlot[])
          : [];
        const expectedTrack = parsedShared.custom.books.join(", ");
        const matchesCustom =
          Boolean(activeCustom) &&
          activeCustom?.title === parsedShared.custom.title &&
          items.length === 1 &&
          items[0]?.track === expectedTrack &&
          (items[0]?.chaptersPerDay || 1) === parsedShared.custom.chaptersPerDay;
        setMyPlanSynced(matchesCustom);
      } else {
        const activePlan = isPresetPlanId(profileRow?.active_plan_id)
          ? profileRow.active_plan_id
          : localStorage.getItem("selected_reading_plan");
        setMyPlanSynced(!activeCustom && activePlan === planVal);
      }
    } else {
      setMyPlanSynced(false);
    }

    setLoading(false);
  }, [circleId, initialUserId]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadCircleSettings();
    });
    return () => {
      active = false;
    };
  }, [loadCircleSettings]);

  async function handleAvatarUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !circle) return;

    setUploadingAvatar(true);
    setFeedback(null);
    const previousAvatarUrl = avatarUrl;
    const supabase = createClient();

    try {
      const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
      const filePath = `${circle.id}/avatar-${Date.now()}.${ext}`;

      const { error: uploadError } = await supabase.storage
        .from("circle-avatars")
        .upload(filePath, file, { upsert: true });

      if (uploadError) throw uploadError;

      const {
        data: { publicUrl },
      } = supabase.storage.from("circle-avatars").getPublicUrl(filePath);

      const { error: updateError } = await supabase
        .from("circles")
        .update({ avatar_url: publicUrl })
        .eq("id", circle.id);

      if (updateError) throw updateError;

      const oldPath = extractStorageObjectPath(
        previousAvatarUrl,
        "circle-avatars"
      );
      if (oldPath && oldPath !== filePath) {
        try {
          await supabase.storage.from("circle-avatars").remove([oldPath]);
        } catch {
          // Best-effort cleanup of replaced circle avatar
        }
      }

      setAvatarUrl(publicUrl);
      setCircle((prev) => (prev ? { ...prev, avatar_url: publicUrl } : prev));
      setFeedback({ type: "success", text: "Circle photo updated." });
      onCircleUpdated?.();
    } catch (err: unknown) {
      setFeedback({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Could not upload circle photo.",
      });
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function handleResetAvatar() {
    if (!circle || !avatarUrl || uploadingAvatar || resettingAvatar) return;

    setResettingAvatar(true);
    setFeedback(null);
    const previousAvatarUrl = avatarUrl;
    const supabase = createClient();

    try {
      const { error: updateError } = await supabase
        .from("circles")
        .update({ avatar_url: null })
        .eq("id", circle.id);

      if (updateError) throw updateError;

      const oldPath = extractStorageObjectPath(
        previousAvatarUrl,
        "circle-avatars"
      );
      if (oldPath) {
        try {
          await supabase.storage.from("circle-avatars").remove([oldPath]);
        } catch {
          // Best-effort cleanup of removed circle avatar
        }
      }

      setAvatarUrl(null);
      setCircle((prev) => (prev ? { ...prev, avatar_url: null } : prev));
      setFeedback({ type: "success", text: "Circle photo reset to default." });
      onCircleUpdated?.();
    } catch (err: unknown) {
      setFeedback({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Could not reset circle photo.",
      });
    } finally {
      setResettingAvatar(false);
    }
  }

  async function handleSaveName(e: React.FormEvent) {
    e.preventDefault();
    if (!circle || !nameInput.trim()) return;
    setSavingName(true);
    setFeedback(null);

    const supabase = createClient();
    const trimmed = nameInput.trim();
    const { error } = await supabase
      .from("circles")
      .update({ name: trimmed })
      .eq("id", circle.id);

    setSavingName(false);
    if (error) {
      setFeedback({ type: "error", text: error.message });
    } else {
      setCircle((prev) => (prev ? { ...prev, name: trimmed } : prev));
      setFeedback({ type: "success", text: "Circle name saved." });
      onCircleUpdated?.();
    }
  }

  async function handleSharedPlanChange(
    nextPlanId: string,
    nextStartDate?: string
  ) {
    if (!circle) return;
    const previousPlanId = circle.shared_plan_id || null;
    const previousStartDate = circle.shared_plan_start_date || null;
    const previousPlanTitle = previousPlanId
      ? getSharedPlanTitle(previousPlanId) || previousPlanId
      : null;
    const resolvedStartDate = nextPlanId
      ? parseLocalDateKey(nextStartDate)
        ? nextStartDate!.trim()
        : formatLocalDateKey()
      : null;

    setSharedPlanId(nextPlanId);
    setSharedPlanStartDate(resolvedStartDate || "");
    setStartDateDraft(resolvedStartDate || "");
    setSavingPlan(true);
    setFeedback(null);

    const supabase = createClient();
    const { error } = await supabase
      .from("circles")
      .update({
        shared_plan_id: nextPlanId || null,
        shared_plan_start_date: resolvedStartDate,
      })
      .eq("id", circle.id);

    setSavingPlan(false);
    if (error) {
      setSharedPlanId(previousPlanId || "");
      setSharedPlanStartDate(previousStartDate || "");
      setStartDateDraft(previousStartDate || "");
      setFeedback({ type: "error", text: error.message });
      return;
    }

    setCircle((prev) =>
      prev
        ? {
            ...prev,
            shared_plan_id: nextPlanId || null,
            shared_plan_start_date: resolvedStartDate,
          }
        : prev
    );

    if (userId) {
      await supabase.from("circle_plan_updates").insert({
        circle_id: circle.id,
        actor_id: userId,
        plan_id: nextPlanId || null,
        plan_title: nextPlanId
          ? getSharedPlanTitle(nextPlanId) || nextPlanId
          : null,
        previous_plan_id: previousPlanId,
        previous_plan_title: previousPlanTitle,
      });
    }

    const localPlan =
      typeof window !== "undefined"
        ? localStorage.getItem("selected_reading_plan")
        : null;
    setMyPlanSynced(Boolean(nextPlanId && localPlan === nextPlanId));
    setPendingPlanChange(null);
    setFeedback({
      type: "success",
      text: nextPlanId
        ? "Shared reading plan updated."
        : "Shared reading plan cleared.",
    });
    onCircleUpdated?.();
  }

  async function handleSaveStartDate() {
    if (!circle || !sharedPlanId || savingStartDate) return;
    if (!parseLocalDateKey(startDateDraft)) {
      setFeedback({ type: "error", text: "Please choose a valid start date." });
      return;
    }
    const nextDate = startDateDraft.trim();
    if (nextDate === sharedPlanStartDate) return;

    setSavingStartDate(true);
    setFeedback(null);
    const supabase = createClient();
    const { error } = await supabase
      .from("circles")
      .update({ shared_plan_start_date: nextDate })
      .eq("id", circle.id);
    setSavingStartDate(false);

    if (error) {
      setFeedback({ type: "error", text: error.message });
      return;
    }

    setSharedPlanStartDate(nextDate);
    setCircle((prev) =>
      prev ? { ...prev, shared_plan_start_date: nextDate } : prev
    );
    setFeedback({
      type: "success",
      text: `Circle plan start date updated to ${formatShortCalendarDate(nextDate)}.`,
    });
    onCircleUpdated?.();
  }

  function handleNewCirclePlanComplete(result: NewPlanResult) {
    const nextPlanId =
      result.kind === "preset" && result.presetId
        ? result.presetId
        : encodeSharedCustomPlan({
            title: result.title,
            books: result.books,
            chaptersPerDay: result.chaptersPerDay,
            restDays: result.restDays,
          });
    setPlanModalOpen(false);
    if (nextPlanId === sharedPlanId) return;
    setPendingPlanChange({
      nextPlanId,
      nextPlanTitle: getSharedPlanTitle(nextPlanId) || result.title || nextPlanId,
      startDate: formatLocalDateKey(),
    });
  }

  async function executeSyncMyPlan(
    payload: {
      parsed: ParsedSharedPlan;
      title: string;
      sequence: ChapterRef[];
      lifetimeKeys: Set<string>;
      existingPlanKeys: Set<string>;
    },
    mode: "keep" | "fresh"
  ) {
    if (!userId) return;
    setSyncingMyPlan(true);
    setFeedback(null);

    try {
      const supabase = createClient();
      if (payload.parsed.kind === "preset") {
        const presetId = payload.parsed.preset.id;
        if (typeof window !== "undefined") {
          localStorage.setItem("selected_reading_plan", presetId);
        }
        const targetPlanKey = makePlanKey("preset", presetId);
        const [{ error: profileErr }, { error: schedErr }] = await Promise.all([
          supabase
            .from("profiles")
            .update({ active_plan_id: presetId, plan_resting: false })
            .eq("id", userId),
          supabase
            .from("custom_schedules")
            .update({ is_active: false })
            .eq("user_id", userId),
        ]);
        if (profileErr) throw profileErr;
        if (schedErr) throw schedErr;

        if (mode === "fresh") {
          const { error: delErr } = await supabase
            .from("plan_chapter_progress")
            .delete()
            .eq("user_id", userId)
            .eq("plan_key", targetPlanKey);
          if (delErr) throw delErr;
        } else {
          const rows = buildKeepFinishedChapterRows(
            userId,
            targetPlanKey,
            payload.sequence,
            payload.lifetimeKeys,
            payload.existingPlanKeys
          );
          if (rows.length > 0) {
            const { error: upsertErr } = await supabase
              .from("plan_chapter_progress")
              .upsert(rows, { onConflict: "user_id,plan_key,book,chapter" });
            if (upsertErr) throw upsertErr;
          }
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
            track: payload.parsed.custom.books.join(", "),
            chaptersPerDay: payload.parsed.custom.chaptersPerDay,
          },
        ];
        const { data: inserted, error } = await supabase
          .from("custom_schedules")
          .insert({
            user_id: userId,
            title: payload.parsed.custom.title,
            rest_days: payload.parsed.custom.restDays,
            schedule_items: items as unknown as Json,
            is_active: true,
          })
          .select("id")
          .single();
        if (error || !inserted) throw error ?? new Error("Could not save plan.");

        const { error: profileErr } = await supabase
          .from("profiles")
          .update({ plan_resting: false })
          .eq("id", userId);
        if (profileErr) throw profileErr;

        if (mode === "keep") {
          const rows = buildKeepFinishedChapterRows(
            userId,
            makePlanKey("custom", inserted.id),
            payload.sequence,
            payload.lifetimeKeys,
            payload.existingPlanKeys
          );
          if (rows.length > 0) {
            const { error: upsertErr } = await supabase
              .from("plan_chapter_progress")
              .upsert(rows, { onConflict: "user_id,plan_key,book,chapter" });
            if (upsertErr) throw upsertErr;
          }
        }
      }

      setMyPlanSynced(true);
      setFeedback({
        type: "success",
        text: `Synced your reading plan to ${payload.title}.`,
      });
    } catch (err: unknown) {
      setFeedback({
        type: "error",
        text:
          err instanceof Error ? err.message : "Could not sync reading plan.",
      });
    } finally {
      setPendingSyncSwitch(null);
      setSyncingMyPlan(false);
    }
  }

  async function handleSyncMyPlan() {
    if (!userId || !sharedPlanId) return;
    const parsed = parseSharedPlan(sharedPlanId);
    if (!parsed) return;
    setSyncingMyPlan(true);
    setFeedback(null);

    try {
      const supabase = createClient();
      const title =
        parsed.kind === "preset" ? parsed.preset.title : parsed.custom.title;
      const sequence =
        parsed.kind === "preset"
          ? parsed.preset.sequence
          : resolveTrackSequence(parsed.custom.books.join(", "));
      const lookupPlanKey =
        parsed.kind === "preset"
          ? makePlanKey("preset", parsed.preset.id)
          : makePlanKey("circle", circleId);

      const [{ data: lifetimeRows }, { data: planRows }] = await Promise.all([
        supabase
          .from("reading_progress")
          .select("book, chapter")
          .eq("user_id", userId),
        supabase
          .from("plan_chapter_progress")
          .select("book, chapter")
          .eq("user_id", userId)
          .eq("plan_key", lookupPlanKey),
      ]);

      const lifetimeKeys = new Set<string>(
        (lifetimeRows || []).map((r) => chapterKey(r.book, r.chapter))
      );
      const existingPlanKeys = new Set<string>(
        (planRows || []).map((r) => chapterKey(r.book, r.chapter))
      );
      const overlap = countOverlappingFinishedChapters(
        sequence,
        lifetimeKeys,
        existingPlanKeys
      );

      if (overlap.shouldPrompt) {
        setPendingSyncSwitch({
          parsed,
          title,
          sequence,
          lifetimeKeys,
          existingPlanKeys,
          overlapCount: overlap.overlapCount,
          totalChapters: overlap.totalChapters,
        });
        setSyncingMyPlan(false);
        return;
      }

      await executeSyncMyPlan(
        { parsed, title, sequence, lifetimeKeys, existingPlanKeys },
        "fresh"
      );
    } catch (err: unknown) {
      setFeedback({
        type: "error",
        text:
          err instanceof Error ? err.message : "Could not sync reading plan.",
      });
      setSyncingMyPlan(false);
    }
  }

  async function handleRotateInviteCode() {
    if (!circle) return;
    setRotatingCode(true);
    setFeedback(null);

    const supabase = createClient();
    const nextCode = generateInviteCode(circle.invite_code);
    const { error } = await supabase
      .from("circles")
      .update({ invite_code: nextCode })
      .eq("id", circle.id);

    setRotatingCode(false);
    setConfirmingRotate(false);
    if (error) {
      setFeedback({ type: "error", text: error.message });
      return;
    }

    setCircle((prev) => (prev ? { ...prev, invite_code: nextCode } : prev));
    setFeedback({
      type: "success",
      text: "Invite code rotated. Previous code is no longer valid.",
    });
    onCircleUpdated?.();
  }

  async function handleRemoveMember(member: CircleMemberRow) {
    if (!circle) return;
    setRemovingMemberId(member.user_id);
    setFeedback(null);

    const supabase = createClient();
    const { error } = await supabase
      .from("circle_members")
      .delete()
      .eq("circle_id", circle.id)
      .eq("user_id", member.user_id);

    setRemovingMemberId(null);
    setConfirmingRemoveId(null);
    if (error) {
      setFeedback({ type: "error", text: error.message });
      return;
    }

    setMembers((prev) => prev.filter((m) => m.user_id !== member.user_id));
    setFeedback({
      type: "success",
      text: `Removed ${member.display_name} from ${circle.name}.`,
    });
    onCircleUpdated?.();
  }

  async function handleLeaveCircle() {
    if (!circle || !userId) return;

    const leaveMode = getLeaveCircleMode({
      currentUserId: userId,
      createdBy: circle.created_by,
      members,
    });
    const eligibleSuccessors = getEligibleSuccessors(members, userId);
    const validationError = validateLeaveCircleSelection({
      mode: leaveMode,
      successorUserId: selectedSuccessorId,
      eligibleSuccessors,
    });

    if (validationError) {
      setFeedback({ type: "error", text: validationError });
      return;
    }

    setLeavingCircle(true);
    setFeedback(null);

    try {
      const supabase = createClient();

      const { error } = await supabase.rpc("leave_circle", {
        target_circle_id: circle.id,
        successor_user_id:
          leaveMode === "transfer_required" ? selectedSuccessorId : null,
      });

      if (error) {
        setFeedback({ type: "error", text: error.message });
        return;
      }

      if (leaveMode === "last_member" && circle.avatar_url) {
        const oldPath = extractStorageObjectPath(
          circle.avatar_url,
          "circle-avatars"
        );
        if (oldPath) {
          try {
            await supabase.storage.from("circle-avatars").remove([oldPath]);
          } catch {
            // Best-effort storage cleanup after circle deletion
          }
        }
      }

      if (typeof window !== "undefined") {
        try {
          if (localStorage.getItem("active_circle_id") === circle.id) {
            localStorage.removeItem("active_circle_id");
          }
        } catch {
          // Ignore storage errors
        }
      }

      router.push("/social");
      router.refresh();
    } finally {
      setLeavingCircle(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-5">
        <QuietPageHeader
          title="Circle Settings"
          backHref={onBack ? undefined : `/circles/${circleId}`}
          onBack={onBack}
          backLabel="Back to Circle"
          showThemeSettings={!onBack}
        />
        <div className="p-8 bg-white border border-[#E6E1D6] rounded-2xl flex items-center justify-center text-xs text-[#6B7280]">
          <Loader2 className="w-4 h-4 animate-spin mr-2" />
          Loading circle settings...
        </div>
      </div>
    );
  }

  if (!circle) {
    return (
      <div className="space-y-5">
        <QuietPageHeader
          title="Circle Settings"
          backHref={onBack ? undefined : "/social"}
          onBack={onBack}
          backLabel="Back to Social"
          showThemeSettings={!onBack}
        />
        <div className="bg-white border border-[#E6E1D6] rounded-2xl p-6 text-center space-y-3">
          <p className="font-editorial text-lg font-medium text-[#1F2937]">
            Circle Not Found
          </p>
          <p className="text-xs text-[#6B7280]">
            You may not be a member of this circle.
          </p>
          <Link
            href="/social"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#4A6B5D] hover:bg-[#3D5A4E] dark:bg-[#63826A] dark:hover:bg-[#7C9A82] text-white text-xs font-medium transition-colors"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>Back to Social</span>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <QuietPageHeader
        title="Circle Settings"
        backHref={onBack ? undefined : `/circles/${circle.id}`}
        onBack={onBack}
        backLabel="Back to Circle"
        showThemeSettings={!onBack}
      />

      {feedback && (
        <div
          className={`px-4 py-2.5 rounded-2xl text-xs font-medium border ${
            feedback.type === "success"
              ? "bg-[#EBF1EE] border-[#CFE0D6] text-[#3D5A4E]"
              : "bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-900/50 text-red-700 dark:text-red-300"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* 1. Circle Avatar & Name */}
      <section className="bg-white dark:bg-[#1C1C1A] border border-[#E6E1D6] dark:border-[#2C2C28] rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-4">
          <label className="relative cursor-pointer group shrink-0">
            <Avatar
              name={circle.name}
              avatarUrl={avatarUrl}
              editorial
              className="w-16 h-16 ring-2 ring-[#E6E1D6] dark:ring-[#2E2E2B] group-hover:ring-[#4A6B5D] dark:bg-[#212B25] dark:text-[#7C9A82] text-lg transition-all"
            />
            <span className="absolute -bottom-0.5 -right-0.5 w-6 h-6 rounded-full bg-[#4A6B5D] dark:bg-[#63826A] text-white flex items-center justify-center shadow-xs">
              {uploadingAvatar ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <Camera className="w-3 h-3" />
              )}
            </span>
            <input
              type="file"
              accept="image/*"
              onChange={handleAvatarUpload}
              disabled={uploadingAvatar || resettingAvatar}
              className="hidden"
            />
          </label>

          <div className="min-w-0 flex-1">
            <p className="font-editorial text-lg font-medium text-[#1F2937] dark:text-[#F3F2EE] truncate">
              {circle.name}
            </p>
            <p className="text-[11px] text-[#4A6B5D] dark:text-[#7C9A82] font-medium mt-0.5">
              Tap avatar to upload circle photo
            </p>
            {avatarUrl && (
              <button
                type="button"
                onClick={handleResetAvatar}
                disabled={uploadingAvatar || resettingAvatar}
                className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-[#6B7280] dark:text-[#A1A19A] hover:text-red-600 dark:hover:text-red-400 transition-colors cursor-pointer disabled:opacity-50"
              >
                <RotateCcw className="w-3 h-3" />
                <span>
                  {resettingAvatar ? "Resetting..." : "Reset to default"}
                </span>
              </button>
            )}
          </div>
        </div>

        <form onSubmit={handleSaveName} className="flex gap-2 pt-1">
          <input
            type="text"
            required
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            placeholder="Circle name"
            className="flex-1 px-3.5 py-2 rounded-xl border border-[#E6E1D6] dark:border-[#2C2C28] bg-[#FAF9F6] dark:bg-[#141413] text-xs text-[#1F2937] dark:text-[#F3F2EE] focus:outline-none focus:border-[#4A6B5D] dark:focus:border-[#7C9A82]"
          />
          <button
            type="submit"
            disabled={savingName || !nameInput.trim()}
            className="px-4 py-2 rounded-xl bg-[#4A6B5D] hover:bg-[#3D5A4E] dark:bg-[#63826A] dark:hover:bg-[#7C9A82] text-white text-xs font-medium transition-colors cursor-pointer disabled:opacity-60"
          >
            {savingName ? "Saving..." : "Save"}
          </button>
        </form>
      </section>

      {/* 2. Invite Code */}
      <section className="bg-white dark:bg-[#1C1C1A] border border-[#E6E1D6] dark:border-[#2C2C28] rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#A1A19A]">
            Circle Invite Code
          </span>
          {(circle.created_by === userId || currentUserRole === "leader") &&
            !confirmingRotate && (
              <button
                type="button"
                onClick={() => setConfirmingRotate(true)}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#4A6B5D] dark:text-[#7C9A82] hover:underline cursor-pointer"
              >
                <RotateCw className="w-3 h-3" />
                <span>Rotate Code</span>
              </button>
            )}
        </div>
        <div className="flex items-center justify-between bg-[#F4F1EA] dark:bg-[#141413] border border-[#E6E1D6] dark:border-[#2C2C28] rounded-xl px-3.5 py-2.5">
          <span className="font-mono text-sm font-semibold tracking-widest text-[#1F2937] dark:text-[#F3F2EE]">
            {circle.invite_code}
          </span>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard.writeText(circle.invite_code);
              setCopiedCode(true);
              if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
              copiedTimerRef.current = setTimeout(() => {
                setCopiedCode(false);
                copiedTimerRef.current = null;
              }, 2000);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-[#1C1C1A] border border-[#E6E1D6] dark:border-[#2C2C28] text-xs font-semibold text-[#4A6B5D] dark:text-[#7C9A82] hover:bg-[#EBF1EE] dark:hover:bg-[#202923] transition-colors cursor-pointer"
          >
            {copiedCode ? (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Copy Code</span>
              </>
            )}
          </button>
        </div>

        {confirmingRotate && (
          <div className="p-3 rounded-xl bg-[#FAF9F6] dark:bg-[#141413] border border-[#E6E1D6] dark:border-[#2C2C28] space-y-2.5">
            <p className="text-xs text-[#6B7280] dark:text-[#A1A19A] leading-relaxed">
              Generate a new invite code? The current code{" "}
              <span className="font-mono font-semibold text-[#1F2937] dark:text-[#F3F2EE]">
                {circle.invite_code}
              </span>{" "}
              will stop working immediately.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={rotatingCode}
                onClick={() => setConfirmingRotate(false)}
                className="py-2 px-3 rounded-lg bg-white dark:bg-[#1C1C1A] border border-[#E6E1D6] dark:border-[#2C2C28] text-xs font-medium text-[#1F2937] dark:text-[#F3F2EE] hover:bg-[#F4F1EA] dark:hover:bg-[#252522] transition-colors cursor-pointer disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={rotatingCode}
                onClick={handleRotateInviteCode}
                className="py-2 px-3 rounded-lg bg-[#4A6B5D] hover:bg-[#3D5A4E] dark:bg-[#63826A] dark:hover:bg-[#7C9A82] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
              >
                {rotatingCode && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                )}
                <span>{rotatingCode ? "Rotating..." : "Confirm Rotate"}</span>
              </button>
            </div>
          </div>
        )}
      </section>

      {/* 3. Shared Reading Plan */}
      <section className="bg-white dark:bg-[#1C1C1A] border border-[#E6E1D6] dark:border-[#2C2C28] rounded-2xl p-5 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[#4A6B5D] dark:text-[#7C9A82]" />
            <h2 className="font-editorial text-base font-semibold text-[#1F2937] dark:text-[#F3F2EE]">
              Shared Reading Plan
            </h2>
          </div>
          {sharedPlanId && (
            <button
              type="button"
              disabled={savingPlan}
              onClick={() =>
                setPendingPlanChange({
                  nextPlanId: "",
                  nextPlanTitle: "",
                  startDate: "",
                })
              }
              className="text-xs font-medium text-[#6B7280] dark:text-[#A1A19A] hover:text-red-600 dark:hover:text-red-400 transition-colors cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border border-[#E6E1D6] dark:border-[#2C2C28] bg-[#FAF9F6] dark:bg-[#141413]">
          <div className="min-w-0">
            <p className="text-sm font-medium text-[#1F2937] dark:text-[#F3F2EE] truncate">
              {sharedPlanId
                ? getSharedPlanTitle(sharedPlanId)
                : "No shared plan"}
            </p>
            {(() => {
              const parsed = parseSharedPlan(sharedPlanId);
              if (!parsed || parsed.kind !== "custom") return null;
              const restStr = parsed.custom.restDays
                .map((d) => WEEKDAYS.find((w) => w.day === d)?.short || "")
                .filter(Boolean)
                .join(", ");
              return (
                <p className="text-[11px] text-[#6B7280] dark:text-[#A1A19A]">
                  {parsed.custom.chaptersPerDay} ch/day
                  {restStr ? ` · Rest: ${restStr}` : ""}
                </p>
              );
            })()}
          </div>
          <button
            type="button"
            disabled={savingPlan}
            onClick={() => setPlanModalOpen(true)}
            className="px-3 py-1.5 rounded-lg border border-[#E6E1D6] dark:border-[#2C2C28] bg-white dark:bg-[#1C1C1A] text-xs font-semibold text-[#4A6B5D] dark:text-[#7C9A82] hover:bg-[#EBF1EE] dark:hover:bg-[#202923] transition-colors shrink-0 cursor-pointer"
          >
            {sharedPlanId ? "Change" : "+ Set Plan"}
          </button>
        </div>

        {sharedPlanId && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border border-[#E6E1D6] dark:border-[#2C2C28] bg-[#FAF9F6] dark:bg-[#141413]">
            <div className="min-w-0">
              <label
                htmlFor="circle-plan-start-date"
                className="block text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#A1A19A]"
              >
                Shared Start Date
              </label>
              <p className="text-[11px] text-[#6B7280] dark:text-[#A1A19A]">
                Everyone reads the same chapter each day from this date
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <input
                id="circle-plan-start-date"
                type="date"
                value={startDateDraft}
                onChange={(e) => setStartDateDraft(e.target.value)}
                disabled={savingStartDate || savingPlan}
                className="px-2.5 py-1.5 rounded-lg border border-[#E6E1D6] dark:border-[#2C2C28] bg-white dark:bg-[#1C1C1A] text-xs text-[#1F2937] dark:text-[#F3F2EE] focus:outline-none focus:border-[#4A6B5D] dark:focus:border-[#7C9A82]"
              />
              {startDateDraft && startDateDraft !== sharedPlanStartDate && (
                <>
                  <button
                    type="button"
                    disabled={savingStartDate || savingPlan}
                    onClick={() => setStartDateDraft(sharedPlanStartDate)}
                    className="px-2.5 py-1.5 rounded-lg border border-[#E6E1D6] dark:border-[#2C2C28] bg-white dark:bg-[#1C1C1A] text-xs font-medium text-[#6B7280] dark:text-[#A1A19A] hover:bg-[#F4F1EA] dark:hover:bg-[#252522] hover:text-[#1F2937] dark:hover:text-[#F3F2EE] transition-colors cursor-pointer disabled:opacity-60"
                  >
                    Discard
                  </button>
                  <button
                    type="button"
                    disabled={savingStartDate || savingPlan}
                    onClick={() => void handleSaveStartDate()}
                    className="px-3 py-1.5 rounded-lg bg-[#4A6B5D] hover:bg-[#3D5A4E] dark:bg-[#63826A] dark:hover:bg-[#7C9A82] text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {savingStartDate ? "Saving..." : "Save"}
                  </button>
                </>
              )}
            </div>
          </div>
        )}

        {sharedPlanId && (
          <button
            type="button"
            disabled={syncingMyPlan}
            onClick={handleSyncMyPlan}
            className={`w-full py-2.5 px-4 rounded-xl text-xs font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer ${
              myPlanSynced
                ? "bg-[#EBF1EE] border border-[#CFE0D6] text-[#3D5A4E]"
                : "bg-[#4A6B5D] hover:bg-[#3D5A4E] dark:bg-[#63826A] dark:hover:bg-[#7C9A82] text-white"
            }`}
          >
            {syncingMyPlan ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : myPlanSynced ? (
              <Check className="w-3.5 h-3.5" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" />
            )}
            <span>
              {myPlanSynced
                ? "Synced with Your Plan"
                : "Sync My Plan to Circle"}
            </span>
          </button>
        )}

        {pendingPlanChange && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Confirm shared reading plan change"
            className="p-3.5 rounded-xl bg-[#FAF9F6] dark:bg-[#141413] border border-[#CFE0D6] dark:border-[#36493C] space-y-2.5"
          >
            <p className="text-xs font-semibold text-[#1F2937] dark:text-[#F3F2EE]">
              {pendingPlanChange.nextPlanId
                ? sharedPlanId
                  ? "Change Circle's shared plan?"
                  : "Set Circle's shared plan?"
                : "Clear Circle's shared plan?"}
            </p>
            <p className="text-xs text-[#6B7280] dark:text-[#A1A19A] leading-relaxed">
              {pendingPlanChange.nextPlanId
                ? sharedPlanId
                  ? `Change ${circle.name}'s plan from "${getSharedPlanTitle(sharedPlanId) || sharedPlanId}" to "${pendingPlanChange.nextPlanTitle}"? All ${members.length} ${members.length === 1 ? "member" : "members"} will be notified.`
                  : `Set ${circle.name}'s shared plan to "${pendingPlanChange.nextPlanTitle}"? All ${members.length} ${members.length === 1 ? "member" : "members"} will be notified.`
                : `Remove "${getSharedPlanTitle(sharedPlanId) || sharedPlanId}" as ${circle.name}'s shared plan? All ${members.length} ${members.length === 1 ? "member" : "members"} will be notified.`}
            </p>
            {pendingPlanChange.nextPlanId && (
              <div className="flex items-center justify-between gap-3 pt-0.5">
                <label
                  htmlFor="pending-circle-start-date"
                  className="text-xs font-medium text-[#1F2937] dark:text-[#F3F2EE]"
                >
                  Start date
                </label>
                <input
                  id="pending-circle-start-date"
                  type="date"
                  value={pendingPlanChange.startDate}
                  onChange={(e) =>
                    setPendingPlanChange((prev) =>
                      prev ? { ...prev, startDate: e.target.value } : prev
                    )
                  }
                  disabled={savingPlan}
                  className="px-2.5 py-1.5 rounded-lg border border-[#E6E1D6] dark:border-[#2C2C28] bg-white dark:bg-[#1C1C1A] text-xs text-[#1F2937] dark:text-[#F3F2EE] focus:outline-none focus:border-[#4A6B5D] dark:focus:border-[#7C9A82]"
                />
              </div>
            )}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={savingPlan}
                onClick={() => setPendingPlanChange(null)}
                className="py-2 px-3 rounded-lg bg-white dark:bg-[#1C1C1A] border border-[#E6E1D6] dark:border-[#2C2C28] text-xs font-medium text-[#1F2937] dark:text-[#F3F2EE] hover:bg-[#F4F1EA] dark:hover:bg-[#252522] transition-colors cursor-pointer disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingPlan}
                onClick={() =>
                  void handleSharedPlanChange(
                    pendingPlanChange.nextPlanId,
                    pendingPlanChange.startDate
                  )
                }
                className="py-2 px-3 rounded-lg bg-[#4A6B5D] hover:bg-[#3D5A4E] dark:bg-[#63826A] dark:hover:bg-[#7C9A82] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
              >
                {savingPlan && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>
                  {savingPlan
                    ? "Saving..."
                    : pendingPlanChange.nextPlanId
                      ? "Confirm Change"
                      : "Confirm Clear"}
                </span>
              </button>
            </div>
          </div>
        )}
      </section>

      <NewPlanFlow
        open={planModalOpen}
        mode="circle"
        saving={savingPlan}
        initialPresetId={
          sharedPlanId === "gospels-psalms" ? "gospels-psalms" : "nt-90"
        }
        onClose={() => setPlanModalOpen(false)}
        onComplete={handleNewCirclePlanComplete}
      />

      {/* 4. Members */}
      <section className="bg-white dark:bg-[#1C1C1A] border border-[#E6E1D6] dark:border-[#2C2C28] rounded-2xl p-5 space-y-3.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[#4A6B5D] dark:text-[#7C9A82]" />
            <h2 className="font-editorial text-base font-semibold text-[#1F2937] dark:text-[#F3F2EE]">
              Members ({members.length})
            </h2>
          </div>
        </div>

        <div className="divide-y divide-[#F0ECE3] dark:divide-[#2C2C28]">
          {members.map((member) => {
            const isCreator = member.user_id === circle.created_by;
            const isSelf = member.user_id === userId;
            const isAdmin =
              circle.created_by === userId || currentUserRole === "leader";
            const canRemove = isAdmin && !isSelf && !isCreator;
            const isConfirming = confirmingRemoveId === member.user_id;
            const isRemoving = removingMemberId === member.user_id;

            return (
              <div key={member.user_id} className="py-2.5 first:pt-0 last:pb-0 space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Avatar
                      name={member.display_name}
                      avatarUrl={member.avatar_url}
                      className="w-8 h-8 dark:bg-[#212B25] dark:text-[#7C9A82] text-xs"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[#1F2937] dark:text-[#F3F2EE] truncate">
                        {member.display_name}
                        {isSelf ? " (You)" : ""}
                      </p>
                      <p className="text-[11px] text-[#6B7280] dark:text-[#A1A19A]">
                        {isCreator
                          ? "Creator"
                          : member.role === "leader"
                          ? "Leader"
                          : "Member"}
                      </p>
                    </div>
                  </div>

                  {canRemove && !isConfirming && (
                    <button
                      type="button"
                      onClick={() => setConfirmingRemoveId(member.user_id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E6E1D6] dark:border-[#2C2C28] text-[11px] font-medium text-[#6B7280] dark:text-[#A1A19A] hover:text-red-600 dark:hover:text-red-400 hover:border-red-200 dark:hover:border-red-900/50 transition-colors cursor-pointer shrink-0"
                    >
                      <UserMinus className="w-3 h-3" />
                      <span>Remove</span>
                    </button>
                  )}
                </div>

                {isConfirming && (
                  <div className="p-3 rounded-xl bg-[#FAF9F6] dark:bg-[#141413] border border-[#E6E1D6] dark:border-[#2C2C28] space-y-2">
                    <p className="text-xs text-[#6B7280] dark:text-[#A1A19A]">
                      Remove{" "}
                      <strong className="text-[#1F2937] dark:text-[#F3F2EE]">
                        {member.display_name}
                      </strong>{" "}
                      from {circle.name}?
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={isRemoving}
                        onClick={() => setConfirmingRemoveId(null)}
                        className="py-1.5 px-3 rounded-lg bg-white dark:bg-[#1C1C1A] border border-[#E6E1D6] dark:border-[#2C2C28] text-xs font-medium text-[#1F2937] dark:text-[#F3F2EE] hover:bg-[#F4F1EA] dark:hover:bg-[#252522] transition-colors cursor-pointer disabled:opacity-60"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={isRemoving}
                        onClick={() => handleRemoveMember(member)}
                        className="py-1.5 px-3 rounded-lg bg-red-600 hover:bg-red-700 dark:bg-red-700 dark:hover:bg-red-600 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
                      >
                        {isRemoving && (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        )}
                        <span>{isRemoving ? "Removing..." : "Confirm Remove"}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 5. Leave Circle */}
      {(() => {
        const leaveMode = userId
          ? getLeaveCircleMode({
              currentUserId: userId,
              createdBy: circle.created_by,
              members,
            })
          : "standard";
        const eligibleSuccessors = userId
          ? getEligibleSuccessors(members, userId)
          : [];
        const confirmDisabled =
          leavingCircle ||
          (leaveMode === "transfer_required" && !selectedSuccessorId);

        const confirmLabel =
          leaveMode === "last_member"
            ? leavingCircle
              ? "Deleting..."
              : "Delete & Leave"
            : leaveMode === "transfer_required"
            ? leavingCircle
              ? "Transferring..."
              : "Transfer & Leave"
            : leavingCircle
            ? "Leaving..."
            : "Confirm Leave";

        return (
          <section className="bg-white dark:bg-[#1C1C1A] border border-[#E6E1D6] dark:border-[#2C2C28] rounded-2xl p-5 space-y-3">
            {!confirmingLeave ? (
              <button
                type="button"
                onClick={() => {
                  setSelectedSuccessorId("");
                  setConfirmingLeave(true);
                }}
                className="w-full py-2.5 px-4 rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50/70 dark:bg-red-950/20 hover:bg-red-50 dark:hover:bg-red-950/40 text-red-700 dark:text-red-300 text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>
                  {leaveMode === "last_member"
                    ? "Leave & Delete Circle"
                    : "Leave Circle"}
                </span>
              </button>
            ) : (
              <div className="space-y-3">
                {leaveMode === "last_member" ? (
                  <p className="text-xs text-[#6B7280] dark:text-[#A1A19A] leading-relaxed">
                    You are the last member of{" "}
                    <strong className="text-[#1F2937] dark:text-[#F3F2EE]">
                      {circle.name}
                    </strong>
                    . Leaving will permanently delete this circle and its shared
                    history.
                  </p>
                ) : leaveMode === "transfer_required" ? (
                  <button
                    type="button"
                    disabled={leavingCircle}
                    aria-label="Select new circle leader"
                    aria-haspopup="dialog"
                    aria-expanded={leaderSheetOpen}
                    onClick={() => setLeaderSheetOpen(true)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6E1D6] dark:border-[#2C2C28] bg-white dark:bg-[#141413] hover:bg-[#F4F1EA] dark:hover:bg-[#252522] flex items-center justify-between gap-2 text-xs font-medium text-[#1F2937] dark:text-[#F3F2EE] transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <span
                      className={
                        selectedSuccessorId
                          ? "text-[#1F2937] dark:text-[#F3F2EE] font-semibold truncate"
                          : "text-[#6B7280] dark:text-[#A1A19A] truncate"
                      }
                    >
                      {eligibleSuccessors.find(
                        (m) => m.user_id === selectedSuccessorId
                      )?.display_name ?? "Select a new leader..."}
                    </span>
                    <ChevronDown className="w-3.5 h-3.5 text-[#4A6B5D] dark:text-[#7C9A82] shrink-0" />
                  </button>
                ) : (
                  <p className="text-xs text-[#6B7280] dark:text-[#A1A19A] leading-relaxed">
                    Leave{" "}
                    <strong className="text-[#1F2937] dark:text-[#F3F2EE]">
                      {circle.name}
                    </strong>
                    ? You will need an invite code to rejoin later.
                  </p>
                )}

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={leavingCircle}
                    onClick={() => {
                      setConfirmingLeave(false);
                      setSelectedSuccessorId("");
                      setLeaderSheetOpen(false);
                    }}
                    className="py-2.5 px-4 rounded-xl bg-[#F4F1EA] dark:bg-[#252522] hover:bg-[#EAE5DA] dark:hover:bg-[#2E2E2B] border border-[#E6E1D6] dark:border-[#2C2C28] text-xs font-medium text-[#1F2937] dark:text-[#F3F2EE] transition-colors cursor-pointer disabled:opacity-60"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={confirmDisabled}
                    onClick={handleLeaveCircle}
                    className="py-2.5 px-4 rounded-xl bg-red-600 hover:bg-red-700 dark:bg-red-700 dark:hover:bg-red-600 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {leavingCircle && (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    )}
                    <span>{confirmLabel}</span>
                  </button>
                </div>
              </div>
            )}

            {leaderSheetOpen && (
              <div
                className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-0 sm:p-4"
                onClick={() => setLeaderSheetOpen(false)}
              >
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-label="Select New Leader"
                  onClick={(e) => e.stopPropagation()}
                  className="w-full sm:max-w-md bg-[#FAF9F6] dark:bg-[#1E1E1C] border border-[#E6E1D6] dark:border-[#2C2C28] rounded-t-3xl sm:rounded-2xl shadow-xl max-h-[82vh] flex flex-col overflow-hidden"
                >
                  <div className="w-10 h-1 rounded-full bg-[#E6E1D6] dark:bg-[#2C2C28] mx-auto mt-2.5 sm:hidden shrink-0" />

                  <div className="px-5 py-3.5 border-b border-[#E6E1D6] dark:border-[#2C2C28] flex items-center justify-between gap-3 shrink-0">
                    <h2 className="font-editorial text-lg font-medium text-[#1F2937] dark:text-[#F3F2EE]">
                      Select New Leader
                    </h2>
                    <button
                      type="button"
                      onClick={() => setLeaderSheetOpen(false)}
                      aria-label="Close selector"
                      className="p-1.5 rounded-full text-[#6B7280] dark:text-[#A1A19A] hover:text-[#1F2937] dark:hover:text-[#F3F2EE] hover:bg-[#F4F1EA] dark:hover:bg-[#252522] transition-colors cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="p-4 overflow-y-auto flex-1 space-y-2">
                    {eligibleSuccessors.map((member) => {
                      const isActive = member.user_id === selectedSuccessorId;
                      return (
                        <button
                          key={member.user_id}
                          type="button"
                          onClick={() => {
                            setSelectedSuccessorId(member.user_id);
                            setLeaderSheetOpen(false);
                          }}
                          className={`w-full min-h-[52px] px-4 py-3 rounded-xl border flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                            isActive
                              ? "bg-[#EBF1EE] dark:bg-[#202923] border-[#CFE0D6] dark:border-[#2F4136] text-[#4A6B5D] dark:text-[#7C9A82]"
                              : "bg-white dark:bg-[#252522] border-[#E6E1D6] dark:border-[#2C2C28] text-[#1F2937] dark:text-[#F3F2EE] hover:bg-[#F4F1EA] dark:hover:bg-[#2E2E2B]"
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Avatar
                              name={member.display_name}
                              avatarUrl={member.avatar_url}
                              className="w-8 h-8 dark:bg-[#212B25] dark:text-[#7C9A82] text-xs"
                            />
                            <div className="min-w-0">
                              <div className="text-xs font-semibold truncate">
                                {member.display_name}
                              </div>
                              <div className="text-[11px] text-[#6B7280] dark:text-[#A1A19A]">
                                {member.role === "leader" ? "Leader" : "Member"}
                              </div>
                            </div>
                          </div>
                          {isActive && <Check className="w-4 h-4 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </section>
        );
      })()}

      <SwitchPlanModal
        open={Boolean(pendingSyncSwitch)}
        planTitle={pendingSyncSwitch?.title ?? ""}
        overlapCount={pendingSyncSwitch?.overlapCount ?? 0}
        totalChapters={pendingSyncSwitch?.totalChapters ?? 0}
        saving={syncingMyPlan}
        onKeepFinished={() => {
          if (pendingSyncSwitch) {
            return executeSyncMyPlan(pendingSyncSwitch, "keep");
          }
        }}
        onStartFresh={() => {
          if (pendingSyncSwitch) {
            return executeSyncMyPlan(pendingSyncSwitch, "fresh");
          }
        }}
        onCancel={() => {
          if (!syncingMyPlan) setPendingSyncSwitch(null);
        }}
      />
    </div>
  );
}
