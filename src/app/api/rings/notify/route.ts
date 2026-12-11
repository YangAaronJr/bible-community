import { sendNotification, setVapidDetails } from "web-push";
import { createClient } from "@/lib/supabase/server";
import { cleanVapidKey, normalizeVapidSubject } from "@/lib/notifications/vapid";

interface NotifyRingBody {
  circleId?: string | null;
  recipientId?: string;
  message?: string;
}

export async function POST(request: Request) {
  const publicKey = cleanVapidKey(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY);
  const privateKey = cleanVapidKey(process.env.VAPID_PRIVATE_KEY);

  if (!publicKey || !privateKey) {
    return Response.json({ sent: 0, configured: false }, { status: 200 });
  }

  let body: NotifyRingBody;
  try {
    body = (await request.json()) as NotifyRingBody;
  } catch {
    return Response.json({ error: "Invalid request body" }, { status: 400 });
  }

  const circleId = body.circleId?.trim() || null;
  const recipientId = body.recipientId?.trim();
  if (!recipientId) {
    return Response.json(
      { error: "recipientId is required" },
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

  if (recipientId === user.id) {
    return Response.json(
      { error: "Cannot send a ring notification to yourself" },
      { status: 400 }
    );
  }

  const [{ data: senderProfile }, { data: subscriptions, error: rpcError }] =
    await Promise.all([
      supabase
        .from("profiles")
        .select("display_name")
        .eq("id", user.id)
        .maybeSingle(),
      supabase.rpc("get_ring_push_subscriptions", {
        p_circle_id: circleId,
        p_recipient_id: recipientId,
      }),
    ]);

  if (rpcError) {
    return Response.json({ error: rpcError.message }, { status: 400 });
  }

  const subs = subscriptions || [];
  if (subs.length === 0) {
    return Response.json({ sent: 0, attempted: 0, configured: true });
  }

  const subject = normalizeVapidSubject(process.env.VAPID_SUBJECT);
  try {
    setVapidDetails(subject, publicKey, privateKey);
  } catch (err) {
    console.error("[rings/notify] Invalid VAPID configuration:", err);
    return Response.json(
      { sent: 0, attempted: subs.length, configured: false },
      { status: 200 }
    );
  }

  const senderFirst =
    senderProfile?.display_name?.split(" ")[0] || "A Circle friend";
  const rawMessage = body.message?.replace(/\s+/g, " ").trim() || "";
  const safeMessage =
    rawMessage.length > 140
      ? `${rawMessage.slice(0, 139)}…`
      : rawMessage || "Praying for your time in the Word today";
  const payload = JSON.stringify({
    title: `Gentle Ring from ${senderFirst}`,
    body: safeMessage,
    url: circleId ? `/circles/${circleId}` : "/social",
    tag: `ring-${circleId || "friend"}-${user.id}`,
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
        console.error("[rings/notify] sendNotification failed:", {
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
        "prune_stale_push_subscriptions",
        {
          p_recipient_id: recipientId,
          p_endpoints: staleEndpoints,
        }
      );
      if (!pruneError) {
        pruned = staleEndpoints.length;
      }
    } catch {
      // Best-effort pruning; do not fail ring notification response
    }
  }

  return Response.json({
    sent,
    attempted: subs.length,
    pruned,
    configured: true,
  });
}
