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
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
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
