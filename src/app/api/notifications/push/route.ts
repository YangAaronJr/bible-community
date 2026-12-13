import { sendNotification, setVapidDetails } from "web-push";
import { createClient } from "@/lib/supabase/server";
import { cleanVapidKey, normalizeVapidSubject } from "@/lib/notifications/vapid";

export type PushEventType =
  | "dm"
  | "circle_message"
  | "circle_reply"
  | "prayer_request"
  | "prayer_update";

interface NotifyEventPushBody {
  eventType?: PushEventType;
  circleId?: string | null;
  friendshipId?: string | null;
  prayerId?: string | null;
  preview?: string;
}

const VALID_EVENT_TYPES = new Set<PushEventType>([
  "dm",
  "circle_message",
  "circle_reply",
  "prayer_request",
  "prayer_update",
]);

function truncatePreview(raw: string | undefined, maxLen = 110): string {
  if (!raw) return "";
  const cleaned = raw
    .replace(/^\[Prayer\]\s*/i, "")
    .replace(/^\[Topic:\s*([^\]]+)\]\s*/i, "$1 — ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return "";
  return cleaned.length > maxLen
    ? `${cleaned.slice(0, maxLen - 1)}…`
    : cleaned;
}

export async function POST(request: Request) {
  const publicKey = cleanVapidKey(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY);
  const privateKey = cleanVapidKey(process.env.VAPID_PRIVATE_KEY);

  if (!publicKey || !privateKey) {
    return Response.json({ sent: 0, configured: false }, { status: 200 });
  }

  let body: NotifyEventPushBody;
  try {
    body = (await request.json()) as NotifyEventPushBody;
  } catch {
    return Response.json({ error: "Invalid request body" }, { status: 400 });
  }

  const eventType = body.eventType;
  if (!eventType || !VALID_EVENT_TYPES.has(eventType)) {
    return Response.json(
      { error: "Valid eventType is required" },
      { status: 400 }
    );
  }

  const circleId = body.circleId?.trim() || null;
  const friendshipId = body.friendshipId?.trim() || null;

  if (eventType === "dm" && !friendshipId) {
    return Response.json(
      { error: "friendshipId is required for dm events" },
      { status: 400 }
    );
  }
  if (eventType !== "dm" && !circleId) {
    return Response.json(
      { error: "circleId is required for circle events" },
      { status: 400 }
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [{ data: senderProfile }, circleRes, { data: subscriptions, error: rpcError }] =
    await Promise.all([
      supabase
        .from("profiles")
        .select("display_name")
        .eq("id", user.id)
        .maybeSingle(),
      circleId
        ? supabase
            .from("circles")
            .select("name")
            .eq("id", circleId)
            .maybeSingle()
        : Promise.resolve({ data: null }),
      supabase.rpc("get_event_push_subscriptions", {
        p_circle_id: eventType === "dm" ? null : circleId,
        p_friendship_id: eventType === "dm" ? friendshipId : null,
      }),
    ]);

  if (rpcError) {
    return Response.json({ error: rpcError.message }, { status: 400 });
  }

  const subsRaw = subscriptions || [];
  let subs = subsRaw;

  if (eventType === "prayer_update") {
    const prayerId = body.prayerId?.trim() || null;
    if (!prayerId) {
      return Response.json(
        { error: "prayerId is required for prayer_update events" },
        { status: 400 }
      );
    }
    const { data: prayerRow } = await supabase
      .from("prayer_requests")
      .select("id, circle_id")
      .eq("id", prayerId)
      .eq("circle_id", circleId!)
      .maybeSingle();
    if (!prayerRow) {
      return Response.json(
        { error: "Prayer request not found in this circle" },
        { status: 404 }
      );
    }
    const { data: responders } = await supabase
      .from("prayer_responses")
      .select("user_id")
      .eq("prayer_id", prayerId);
    const responderIds = new Set((responders || []).map((r) => r.user_id));
    subs = subsRaw.filter((sub) => responderIds.has(sub.user_id));
  }

  if (subs.length === 0) {
    return Response.json({ sent: 0, attempted: 0, configured: true });
  }

  const subject = normalizeVapidSubject(process.env.VAPID_SUBJECT);
  try {
    setVapidDetails(subject, publicKey, privateKey);
  } catch (err) {
    console.error("[push] Invalid VAPID configuration:", err);
    return Response.json(
      { sent: 0, attempted: subs.length, configured: false },
      { status: 200 }
    );
  }

  const senderFirst =
    senderProfile?.display_name?.split(" ")[0] || "A friend";
  const circleName = circleRes?.data?.name || "your Circle";
  const snippet = truncatePreview(body.preview);

  let title = senderFirst;
  let msgBody = snippet || "Sent a message";
  let url = "/social";
  let tag = "selah-update";

  if (eventType === "dm") {
    title = senderFirst;
    msgBody = snippet || "Sent you a message";
    url = `/dm/${friendshipId}`;
    tag = `dm-${friendshipId}`;
  } else if (eventType === "circle_reply") {
    title = `${senderFirst} replied in ${circleName}`;
    msgBody = snippet || "New reply in a Circle thread";
    url = `/circles/${circleId}`;
    tag = `circle-reply-${circleId}`;
  } else if (eventType === "prayer_request") {
    title = `Prayer Request · ${circleName}`;
    msgBody = snippet
      ? `${senderFirst}: ${snippet}`
      : `${senderFirst} shared a prayer request`;
    url = `/circles/${circleId}`;
    tag = `prayer-${circleId}`;
  } else if (eventType === "prayer_update") {
    title = `Prayer Update · ${circleName}`;
    msgBody = snippet
      ? `${senderFirst}: ${snippet}`
      : `${senderFirst} posted a prayer update`;
    url = `/circles/${circleId}`;
    tag = `prayer-update-${body.prayerId || circleId}`;
  } else {
    title = `${senderFirst} · ${circleName}`;
    msgBody = snippet || "New message in your Circle";
    url = `/circles/${circleId}`;
    tag = `circle-${circleId}`;
  }

  const payload = JSON.stringify({
    title,
    body: msgBody,
    url,
    tag,
  });

  const results = await Promise.allSettled(
    subs.map((sub) =>
      sendNotification(
        {
          endpoint: sub.endpoint,
          keys: {
            p256dh: sub.p256dh,
            auth: sub.auth,
          },
        },
        payload
      )
    )
  );

  const sent = results.filter((r) => r.status === "fulfilled").length;

  const staleEndpoints: string[] = [];
  results.forEach((result, idx) => {
    if (result.status === "rejected") {
      const reason = result.reason as {
        statusCode?: number;
        body?: string;
        message?: string;
      } | null;
      if (reason && (reason.statusCode === 410 || reason.statusCode === 404)) {
        staleEndpoints.push(subs[idx].endpoint);
      } else {
        console.error("[push] sendNotification failed:", {
          statusCode: reason?.statusCode,
          message: reason?.message,
          body: reason?.body,
        });
      }
    }
  });

  let pruned = 0;
  if (staleEndpoints.length > 0) {
    try {
      const { error: pruneError } = await supabase.rpc(
        "prune_stale_push_endpoints",
        {
          p_endpoints: staleEndpoints,
        }
      );
      if (!pruneError) {
        pruned = staleEndpoints.length;
      }
    } catch {
      // Best-effort pruning; do not fail push notification response
    }
  }

  return Response.json({
    sent,
    attempted: subs.length,
    pruned,
    configured: true,
  });
}
