import { describe, expect, it } from "vitest";
import { getPushSupportInfo, isIosDevice } from "./push-client";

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
});
