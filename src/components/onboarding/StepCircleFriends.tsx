"use client";

import { useEffect, useState } from "react";
import { Check, Copy, Loader2, UserPlus, Users } from "lucide-react";
import { generateInviteCode } from "@/lib/circle/invite-code";
import { createClient } from "@/lib/supabase/client";

interface StepCircleFriendsProps {
  userId: string;
}

export default function StepCircleFriends({ userId }: StepCircleFriendsProps) {
  const [circleTab, setCircleTab] = useState<"join" | "create">("join");
  const [inviteCode, setInviteCode] = useState("");
  const [circleName, setCircleName] = useState("");
  const [creatorIsLeader, setCreatorIsLeader] = useState(false);
  const [circleBusy, setCircleBusy] = useState(false);
  const [circleFeedback, setCircleFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [myFriendCode, setMyFriendCode] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [friendCodeInput, setFriendCodeInput] = useState("");
  const [friendBusy, setFriendBusy] = useState(false);
  const [friendFeedback, setFriendFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    const supabase = createClient();
    supabase.rpc("get_my_friend_code").then(({ data }) => {
      if (active && data) {
        setMyFriendCode(data);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  async function handleJoinCircle() {
    const code = inviteCode.trim().toUpperCase();
    if (!code || circleBusy) return;
    setCircleBusy(true);
    setCircleFeedback(null);

    const supabase = createClient();
    try {
      const { data, error } = await supabase.rpc("join_circle_by_code", {
        code,
      });
      if (error) throw error;

      const result = data as {
        circle_id: string;
        name: string;
        already_member?: boolean;
      };
      setInviteCode("");
      setCircleFeedback({
        type: "success",
        text: result.already_member
          ? `Already in "${result.name}".`
          : `Joined "${result.name}"!`,
      });
    } catch (err: unknown) {
      setCircleFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Could not join circle.",
      });
    } finally {
      setCircleBusy(false);
    }
  }

  async function handleCreateCircle() {
    const trimmed = circleName.trim();
    if (!trimmed || circleBusy) return;
    setCircleBusy(true);
    setCircleFeedback(null);

    const supabase = createClient();
    const code = generateInviteCode();

    try {
      const { data: created, error: createError } = await supabase
        .from("circles")
        .insert({
          name: trimmed,
          invite_code: code,
          created_by: userId,
          max_members: 12,
        })
        .select("id, name, invite_code")
        .single();

      if (createError) throw createError;

      const { error: memberError } = await supabase
        .from("circle_members")
        .insert({
          circle_id: created.id,
          user_id: userId,
          role: creatorIsLeader ? "leader" : "member",
        });

      if (memberError) throw memberError;

      setCircleName("");
      setCreatorIsLeader(false);
      setCircleFeedback({
        type: "success",
        text: `Created "${created.name}" · Invite code: ${created.invite_code}`,
      });
    } catch (err: unknown) {
      setCircleFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Could not create circle.",
      });
    } finally {
      setCircleBusy(false);
    }
  }

  async function handleCopyFriendCode() {
    if (!myFriendCode || typeof navigator === "undefined") return;
    try {
      await navigator.clipboard.writeText(myFriendCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // Clipboard blocked
    }
  }

  async function handleAddFriend() {
    const trimmed = friendCodeInput.trim();
    if (!trimmed || friendBusy) return;
    setFriendBusy(true);
    setFriendFeedback(null);

    const supabase = createClient();
    try {
      const { data, error } = await supabase.rpc(
        "send_friend_request_by_code",
        { code: trimmed }
      );
      if (error) throw error;

      const res = data as {
        display_name: string;
        status: "pending" | "accepted";
        direction: "outgoing" | "incoming";
        already_exists: boolean;
      };

      setFriendCodeInput("");
      if (res.already_exists && res.status === "accepted") {
        setFriendFeedback({
          type: "success",
          text: `You are already friends with ${res.display_name}.`,
        });
      } else if (res.already_exists) {
        setFriendFeedback({
          type: "success",
          text: `Friend request with ${res.display_name} is already pending.`,
        });
      } else {
        setFriendFeedback({
          type: "success",
          text: `Friend request sent to ${res.display_name}!`,
        });
      }
    } catch (err: unknown) {
      setFriendFeedback({
        type: "error",
        text:
          err instanceof Error ? err.message : "Could not send friend request.",
      });
    } finally {
      setFriendBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <h2 className="text-xl font-serif font-semibold text-[#1F2937]">
          Join a Circle &amp; add friends
        </h2>
        <p className="text-sm text-[#6B7280]">
          Read alongside a small group or connect 1-on-1. You can also do this
          anytime from Social.
        </p>
      </div>

      {/* Circle Section */}
      <div className="p-4 rounded-xl bg-[#F4F1EA] border border-[#E6E1D6] space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1F2937]">
            <Users className="w-4 h-4 text-[#4A6B5D]" />
            Reading Circle
          </span>
          <div className="inline-flex rounded-lg bg-white border border-[#E6E1D6] p-0.5">
            <button
              type="button"
              onClick={() => {
                setCircleTab("join");
                setCircleFeedback(null);
              }}
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                circleTab === "join"
                  ? "bg-[#4A6B5D] text-white"
                  : "text-[#6B7280]"
              }`}
            >
              Join
            </button>
            <button
              type="button"
              onClick={() => {
                setCircleTab("create");
                setCircleFeedback(null);
              }}
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                circleTab === "create"
                  ? "bg-[#4A6B5D] text-white"
                  : "text-[#6B7280]"
              }`}
            >
              Create
            </button>
          </div>
        </div>

        {circleTab === "join" ? (
          <div className="flex gap-2">
            <input
              type="text"
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value)}
              placeholder="Enter invite code"
              className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-white border border-[#E6E1D6] text-sm uppercase tracking-wider text-[#1F2937] placeholder:normal-case placeholder:tracking-normal placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#4A6B5D]"
            />
            <button
              type="button"
              onClick={handleJoinCircle}
              disabled={!inviteCode.trim() || circleBusy}
              className="px-3.5 py-2 rounded-xl bg-[#4A6B5D] hover:bg-[#3D5A4E] disabled:opacity-50 text-white text-xs font-medium transition-colors shrink-0 inline-flex items-center gap-1.5"
            >
              {circleBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Join
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="flex gap-2">
              <input
                type="text"
                value={circleName}
                onChange={(e) => setCircleName(e.target.value)}
                placeholder="Circle name (e.g. Morning Grace)"
                maxLength={50}
                className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-white border border-[#E6E1D6] text-sm text-[#1F2937] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#4A6B5D]"
              />
              <button
                type="button"
                onClick={handleCreateCircle}
                disabled={!circleName.trim() || circleBusy}
                className="px-3.5 py-2 rounded-xl bg-[#4A6B5D] hover:bg-[#3D5A4E] disabled:opacity-50 text-white text-xs font-medium transition-colors shrink-0 inline-flex items-center gap-1.5"
              >
                {circleBusy && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                )}
                Create
              </button>
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-[#6B7280] cursor-pointer">
              <input
                type="checkbox"
                checked={creatorIsLeader}
                onChange={(e) => setCreatorIsLeader(e.target.checked)}
                className="rounded border-[#E6E1D6] text-[#4A6B5D] focus:ring-[#4A6B5D]"
              />
              Set me as Circle leader
            </label>
          </div>
        )}

        {circleFeedback && (
          <p
            className={`text-xs rounded-lg px-2.5 py-1.5 ${
              circleFeedback.type === "success"
                ? "bg-[#EBF1EE] text-[#4A6B5D] border border-[#CFE0D6]"
                : "bg-red-50 dark:bg-[#2D1F1F] text-red-700 dark:text-[#E08A8A] border border-red-200 dark:border-[#4A2C2C]"
            }`}
          >
            {circleFeedback.text}
          </p>
        )}
      </div>

      {/* Friends Section */}
      <div className="p-4 rounded-xl bg-[#F4F1EA] border border-[#E6E1D6] space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1F2937]">
            <UserPlus className="w-4 h-4 text-[#4A6B5D]" />
            Friends
          </span>
          {myFriendCode && (
            <button
              type="button"
              onClick={handleCopyFriendCode}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-[#E6E1D6] hover:border-[#4A6B5D] text-xs font-mono text-[#1F2937] transition-colors"
            >
              {copiedCode ? (
                <>
                  <Check className="w-3 h-3 text-[#4A6B5D]" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3 text-[#6B7280]" />
                  {myFriendCode}
                </>
              )}
            </button>
          )}
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            value={friendCodeInput}
            onChange={(e) => setFriendCodeInput(e.target.value)}
            placeholder="Add friend by Friend Code"
            className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-white border border-[#E6E1D6] text-sm text-[#1F2937] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#4A6B5D]"
          />
          <button
            type="button"
            onClick={handleAddFriend}
            disabled={!friendCodeInput.trim() || friendBusy}
            className="px-3.5 py-2 rounded-xl bg-[#4A6B5D] hover:bg-[#3D5A4E] disabled:opacity-50 text-white text-xs font-medium transition-colors shrink-0 inline-flex items-center gap-1.5"
          >
            {friendBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Add
          </button>
        </div>

        {friendFeedback && (
          <p
            className={`text-xs rounded-lg px-2.5 py-1.5 ${
              friendFeedback.type === "success"
                ? "bg-[#EBF1EE] text-[#4A6B5D] border border-[#CFE0D6]"
                : "bg-red-50 dark:bg-[#2D1F1F] text-red-700 dark:text-[#E08A8A] border border-red-200 dark:border-[#4A2C2C]"
            }`}
          >
            {friendFeedback.text}
          </p>
        )}
      </div>
    </div>
  );
}
