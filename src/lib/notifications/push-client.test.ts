import { describe, expect, it, vi } from "vitest";
import {
  cleanupDevicePushSubscription,
  getPushSupportInfo,
  isDevicePushEnabledForUser,
  isIosDevice,
  saveDevicePushSubscription,
  type PushDbClient,
} from "./push-client";

describe("push-client", () => {
  describe("isIosDevice", () => {
    it("detects iPhone, iPad, and iPod user agents", () => {
      expect(
        isIosDevice(
          "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15"
        )
      ).toBe(true);
      expect(
        isIosDevice(
          "Mozilla/5.0 (iPad; CPU OS 17_4 like Mac OS X) AppleWebKit/605.1.15"
        )
      ).toBe(true);
      expect(
        isIosDevice(
          "Mozilla/5.0 (iPod touch; CPU iPhone OS 15_0 like Mac OS X)"
        )
      ).toBe(true);
    });

    it("detects iPadOS desktop-mode user agent via touch points", () => {
      expect(
        isIosDevice(
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15",
          "MacIntel",
          5
        )
      ).toBe(true);
    });

    it("returns false for desktop macOS, Windows, and Android", () => {
      expect(
        isIosDevice(
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15",
          "MacIntel",
          0
        )
      ).toBe(false);
      expect(
        isIosDevice(
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
          "Win32",
          0
        )
      ).toBe(false);
      expect(
        isIosDevice(
          "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36",
          "Linux armv81",
          5
        )
      ).toBe(false);
    });
  });

  describe("getPushSupportInfo", () => {
    it("returns supported with permission when Web Push APIs exist", () => {
      expect(
        getPushSupportInfo({
          hasServiceWorker: true,
          hasPushManager: true,
          hasNotification: true,
          notificationPermission: "granted",
        })
      ).toEqual({ status: "supported", permission: "granted" });

      expect(
        getPushSupportInfo({
          hasServiceWorker: true,
          hasPushManager: true,
          hasNotification: true,
          notificationPermission: "denied",
        })
      ).toEqual({ status: "supported", permission: "denied" });
    });

    it("returns ios-install-required on iOS/iPadOS outside standalone mode", () => {
      expect(
        getPushSupportInfo({
          hasServiceWorker: true,
          hasPushManager: false,
          hasNotification: false,
          userAgent:
            "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1",
          standalone: false,
          displayModeStandalone: false,
        })
      ).toEqual({ status: "ios-install-required", permission: "unsupported" });

      expect(
        getPushSupportInfo({
          hasServiceWorker: false,
          hasPushManager: false,
          hasNotification: false,
          userAgent:
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15",
          platform: "MacIntel",
          maxTouchPoints: 5,
          standalone: false,
          displayModeStandalone: false,
        })
      ).toEqual({ status: "ios-install-required", permission: "unsupported" });
    });

    it("returns unsupported on iOS standalone if PushManager is still unavailable", () => {
      expect(
        getPushSupportInfo({
          hasServiceWorker: true,
          hasPushManager: false,
          hasNotification: false,
          userAgent:
            "Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15",
          standalone: true,
        })
      ).toEqual({ status: "unsupported", permission: "unsupported" });

      expect(
        getPushSupportInfo({
          hasServiceWorker: true,
          hasPushManager: false,
          hasNotification: false,
          userAgent:
            "Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15",
          displayModeStandalone: true,
        })
      ).toEqual({ status: "unsupported", permission: "unsupported" });
    });

    it("returns unsupported on non-iOS browsers lacking Web Push", () => {
      expect(
        getPushSupportInfo({
          hasServiceWorker: false,
          hasPushManager: false,
          hasNotification: false,
          userAgent:
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
          platform: "Win32",
          maxTouchPoints: 0,
        })
      ).toEqual({ status: "unsupported", permission: "unsupported" });
    });
  });

  describe("device push ownership & sign-out cleanup", () => {
    it("returns false when browser has a subscription owned by a different user", async () => {
      const maybeSingle = vi.fn().mockResolvedValue({ data: null, error: null });
      const eqEndpoint = vi.fn().mockReturnValue({ maybeSingle });
      const eqUser = vi.fn().mockReturnValue({ eq: eqEndpoint });
      const db = {
        from: vi.fn().mockReturnValue({ select: vi.fn().mockReturnValue({ eq: eqUser }) }),
        rpc: vi.fn(),
      } as unknown as PushDbClient;

      const enabled = await isDevicePushEnabledForUser(
        db,
        "user-b",
        async () => ({ endpoint: "https://push.example/shared-device" })
      );

      expect(enabled).toBe(false);
      expect(eqUser).toHaveBeenCalledWith("user_id", "user-b");
      expect(eqEndpoint).toHaveBeenCalledWith(
        "endpoint",
        "https://push.example/shared-device"
      );
    });

    it("claims push subscription via RPC and falls back to upsert only if RPC is missing", async () => {
      const upsert = vi.fn().mockResolvedValue({ error: null });
      const rpc = vi.fn().mockResolvedValue({ error: null });
      const db = {
        from: vi.fn().mockReturnValue({ upsert }),
        rpc,
      } as unknown as PushDbClient;

      const res = await saveDevicePushSubscription(db, "user-b", {
        endpoint: "https://push.example/ep",
        p256dh: "key",
        auth: "auth",
      });

      expect(res.error).toBeNull();
      expect(rpc).toHaveBeenCalledWith("claim_push_subscription", {
        p_endpoint: "https://push.example/ep",
        p_p256dh: "key",
        p_auth: "auth",
      });
      expect(upsert).not.toHaveBeenCalled();

      rpc.mockResolvedValueOnce({
        error: { message: "function public.claim_push_subscription does not exist" },
      });
      const fallbackRes = await saveDevicePushSubscription(db, "user-b", {
        endpoint: "https://push.example/ep",
        p256dh: "key",
        auth: "auth",
      });
      expect(fallbackRes.error).toBeNull();
      expect(upsert).toHaveBeenCalledTimes(1);
    });

    it("deletes DB row and unsubscribes browser PushSubscription on sign-out (PromiseLike builder without .catch)", async () => {
      // Simulate Supabase PostgrestFilterBuilder which implements PromiseLike (then only, no .catch)
      const eqEndpoint = vi.fn().mockReturnValue({
        then: (resolve: (val: { error: null }) => void) =>
          Promise.resolve({ error: null }).then(resolve),
      });
      const eqUser = vi.fn().mockReturnValue({ eq: eqEndpoint });
      const unsubscribe = vi.fn().mockResolvedValue(true);
      const db = {
        from: vi.fn().mockReturnValue({ delete: vi.fn().mockReturnValue({ eq: eqUser }) }),
        rpc: vi.fn(),
      } as unknown as PushDbClient;

      await cleanupDevicePushSubscription(db, "user-a", async () => ({
        endpoint: "https://push.example/ep",
        unsubscribe,
      }));

      expect(eqUser).toHaveBeenCalledWith("user_id", "user-a");
      expect(eqEndpoint).toHaveBeenCalledWith("endpoint", "https://push.example/ep");
      expect(unsubscribe).toHaveBeenCalledTimes(1);
    });
  });
});
