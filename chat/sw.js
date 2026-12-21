/* APES PWA service worker.
   Network-first app pages; only the offline fallback is cached.
   No private pages, API responses, auth tokens, or member data are cached.
*/
const CACHE_NAME = "apes-chat-pwa-shell-v1";
const APP_SCOPE = new URL(self.registration.scope);
const OFFLINE_URL = new URL("../offline.html", APP_SCOPE).href;

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.add(new Request(OFFLINE_URL, { cache: "reload" }));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith("apes-chat-pwa-") && key !== CACHE_NAME).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET" || request.mode !== "navigate") return;

  const url = new URL(request.url);
  if (url.origin !== APP_SCOPE.origin || !url.pathname.startsWith(APP_SCOPE.pathname)) return;
  if (url.search || /\/(rest\/v1|auth\/v1|functions\/v1|storage\/v1|realtime\/v1)(\/|$)/i.test(url.pathname)) return;

  event.respondWith((async () => {
    try {
      return await fetch(request);
    } catch (_) {
      const cache = await caches.open(CACHE_NAME);
      return (await cache.match(OFFLINE_URL)) ||
        new Response("APES ต้องเชื่อมต่ออินเทอร์เน็ตเพื่อใช้งาน กรุณาตรวจสอบการเชื่อมต่อแล้วลองอีกครั้ง", {
          status: 503,
          headers: { "Content-Type": "text/plain; charset=utf-8" }
        });
    }
  })());
});

// Web Push notifications are always user-visible. Incoming calls only open Messenger;
// the recipient must tap Accept in the app before microphone/camera access is requested.
self.addEventListener("push", event => {
  event.waitUntil((async () => {
    let payload = {};
    try { payload = event.data ? event.data.json() : {}; }
    catch (_) { payload = { body: event.data ? event.data.text() : "มีการแจ้งเตือนใหม่" }; }

    const incomingCall = payload.type === "incoming_call";
    const title = incomingCall ? "สายเรียกเข้า APES" : (payload.title || "APES");
    const target = new URL(payload.url || payload.target_url || "./index.html", APP_SCOPE);
    if (target.origin !== APP_SCOPE.origin || !target.pathname.startsWith(APP_SCOPE.pathname)) {
      target.href = new URL("./index.html", APP_SCOPE).href;
    }

    const options = {
      body: incomingCall
        ? (payload.body || "มีสายเรียกเข้าจากสมาชิก APES")
        : (payload.body || "มีความเคลื่อนไหวใหม่ใน APES"),
      icon: new URL("../assets/apes-messenger-app-icon.svg?v=4", APP_SCOPE).href,
      badge: new URL("../assets/apes-messenger-app-icon.svg?v=3", APP_SCOPE).href,
      tag: incomingCall ? "apes-call-" + String(payload.callId || "incoming") :
        (payload.tag || (payload.id ? "apes-" + payload.id : "apes-notification")),
      data: {
        url: target.href,
        type: incomingCall ? "incoming_call" : "notification",
        callId: incomingCall ? String(payload.callId || "") : "",
        conversationId: incomingCall ? String(payload.conversationId || new URL(target.href).searchParams.get("conversation") || "") : "",
        kind: incomingCall ? (payload.kind === "video" ? "video" : "audio") : ""
      },
      renotify: incomingCall,
      requireInteraction: incomingCall,
      vibrate: incomingCall ? [300, 120, 300, 120, 600] : [120]
    };
    if (incomingCall) {
      // Android/Chrome can expose these actions directly on the incoming-call notification.
      // Accept/reject are completed in the authenticated Messenger page, not in the worker.
      options.actions = [
        { action: "accept", title: "รับสาย" },
        { action: "reject", title: "ปฏิเสธ" }
      ];
      options.silent = false;
    }
    await self.registration.showNotification(title, options);
  })());
});

self.addEventListener("notificationclick", event => {
  const notificationData = event.notification.data || {};
  const action = event.action;
  event.notification.close();
  event.waitUntil((async () => {
    const incomingCall = notificationData.type === "incoming_call";
    const target = new URL(notificationData.url || "./index.html", APP_SCOPE);
    if (target.origin !== APP_SCOPE.origin || !target.pathname.startsWith(APP_SCOPE.pathname)) {
      target.href = new URL("./index.html", APP_SCOPE).href;
    }

    // Carry the exact ringing session into Messenger even when the notification body,
    // rather than one of its action buttons, is tapped.
    if (incomingCall) {
      target.pathname = new URL("index.html", APP_SCOPE).pathname;
      if (notificationData.conversationId) {
        target.searchParams.set("conversation", String(notificationData.conversationId));
      }
      if (notificationData.callId) {
        target.searchParams.set("incomingCall", String(notificationData.callId));
      }
      target.searchParams.set("fromCallNotification", "1");
    }

    // Notification action clicks preserve the explicit answer/reject intent.
    if (incomingCall && (action === "accept" || action === "reject")) {
      target.searchParams.set("callAction", action);
    }

    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const eligible = windows.filter(client => {
      try {
        const url = new URL(client.url);
        return url.origin === APP_SCOPE.origin && url.pathname.startsWith(APP_SCOPE.pathname);
      } catch (_) {
        return false;
      }
    });
    // Prefer an existing Messenger window; otherwise reuse another APES window.
    eligible.sort((a, b) => {
      const aMessenger = new URL(a.url).pathname.startsWith("/chat/") ? 1 : 0;
      const bMessenger = new URL(b.url).pathname.startsWith("/chat/") ? 1 : 0;
      return bMessenger - aMessenger;
    });
    for (const client of eligible) {
      try {
        const navigated = "navigate" in client ? await client.navigate(target.href) : null;
        const targetClient = navigated || client;
        if ("focus" in targetClient) return await targetClient.focus();
      } catch (error) {
        console.warn("APES notification navigation failed; trying another window:", error);
      }
    }
    if (self.clients.openWindow) return await self.clients.openWindow(target.href);
  })());
});
