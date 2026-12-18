(() => {
  "use strict";

  const FUNCTION_NAME = "apes-call-push";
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
    if (typeof value !== "string") {
      throw new Error("เซิร์ฟเวอร์ไม่ได้ส่ง VAPID public key มา กรุณาตรวจ WEB_PUSH_PUBLIC_KEY");
    }

    const encoded = value.trim();
    const unpadded = encoded.replace(/=+$/, "");
    if (!/^[A-Za-z0-9_-]+$/.test(unpadded) || unpadded.length !== 87) {
      throw new Error(
        "WEB_PUSH_PUBLIC_KEY ไม่ถูกต้อง: ได้รับ " + unpadded.length +
        " ตัวอักษร แต่ต้องเป็น VAPID publicKey 87 ตัว กรุณาคัดลอก publicKey ให้ครบ ไม่ใช่ privateKey"
      );
    }

    const base64 = unpadded.replace(/-/g, "+").replace(/_/g, "/");
    let raw;
    try {
      raw = atob(base64 + "=".repeat((4 - base64.length % 4) % 4));
    } catch {
      throw new Error("WEB_PUSH_PUBLIC_KEY ไม่ใช่ Base64URL ที่ถูกต้อง กรุณาตรวจค่า Secret ใน Supabase");
    }

    const key = Uint8Array.from(raw, character => character.charCodeAt(0));
    if (key.length !== 65 || key[0] !== 0x04) {
      throw new Error("VAPID publicKey ต้องถอดรหัสได้ 65 ไบต์และขึ้นต้นด้วย 04 กรุณาสร้างและบันทึกคู่คีย์ใหม่ให้ถูกต้อง");
    }
    return key;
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

    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: decodeKey(config.publicKey),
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
      const { subscription } = await currentSubscription();
      return !!subscription && Notification.permission === "granted";
    } catch {
      return false;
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
      if (control) control.textContent = result.enabled
        ? "✓ เปิดรับสายเข้าแม้ไม่ได้เปิด APES"
        : "🔔 อนุญาตรับสายแม้ไม่ได้เปิด APES";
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

  window.apesCallPush = { enable, disable, isEnabled, toggleNotifications, start, incoming, finish };
})();
