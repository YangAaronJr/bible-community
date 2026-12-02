"use client";

import { useState } from "react";
import { Camera, Check, Loader2, RotateCcw } from "lucide-react";
import { getInitials } from "@/components/ui/Navbar";
import {
  BIBLE_TRANSLATIONS,
  type BibleTranslationId,
} from "@/lib/bible/bible-api";
import { extractStorageObjectPath } from "@/lib/storage/paths";
import { createClient } from "@/lib/supabase/client";

interface StepProfileProps {
  userId: string;
  displayName: string;
  onDisplayNameChange: (name: string) => void;
  avatarUrl: string | null;
  onAvatarUrlChange: (url: string | null) => void;
  translation: BibleTranslationId;
  onTranslationChange: (id: BibleTranslationId) => void;
  onError: (msg: string | null) => void;
}

export default function StepProfile({
  userId,
  displayName,
  onDisplayNameChange,
  avatarUrl,
  onAvatarUrlChange,
  translation,
  onTranslationChange,
  onError,
}: StepProfileProps) {
  const [uploading, setUploading] = useState(false);

  async function handleAvatarUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !userId) return;

    setUploading(true);
    onError(null);
    const previousAvatarUrl = avatarUrl;
    const supabase = createClient();

    try {
      const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
      const filePath = `${userId}/avatar-${Date.now()}.${ext}`;

      const { error: uploadError } = await supabase.storage
        .from("avatars")
        .upload(filePath, file, { upsert: true });

      if (uploadError) throw uploadError;

      const {
        data: { publicUrl },
      } = supabase.storage.from("avatars").getPublicUrl(filePath);

      const { error: updateError } = await supabase.from("profiles").upsert(
        {
          id: userId,
          display_name: displayName.trim() || "Reader",
          avatar_url: publicUrl,
        },
        { onConflict: "id" }
      );

      if (updateError) throw updateError;

      const oldPath = extractStorageObjectPath(previousAvatarUrl, "avatars");
      if (oldPath && oldPath !== filePath) {
        try {
          await supabase.storage.from("avatars").remove([oldPath]);
        } catch {
          // Best-effort cleanup
        }
      }

      onAvatarUrlChange(publicUrl);
    } catch (err: unknown) {
      onError(
        err instanceof Error ? err.message : "Could not upload profile photo."
      );
    } finally {
      setUploading(false);
    }
  }

  async function handleResetAvatar() {
    if (!avatarUrl || uploading) return;
    setUploading(true);
    onError(null);
    const previousAvatarUrl = avatarUrl;
    const supabase = createClient();

    try {
      const { error } = await supabase
        .from("profiles")
        .update({ avatar_url: null })
        .eq("id", userId);
      if (error) throw error;

      const oldPath = extractStorageObjectPath(previousAvatarUrl, "avatars");
      if (oldPath) {
        try {
          await supabase.storage.from("avatars").remove([oldPath]);
        } catch {
          // Best-effort cleanup
        }
      }

      onAvatarUrlChange(null);
    } catch (err: unknown) {
      onError(
        err instanceof Error ? err.message : "Could not remove profile photo."
      );
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className="text-xl font-serif font-semibold text-[#1F2937]">
          Set up your profile
        </h2>
        <p className="text-sm text-[#6B7280]">
          Choose how friends see you and pick your preferred Bible translation.
        </p>
      </div>

      {/* Avatar & Display Name */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-4 p-4 rounded-xl bg-[#F4F1EA] border border-[#E6E1D6]">
        <div className="flex items-center gap-4">
          <div className="relative w-16 h-16 rounded-full overflow-hidden ring-2 ring-[#E6E1D6] bg-[#DDE6E1] text-[#4A6B5D] flex items-center justify-center text-lg font-semibold shrink-0">
            {avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={avatarUrl}
                alt={displayName || "Profile"}
                className="w-full h-full object-cover"
              />
            ) : (
              getInitials(displayName)
            )}
            {uploading && (
              <span className="absolute inset-0 bg-black/35 flex items-center justify-center text-white">
                <Loader2 className="w-5 h-5 animate-spin" />
              </span>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#E6E1D6] hover:border-[#4A6B5D] text-xs font-medium text-[#1F2937] cursor-pointer transition-colors w-fit">
              <Camera className="w-3.5 h-3.5 text-[#4A6B5D]" />
              {avatarUrl ? "Change photo" : "Upload photo"}
              <input
                type="file"
                accept="image/*"
                onChange={handleAvatarUpload}
                disabled={uploading}
                className="sr-only"
              />
            </label>
            {avatarUrl && (
              <button
                type="button"
                onClick={handleResetAvatar}
                disabled={uploading}
                className="inline-flex items-center gap-1 text-xs text-[#6B7280] hover:text-[#1F2937] transition-colors w-fit"
              >
                <RotateCcw className="w-3 h-3" />
                Remove photo
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="onboarding-display-name"
          className="block text-sm font-medium text-[#1F2937]"
        >
          Display Name
        </label>
        <input
          id="onboarding-display-name"
          type="text"
          value={displayName}
          onChange={(e) => onDisplayNameChange(e.target.value)}
          placeholder="Your name"
          maxLength={60}
          className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E6E1D6] text-sm text-[#1F2937] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#4A6B5D]"
        />
      </div>

      {/* Bible Translation */}
      <div className="space-y-2">
        <span className="block text-sm font-medium text-[#1F2937]">
          Default Bible Translation
        </span>
        <div className="grid grid-cols-2 gap-2.5">
          {BIBLE_TRANSLATIONS.map((t) => {
            const active = translation === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onTranslationChange(t.id)}
                className={`text-left p-3 rounded-xl border transition-all ${
                  active
                    ? "bg-[#EBF1EE] border-[#4A6B5D] shadow-2xs"
                    : "bg-white border-[#E6E1D6] hover:border-[#CFE0D6]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[#1F2937]">
                    {t.shortLabel}
                  </span>
                  {active && (
                    <span className="w-5 h-5 rounded-full bg-[#4A6B5D] text-white flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3" />
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#6B7280] mt-0.5 line-clamp-1">
                  {t.name}
                </p>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
