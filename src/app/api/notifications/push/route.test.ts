import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { sendNotificationMock, setVapidDetailsMock, createClientMock } =
  vi.hoisted(() => ({
    sendNotificationMock: vi.fn(),
    setVapidDetailsMock: vi.fn(),
    createClientMock: vi.fn(),
  }));

vi.mock("web-push", () => ({
  sendNotification: sendNotificationMock,
  setVapidDetails: setVapidDetailsMock,
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: createClientMock,
}));

import { POST } from "./route";

interface MockSupabaseOptions {
  user?: { id: string } | null;
  displayName?: string | null;
  circleName?: string | null;
  subscriptions?: {
    user_id: string;
    endpoint: string;
    p256dh: string;
    auth: string;
  }[];
  rpcError?: { message: string } | null;
}

function makeSupabaseClient(opts: MockSupabaseOptions = {}) {
  const {
    user = { id: "sender-1" },
    displayName = "Hannah Grace",
    circleName = "Morning Fellowship",
    subscriptions = [],
    rpcError = null,
  } = opts;

  const rpcMock = vi.fn(async (fnName: string) => {
    if (fnName === "get_event_push_subscriptions") {
      return { data: rpcError ? null : subscriptions, error: rpcError };
    }
    if (fnName === "prune_stale_push_endpoints") {
      return { data: 0, error: null };
    }
    return { data: null, error: null };
  });

  const fromMock = vi.fn((table: string) => ({
    select: vi.fn(() => ({
      eq: vi.fn(() => ({
        maybeSingle: vi.fn(async () => {
          if (table === "profiles") {
            return {
              data: displayName ? { display_name: displayName } : null,
              error: null,
            };
          }
          if (table === "circles") {
            return {
              data: circleName ? { name: circleName } : null,
              error: null,
            };
          }
          return { data: null, error: null };
        }),
      })),
    })),
  }));

  return {
    auth: {
      getUser: vi.fn(async () => ({ data: { user } })),
    },
    from: fromMock,
    rpc: rpcMock,
  };
}

function makeJsonRequest(body: unknown) {
  return new Request("http://localhost/api/notifications/push", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

describe("POST /api/notifications/push", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env = {
      ...originalEnv,
      NEXT_PUBLIC_VAPID_PUBLIC_KEY: "test-public-key",
      VAPID_PRIVATE_KEY: "test-private-key",
      VAPID_SUBJECT: "mailto:test@selah.app",
    };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it("returns configured: false when VAPID keys are missing", async () => {
    delete process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    delete process.env.VAPID_PRIVATE_KEY;

    const res = await POST(
      makeJsonRequest({ eventType: "dm", friendshipId: "f-1" })
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ sent: 0, configured: false });
    expect(createClientMock).not.toHaveBeenCalled();
  });

  it("returns 400 for invalid JSON or invalid eventType", async () => {
    const badJson = await POST(makeJsonRequest("{bad"));
    expect(badJson.status).toBe(400);

    const badType = await POST(makeJsonRequest({ eventType: "unknown" }));
    expect(badType.status).toBe(400);
  });

  it("returns 400 when required scope ID is missing", async () => {
    const missingDm = await POST(makeJsonRequest({ eventType: "dm" }));
    expect(missingDm.status).toBe(400);

    const missingCircle = await POST(
      makeJsonRequest({ eventType: "circle_message" })
    );
    expect(missingCircle.status).toBe(400);
  });

  it("returns 401 when unauthenticated", async () => {
    createClientMock.mockResolvedValueOnce(makeSupabaseClient({ user: null }));

    const res = await POST(
      makeJsonRequest({ eventType: "dm", friendshipId: "f-1" })
    );
    expect(res.status).toBe(401);
  });

  it("sends DM push with /dm/:friendshipId deep-link", async () => {
    sendNotificationMock.mockResolvedValue({});
    const client = makeSupabaseClient({
      subscriptions: [
        {
          user_id: "user-2",
          endpoint: "https://push.example/dm-sub",
          p256dh: "k1",
          auth: "a1",
        },
      ],
    });
    createClientMock.mockResolvedValueOnce(client);

    const res = await POST(
      makeJsonRequest({
        eventType: "dm",
        friendshipId: "friend-123",
        preview: "Praying for your morning!",
      })
    );

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      sent: 1,
      attempted: 1,
      pruned: 0,
      configured: true,
    });
    expect(sendNotificationMock).toHaveBeenCalledTimes(1);
    const payload = JSON.parse(sendNotificationMock.mock.calls[0][1] as string);
    expect(payload).toEqual({
      title: "Hannah",
      body: "Praying for your morning!",
      url: "/dm/friend-123",
      tag: "dm-friend-123",
    });
  });

  it("sends Prayer Request push to Circle members and prunes stale 410/404 endpoints", async () => {
    sendNotificationMock
      .mockResolvedValueOnce({})
      .mockRejectedValueOnce({ statusCode: 410 });
    const client = makeSupabaseClient({
      subscriptions: [
        {
          user_id: "user-2",
          endpoint: "https://push.example/ok",
          p256dh: "k1",
          auth: "a1",
        },
        {
          user_id: "user-3",
          endpoint: "https://push.example/gone",
          p256dh: "k2",
          auth: "a2",
        },
      ],
    });
    createClientMock.mockResolvedValueOnce(client);

    const res = await POST(
      makeJsonRequest({
        eventType: "prayer_request",
        circleId: "circle-9",
        preview: "[Prayer] Please pray for my exam",
      })
    );

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      sent: 1,
      attempted: 2,
      pruned: 1,
      configured: true,
    });
    expect(client.rpc).toHaveBeenCalledWith("prune_stale_push_endpoints", {
      p_endpoints: ["https://push.example/gone"],
    });
    const payload = JSON.parse(sendNotificationMock.mock.calls[0][1] as string);
    expect(payload.title).toBe("Prayer Request · Morning Fellowship");
    expect(payload.body).toBe("Hannah: Please pray for my exam");
    expect(payload.url).toBe("/circles/circle-9");
  });
});
