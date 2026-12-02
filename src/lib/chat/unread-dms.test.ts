import { describe, expect, it, vi } from "vitest";
import {
  fetchDmReadStates,
  fetchLatestIncomingDms,
  getLatestReadMs,
  isDmUnread,
} from "./unread-dms";

describe("getLatestReadMs", () => {
  it("returns the newer timestamp between DB and localStorage", () => {
    const older = "2026-12-01T10:00:00.000Z";
    const newer = "2026-12-02T10:00:00.000Z";
    expect(getLatestReadMs(older, newer)).toBe(new Date(newer).getTime());
    expect(getLatestReadMs(newer, older)).toBe(new Date(newer).getTime());
  });

  it("handles missing or invalid dates safely", () => {
    expect(getLatestReadMs(null, undefined)).toBe(0);
    expect(getLatestReadMs("not-a-date", null)).toBe(0);
  });
});

describe("isDmUnread", () => {
  it("returns false when there is no incoming message", () => {
    expect(isDmUnread("f1", null, "2026-12-01T10:00:00.000Z")).toBe(false);
  });

  it("returns true when never read or incoming is newer than last read", () => {
    expect(isDmUnread("f1", "2026-12-02T10:00:00.000Z", null)).toBe(true);
    expect(
      isDmUnread(
        "f1",
        "2026-12-02T10:00:00.000Z",
        "2026-12-02T09:59:59.000Z"
      )
    ).toBe(true);
  });

  it("returns false when last read is equal to or newer than incoming", () => {
    expect(
      isDmUnread(
        "f1",
        "2026-12-02T10:00:00.000Z",
        "2026-12-02T10:00:00.000Z"
      )
    ).toBe(false);
    expect(
      isDmUnread(
        "f1",
        "2026-12-02T10:00:00.000Z",
        "2026-12-02T10:05:00.000Z"
      )
    ).toBe(false);
  });
});

describe("fetchLatestIncomingDms", () => {
  it("short-circuits without querying when friendshipIds is empty", async () => {
    const from = vi.fn();
    const supabase = { from } as unknown as Parameters<
      typeof fetchLatestIncomingDms
    >[0];

    const res = await fetchLatestIncomingDms(supabase, "u1", []);
    expect(res.size).toBe(0);
    expect(from).not.toHaveBeenCalled();
  });

  it("batches into a single query and keeps the newest message per friendship", async () => {
    const limit = vi.fn().mockResolvedValue({
      data: [
        {
          friendship_id: "f1",
          sender_id: "u2",
          created_at: "2026-12-02T12:00:00.000Z",
        },
        {
          friendship_id: "f1",
          sender_id: "u2",
          created_at: "2026-12-02T11:00:00.000Z",
        },
        {
          friendship_id: "f2",
          sender_id: "u3",
          created_at: "2026-12-02T10:00:00.000Z",
        },
      ],
    });
    const order = vi.fn().mockReturnValue({ limit });
    const neq = vi.fn().mockReturnValue({ order });
    const inFn = vi.fn().mockReturnValue({ neq });
    const select = vi.fn().mockReturnValue({ in: inFn });
    const from = vi.fn().mockReturnValue({ select });
    const supabase = { from } as unknown as Parameters<
      typeof fetchLatestIncomingDms
    >[0];

    const res = await fetchLatestIncomingDms(supabase, "u1", ["f1", "f2"]);

    expect(from).toHaveBeenCalledTimes(1);
    expect(from).toHaveBeenCalledWith("messages");
    expect(inFn).toHaveBeenCalledWith("friendship_id", ["f1", "f2"]);
    expect(neq).toHaveBeenCalledWith("sender_id", "u1");
    expect(res.size).toBe(2);
    expect(res.get("f1")?.createdAt).toBe("2026-12-02T12:00:00.000Z");
    expect(res.get("f2")?.senderId).toBe("u3");
  });
});

describe("fetchDmReadStates", () => {
  it("maps scope_id to last_read_at in a single query", async () => {
    const inFn = vi.fn().mockResolvedValue({
      data: [
        { scope_id: "f1", last_read_at: "2026-12-02T09:00:00.000Z" },
      ],
    });
    const eqScope = vi.fn().mockReturnValue({ in: inFn });
    const eqUser = vi.fn().mockReturnValue({ eq: eqScope });
    const select = vi.fn().mockReturnValue({ eq: eqUser });
    const from = vi.fn().mockReturnValue({ select });
    const supabase = { from } as unknown as Parameters<
      typeof fetchDmReadStates
    >[0];

    const res = await fetchDmReadStates(supabase, "u1", ["f1", "f2"]);
    expect(from).toHaveBeenCalledWith("user_read_states");
    expect(res.get("f1")).toBe("2026-12-02T09:00:00.000Z");
    expect(res.has("f2")).toBe(false);
  });
});
