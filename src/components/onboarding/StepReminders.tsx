"use client";

import { useEffect, useState } from "react";
import { BellOff, BellRing, Check, Loader2, Share } from "lucide-react";
import {
  arrayBufferToBase64,
  getPushSupportInfo,
  isDevicePushEnabledForUser,
  type PushSupportStatus,
  saveDevicePushSubscription,
  urlBase64ToUint8Array,
} from "@/lib/notifications/push-client";
import { createClient } from "@/lib/supabase/client";

interface StepRemindersProps {
  userId: string;
}

export default function StepReminders({ userId }: StepRemindersProps) {
  const [supportStatus, setSupportStatus] =
    useState<PushSupportStatus>("unsupported");
  const [permissionState, setPermissionState] = useState<
    NotificationPermission | "unsupported"
  >("default");
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active || typeof window === "undefined") return;
      const info = getPushSupportInfo();
      setSupportStatus(info.status);
      setPermissionState(info.permission);
      if (info.status !== "supported") {
        return;
      }

      const supabase = createClient();
      isDevicePushEnabledForUser(supabase as never, userId)
        .then((isEnabled) => {
          if (active) setEnabled(isEnabled);
        })
        .catch(() => {});
    });

    return () => {
      active = false;
    };
  }, [userId]);

  async function handleEnablePush() {
    if (supportStatus !== "supported" || busy) return;
    setBusy(true);
    setFeedback(null);

    const supabase = createClient();
    try {
      const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
      if (!vapidPublicKey) {
        throw new Error(
          "Push notifications are not configured in this environment yet."
        );
      }

      const permission = await Notification.requestPermission();
      setPermissionState(permission);
      if (permission !== "granted") {
        throw new Error(
          "Notification permission was denied. You can enable it later in your browser or device settings."
        );
      }

      const registration = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;

      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
        });
      }

      const p256dh = arrayBufferToBase64(subscription.getKey("p256dh"));
      const auth = arrayBufferToBase64(subscription.getKey("auth"));
      if (!p256dh || !auth) {
        throw new Error("Browser returned an incomplete push subscription.");
      }

      const { error } = await saveDevicePushSubscription(
        supabase as never,
        userId,
        {
          endpoint: subscription.endpoint,
          p256dh,
          auth,
        }
      );
      if (error) throw error;

      setEnabled(true);
      setFeedback({
        type: "success",
        text: "Reading reminders enabled for this device.",
      });
    } catch (err: unknown) {
      setFeedback({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Could not enable push notifications.",
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <h2 className="text-xl font-serif font-semibold text-[#1F2937]">
          Stay encouraged
        </h2>
        <p className="text-sm text-[#6B7280]">
          Get gentle reminders for your daily reading and Circle check-ins.
        </p>
      </div>

      <div className="p-5 rounded-xl bg-[#F4F1EA] border border-[#E6E1D6] space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#EBF1EE] text-[#4A6B5D] flex items-center justify-center shrink-0">
            {supportStatus === "supported" ? (
              <BellRing className="w-5 h-5" />
            ) : supportStatus === "ios-install-required" ? (
              <Share className="w-5 h-5" />
            ) : (
              <BellOff className="w-5 h-5" />
            )}
          </div>
          <div className="space-y-1">
            <p className="text-sm font-semibold text-[#1F2937]">
              Push Notifications
            </p>
            <p className="text-xs text-[#6B7280] leading-relaxed">
              {supportStatus === "ios-install-required"
                ? "On iPhone or iPad, tap the Share button and choose \"Add to Home Screen\", then open Selah from your Home Screen to enable notifications."
                : supportStatus === "unsupported"
                ? "This browser does not support Web Push notifications. You can still read and join Circles normally."
                : permissionState === "denied"
                ? "Notifications are currently blocked in your browser or device settings. Allow notifications for Selah there to turn them on."
                : "Receive a nudge when friends ring you or share prayer requests."}
            </p>
          </div>
        </div>

        {supportStatus === "supported" && (
          <button
            type="button"
            onClick={handleEnablePush}
            disabled={busy || enabled || permissionState === "denied"}
            className={`w-full py-2.5 px-4 rounded-xl text-sm font-medium transition-colors inline-flex items-center justify-center gap-2 ${
              enabled
                ? "bg-[#EBF1EE] text-[#4A6B5D] border border-[#CFE0D6]"
                : "bg-[#4A6B5D] hover:bg-[#3D5A4E] text-white disabled:opacity-50"
            }`}
          >
            {busy ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Enabling...
              </>
            ) : enabled ? (
              <>
                <Check className="w-4 h-4" />
                Reminders Enabled
              </>
            ) : (
              <>
                <BellRing className="w-4 h-4" />
                Enable Push Notifications
              </>
            )}
          </button>
        )}

        {feedback && (
          <p
            className={`text-xs rounded-lg px-3 py-2 ${
              feedback.type === "success"
                ? "bg-[#EBF1EE] text-[#4A6B5D] border border-[#CFE0D6]"
                : "bg-red-50 dark:bg-[#2D1F1F] text-red-700 dark:text-[#E08A8A] border border-red-200 dark:border-[#4A2C2C]"
            }`}
          >
            {feedback.text}
          </p>
        )}
      </div>
    </div>
  );
}
