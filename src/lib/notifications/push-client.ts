import { cleanVapidKey } from "./vapid";

export type PushSupportStatus =
  | "supported"
  | "ios-install-required"
  | "unsupported";

export interface PushSupportInfo {
  status: PushSupportStatus;
  permission: NotificationPermission | "unsupported";
}

export interface PushSupportEnv {
  userAgent?: string;
  platform?: string;
  maxTouchPoints?: number;
  standalone?: boolean;
  displayModeStandalone?: boolean;
  hasServiceWorker?: boolean;
  hasPushManager?: boolean;
  hasNotification?: boolean;
  notificationPermission?: NotificationPermission;
}

export function isIosDevice(
  userAgent: string,
  platform = "",
  maxTouchPoints = 0
): boolean {
  if (/iPhone|iPad|iPod/i.test(userAgent)) {
    return true;
  }
  return (
    (platform === "MacIntel" || /Macintosh/i.test(userAgent)) &&
    maxTouchPoints > 1
  );
}

/**
 * Inspects browser capabilities and iOS/iPadOS standalone state to distinguish
 * genuinely unsupported browsers from iOS browsers that need "Add to Home Screen".
 */
export function getPushSupportInfo(env?: PushSupportEnv): PushSupportInfo {
  const hasWindow = typeof window !== "undefined";
  const hasNavigator = typeof navigator !== "undefined";

  const hasServiceWorker =
    env?.hasServiceWorker ?? (hasNavigator && "serviceWorker" in navigator);
  const hasPushManager =
    env?.hasPushManager ?? (hasWindow && "PushManager" in window);
  const hasNotification =
    env?.hasNotification ?? (hasWindow && "Notification" in window);

  if (hasServiceWorker && hasPushManager && hasNotification) {
    const permission =
      env?.notificationPermission ??
      (hasWindow ? window.Notification.permission : "default");
    return { status: "supported", permission };
  }

  const userAgent =
    env?.userAgent ?? (hasNavigator ? navigator.userAgent : "");
  const platform = env?.platform ?? (hasNavigator ? navigator.platform : "");
  const maxTouchPoints =
    env?.maxTouchPoints ?? (hasNavigator ? navigator.maxTouchPoints : 0);

  const navStandalone =
    env?.standalone ??
    (hasNavigator &&
      Boolean((navigator as { standalone?: boolean }).standalone));
  const mediaStandalone =
    env?.displayModeStandalone ??
    (hasWindow &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(display-mode: standalone)").matches);

  if (
    isIosDevice(userAgent, platform, maxTouchPoints) &&
    !navStandalone &&
    !mediaStandalone
  ) {
    return { status: "ios-install-required", permission: "unsupported" };
  }

  return { status: "unsupported", permission: "unsupported" };
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const cleaned = cleanVapidKey(base64String);
  const padding = "=".repeat((4 - (cleaned.length % 4)) % 4);
  const base64 = (cleaned + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function arrayBufferToBase64(buffer: ArrayBuffer | null): string {
  if (!buffer) return "";
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return window.btoa(binary);
}

export function triggerRingPush(params: {
  circleId?: string | null;
  recipientId: string;
  message?: string;
}) {
  fetch("/api/rings/notify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  }).catch(() => {
    // Web Push delivery is best-effort and should never block UI Ring feedback
  });
}

export function triggerEventPush(params: {
  eventType:
    | "dm"
    | "circle_message"
    | "circle_reply"
    | "prayer_request"
    | "prayer_update";
  circleId?: string | null;
  friendshipId?: string | null;
  prayerId?: string | null;
  preview?: string;
}) {
  fetch("/api/notifications/push", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  }).catch(() => {
    // Web Push delivery is best-effort and should never block messaging UX
  });
}

export interface PushDbClient {
  from: (table: "push_subscriptions") => {
    select: (columns: string) => {
      eq: (col: string, val: string) => {
        eq: (col: string, val: string) => {
          maybeSingle: () => PromiseLike<{ data: unknown; error: unknown }>;
        };
      };
    };
    delete: () => {
      eq: (col: string, val: string) => {
        eq: (col: string, val: string) => PromiseLike<{ error: unknown }>;
      };
    };
    upsert: (
      values: { user_id: string; endpoint: string; p256dh: string; auth: string },
      options: { onConflict: string }
    ) => PromiseLike<{ error: unknown }>;
  };
  rpc: (
    fn: "claim_push_subscription",
    args: { p_endpoint: string; p_p256dh: string; p_auth: string }
  ) => PromiseLike<{ error: unknown }>;
}

/**
 * Checks whether the current browser PushSubscription is actively registered
 * in `push_subscriptions` for the currently signed-in user.
 */
export async function isDevicePushEnabledForUser(
  supabase: PushDbClient,
  userId: string,
  getSubscription?: () => Promise<{ endpoint: string } | null>
): Promise<boolean> {
  try {
    const sub = getSubscription
      ? await getSubscription()
      : typeof navigator !== "undefined" && "serviceWorker" in navigator
        ? await navigator.serviceWorker
            .getRegistration("/sw.js")
            .then((reg) => reg?.pushManager.getSubscription() ?? null)
        : null;

    if (!sub?.endpoint) return false;

    const { data, error } = await supabase
      .from("push_subscriptions")
      .select("id")
      .eq("user_id", userId)
      .eq("endpoint", sub.endpoint)
      .maybeSingle();

    return !error && Boolean(data);
  } catch {
    return false;
  }
}

/**
 * Saves or reassigns a device push subscription to the currently signed-in user
 * using `claim_push_subscription` (falling back to upsert if migration 020 is not yet applied).
 */
export async function saveDevicePushSubscription(
  supabase: PushDbClient,
  userId: string,
  params: { endpoint: string; p256dh: string; auth: string }
): Promise<{ error: unknown }> {
  const { error: rpcError } = await supabase.rpc("claim_push_subscription", {
    p_endpoint: params.endpoint,
    p_p256dh: params.p256dh,
    p_auth: params.auth,
  });

  if (!rpcError) return { error: null };

  // Fallback for environments where migration 020 has not yet been run
  const rpcMsg =
    typeof rpcError === "object" && rpcError && "message" in rpcError
      ? String((rpcError as { message?: unknown }).message ?? "")
      : "";
  if (
    rpcMsg.includes("claim_push_subscription") &&
    (rpcMsg.includes("does not exist") || rpcMsg.includes("schema cache"))
  ) {
    return await supabase.from("push_subscriptions").upsert(
      {
        user_id: userId,
        endpoint: params.endpoint,
        p256dh: params.p256dh,
        auth: params.auth,
      },
      { onConflict: "endpoint" }
    );
  }

  return { error: rpcError };
}

/**
 * Best-effort cleanup of the current browser's PushSubscription on sign-out so
 * private notifications never leak to the next person using the same device.
 */
export async function cleanupDevicePushSubscription(
  supabase: PushDbClient,
  userId: string | null,
  getSubscription?: () => Promise<{
    endpoint: string;
    unsubscribe: () => Promise<boolean>;
  } | null>
): Promise<void> {
  try {
    const sub = getSubscription
      ? await getSubscription()
      : typeof navigator !== "undefined" && "serviceWorker" in navigator
        ? await navigator.serviceWorker
            .getRegistration("/sw.js")
            .then((reg) => reg?.pushManager.getSubscription() ?? null)
        : null;

    if (!sub) return;

    if (userId && sub.endpoint) {
      try {
        await supabase
          .from("push_subscriptions")
          .delete()
          .eq("user_id", userId)
          .eq("endpoint", sub.endpoint);
      } catch {
        // Best-effort DB cleanup; still unsubscribe browser PushSubscription below
      }
    }

    try {
      await sub.unsubscribe();
    } catch {
      // Best-effort browser unsubscribe
    }
  } catch {
    // Best-effort cleanup should never block sign-out
  }
}
