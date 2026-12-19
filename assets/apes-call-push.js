(() => {
  "use strict";

  const FUNCTION_NAME = "apes-call-push";
  const VAPID_KEY_STORAGE = "apesPushVapidPublicKey";
  const db = () => window.apesSupabaseClient || null;
  const button = () => document.querySelector("#apesNotificationPanel .apes-notification-permission");
  let busy = false;

  const isIOS = () => /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isStandalone = () => window.matchMedia("(display-mode: standalone)").matches ||
    window.navigator.standalone === true;

  async function invoke(body) {
    const client = db();
    if (!client) throw new Error("ยังเชื่อมต่อ APES ไม่เสร็จ กรุณาลองใหม่");
    const { data, error } = await client.functions.invoke(FUNCTION_NAME, { body });
    if (error) throw new Error(error.message || "เชื่อมต่อระบบแจ้งเตือนสายไม่สำเร็จ");
    if (data?.error) throw new Error(data.error);
    return data;
  }

  async function serviceWorker() {
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
      throw new Error("เบราว์เซอร์นี้ยังไม่รองรับ Web Push");
    }
    if (location.protocol !== "https:" && location.hostname !== "localhost") {
      throw new Error("การแจ้งเตือนสายต้องเปิดผ่าน HTTPS");
    }
    await navigator.serviceWorker.register(new URL("./sw.js", document.baseURI), { scope: "./" });
    return await navigator.serviceWorker.ready;
  }

  function decodeKey(value) {
    const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
    const raw = atob(base64 + "=".repeat((4 - base64.length % 4) % 4));
    return Uint8Array.from(raw, character => character.charCodeAt(0));
  }

  function matchesApplicationServerKey(subscription, expectedKey, publicKey) {
    const currentKey = subscription?.options?.applicationServerKey;
    if (currentKey) {
      try {
        const actual = new Uint8Array(currentKey);
        if (actual.length !== expectedKey.length) return false;
        return actual.every((byte, index) => byte === expectedKey[index]);
      } catch (_) {
        return false;
      }
    }

    // Some browser versions do not expose applicationServerKey on an existing
    // PushSubscription. Fall back to the last public key successfully registered.
    try {
      return localStorage.getItem(VAPID_KEY_STORAGE) === publicKey;
    } catch (_) {
      return false;
    }
  }

  async function currentSubscription() {
    const registration = await serviceWorker();
    return { registration, subscription: await registration.pushManager.getSubscription() };
  }

  async function enable() {
    if (!("Notification" in window)) throw new Error("อุปกรณ์นี้ไม่รองรับการแจ้งเตือน");
    if (isIOS() && !isStandalone()) {
      throw new Error("บน iPhone/iPad ต้องเพิ่ม APES ไปยังหน้าจอโฮมก่อน แล้วเปิด APES จากไอคอนนั้น");
    }

    // Request permission immediately from the user's button gesture, before awaiting anything else.
    const permissionPromise = Notification.permission === "granted"
      ? Promise.resolve("granted")
      : Notification.requestPermission();
    const permission = await permissionPromise;
    if (permission !== "granted") {
      throw new Error(permission === "denied"
        ? "การแจ้งเตือนถูกปิดในการตั้งค่าเบราว์เซอร์"
        : "ยังไม่ได้อนุญาตการแจ้งเตือน");
    }

    const { registration } = await currentSubscription();
    const config = await invoke({ action: "config" });
    if (!config?.publicKey) throw new Error("เซิร์ฟเวอร์ยังไม่ได้ตั้งค่า VAPID Web Push");
    const applicationServerKey = decodeKey(config.publicKey);

    let subscription = await registration.pushManager.getSubscription();
    // Push subscriptions are bound to the VAPID public key used at creation.
    // Recreate an old subscription when the server key has been rotated.
    if (subscription && !matchesApplicationServerKey(subscription, applicationServerKey, config.publicKey)) {
      await invoke({ action: "unsubscribe", endpoint: subscription.endpoint });
      await subscription.unsubscribe();
      subscription = await registration.pushManager.getSubscription();
      if (subscription) throw new Error("อุปกรณ์ยังยกเลิกการสมัครรับแจ้งเตือนเดิมไม่สำเร็จ กรุณาปิดและเปิดแอป APES ใหม่");
    }

    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey,
      });
    }

    const { error } = await db().functions.invoke(FUNCTION_NAME, {
      body: {
        action: "subscribe",
        subscription: subscription.toJSON(),
        userAgent: navigator.userAgent,
      },
    });
    if (error) throw new Error(error.message || "บันทึกอุปกรณ์สำหรับรับสายไม่สำเร็จ");
    try { localStorage.setItem(VAPID_KEY_STORAGE, config.publicKey); } catch (_) {}
    return { enabled: true };
  }

  async function disable() {
    const { subscription } = await currentSubscription();
    if (subscription) {
      try {
        await invoke({ action: "unsubscribe", endpoint: subscription.endpoint });
      } finally {
        await subscription.unsubscribe().catch(() => false);
      }
    } else {
      await invoke({ action: "unsubscribe" });
    }
    return { enabled: false };
  }

  async function isEnabled() {
    try {
      if (!("Notification" in window) || Notification.permission !== "granted") return false;
      const { subscription } = await currentSubscription();
      if (!subscription) return false;

      // Treat a subscription made with a different VAPID key as disabled so
      // the existing Enable button can renew it instead of incorrectly toggling it off.
      const config = await invoke({ action: "config" });
      if (!config?.publicKey || !matchesApplicationServerKey(subscription, decodeKey(config.publicKey), config.publicKey)) {
        return false;
      }

      const status = await invoke({ action: "status", endpoint: subscription.endpoint });
      return status?.enabled === true;
    } catch (error) {
      console.warn("APES push registration status:", error);
      return false;
    }
  }

  async function syncButtonState() {
    const control = button();
    if (!control) return false;
    control.disabled = true;
    try {
      const enabled = await isEnabled();
      if (enabled) {
        control.textContent = "✓ เปิดรับสายเบื้องหลังแล้ว";
        control.setAttribute("aria-pressed", "true");
        control.title = "อุปกรณ์นี้สมัครรับสายเบื้องหลังแล้ว";
      } else if ("Notification" in window && Notification.permission === "denied") {
        control.textContent = "🔔 เปิดสิทธิ์แจ้งเตือนใน Chrome";
        control.setAttribute("aria-pressed", "false");
        control.title = "อนุญาตการแจ้งเตือนสำหรับ apesone.com ในการตั้งค่า Chrome";
      } else {
        control.textContent = "🔔 อนุญาตรับสายแม้ไม่ได้เปิด APES";
        control.setAttribute("aria-pressed", "false");
        control.title = "เปิดการรับสายเบื้องหลังบนอุปกรณ์นี้";
      }
      return enabled;
    } catch (error) {
      console.warn("APES push status check:", error);
      control.textContent = "🔔 ตรวจสอบสถานะรับสายอีกครั้ง";
      control.setAttribute("aria-pressed", "false");
      return false;
    } finally {
      control.disabled = false;
    }
  }

  async function toggleNotifications() {
    if (busy) return { enabled: await isEnabled(), busy: true };
    busy = true;
    const control = button();
    if (control) control.disabled = true;
    try {
      const enabled = await isEnabled();
      const result = enabled ? await disable() : await enable();
      if (control) {
        control.textContent = result.enabled
          ? "✓ เปิดรับสายเบื้องหลังแล้ว"
          : "🔔 อนุญาตรับสายแม้ไม่ได้เปิด APES";
        control.setAttribute("aria-pressed", String(result.enabled));
      }
      return result;
    } catch (error) {
      if (control) control.textContent = "🔔 ตั้งค่ารับสายไม่สำเร็จ — แตะเพื่อลองอีกครั้ง";
      console.warn("APES background call push:", error);
      alert(error.message || "ตั้งค่าการแจ้งเตือนสายไม่สำเร็จ");
      throw error;
    } finally {
      busy = false;
      if (control) control.disabled = false;
    }
  }

  async function start({ conversationId, callId, kind }) {
    return await invoke({ action: "start", conversationId, callId, kind });
  }

  async function incoming(conversationId) {
    try {
      const result = await invoke({ action: "incoming", conversationId });
      return result?.incoming || null;
    } catch (error) {
      console.warn("APES incoming call recovery:", error);
      return null;
    }
  }

  async function finish(callId, event) {
    try {
      return await invoke({ action: "finish", callId, event });
    } catch (error) {
      console.warn("APES call state update:", error);
      return null;
    }
  }

  window.apesCallPush = { enable, disable, isEnabled, syncButtonState, toggleNotifications, start, incoming, finish };
})();
