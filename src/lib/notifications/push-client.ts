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
