self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  let payload = {
    title: "Selah · Gentle Ring",
    body: "Someone in your Circle is praying for your time in the Word today.",
    url: "/social",
    tag: "selah-ring",
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = {
        ...payload,
        ...(parsed || {}),
      };
    } catch {
      const text = event.data.text();
      if (text) payload.body = text;
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      tag: payload.tag || "selah-ring",
      renotify: true,
      data: { url: payload.url || "/social" },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const rawUrl =
    (event.notification.data && event.notification.data.url) || "/social";

  let target;
  try {
    target = new URL(rawUrl, self.location.origin);
  } catch {
    target = new URL("/social", self.location.origin);
  }
  if (target.origin !== self.location.origin) {
    target = new URL("/social", self.location.origin);
  }

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then(async (clientList) => {
        const sameOriginClients = clientList.filter((client) => {
          try {
            return new URL(client.url).origin === target.origin;
          } catch {
            return false;
          }
        });

        const exactMatch = sameOriginClients.find((client) => {
          const clientUrl = new URL(client.url);
          return (
            clientUrl.pathname === target.pathname &&
            clientUrl.search === target.search
          );
        });

        if (exactMatch) {
          if ("focus" in exactMatch) {
            return exactMatch.focus();
          }
          return undefined;
        }

        const existingClient = sameOriginClients[0];
        if (existingClient) {
          let activeClient = existingClient;
          if ("navigate" in existingClient) {
            const navigated = await existingClient.navigate(target.href);
            if (navigated) {
              activeClient = navigated;
            }
          }
          if ("focus" in activeClient) {
            return activeClient.focus();
          }
          return undefined;
        }

        if (self.clients.openWindow) {
          return self.clients.openWindow(target.href);
        }
        return undefined;
      })
  );
});
