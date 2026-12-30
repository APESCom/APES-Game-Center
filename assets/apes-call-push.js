(() => {
  "use strict";

  const FUNCTION_NAME = "apes-call-push";
  const SUPABASE_URL = "https://kjnhcsyknsmaxvhylzup.supabase.co";
  const SUPABASE_KEY = "sb_publishable_ivNMNX9_Sl-wrBONFbvE_Q_linepRyq";
  let fallbackClient = null;

  // Prefer APES ONE's shared client. Some pages can load the push helper before
  // the social/Messenger bootstrap has exposed it, so create a compatible fallback
  // instead of failing with a misleading "APES is not connected" message.
  const db = () => {
    if (window.apesSupabaseClient) return window.apesSupabaseClient;
    if (fallbackClient) return fallbackClient;
    if (window.supabase?.createClient) {
      fallbackClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
        auth: {
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: false,
        },
      });
      window.apesSupabaseClient = fallbackClient;
      return fallbackClient;
    }
    return null;
  };
  const button = () => document.querySelector("#apesNotificationPanel .apes-notification-permission");
  let busy = false;

  const isIOS = () => /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isStandalone = () => window.matchMedia("(display-mode: standalone)").matches ||
    window.navigator.standalone === true;

  async function invoke(body) {
    const client = db();
    if (!client) {
      throw new Error(window.supabase?.createClient
        ? "ระบบเชื่อมต่อ APES ยังเริ่มไม่สำเร็จ กรุณารีเฟรชหน้าแล้วลองใหม่"
        : "ส่วนเชื่อมต่อ APES ยังโหลดไม่ครบ กรุณาตรวจอินเทอร์เน็ตแล้วรีเฟรชหน้า");
    }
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
    const chatApp = location.pathname.startsWith("/chat/");
    const workerUrl = chatApp ? "/chat/sw.js" : "/sw.js";
    const workerScope = chatApp ? "/chat/" : "/";
    const expectedScope = new URL(workerScope, location.origin).href;
    const registration = await navigator.serviceWorker.register(workerUrl, { scope: workerScope });

    // Use the registration we explicitly selected. navigator.serviceWorker.ready can
    // resolve to a different controlling registration when APES ONE and APES CHAT
    // share the same origin; returning that registration can attach CHAT push to ONE.
    if (registration.scope !== expectedScope) {
      throw new Error("ลงทะเบียนระบบแจ้งเตือน APES ไม่ตรงกับแอปที่เปิดอยู่");
    }
    if (!registration.active) {
      const worker = registration.installing || registration.waiting;
      if (!worker) throw new Error("Service Worker ของ APES ยังไม่พร้อมใช้งาน");
      await new Promise((resolve, reject) => {
        const onStateChange = () => {
          if (worker.state === "activated") {
            worker.removeEventListener("statechange", onStateChange);
            resolve();
          } else if (worker.state === "redundant") {
            worker.removeEventListener("statechange", onStateChange);
            reject(new Error("Service Worker ของ APES เปิดใช้งานไม่สำเร็จ"));
          }
        };
        worker.addEventListener("statechange", onStateChange);
        onStateChange();
      });
    }
    if (!registration.active) {
      throw new Error("Service Worker ของ APES ยังไม่พร้อมรับการแจ้งเตือน");
    }
    return registration;
  }

  function decodeKey(value) {
    const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
    const raw = atob(base64 + "=".repeat((4 - base64.length % 4) % 4));
    return Uint8Array.from(raw, character => character.charCodeAt(0));
  }

  function matchesApplicationServerKey(subscription, publicKey) {
    const currentKey = subscription?.options?.applicationServerKey;
    // If the browser cannot expose the bound key, do not assume it matches. Recreate the
    // subscription against the server-verified public key rather than risking a 403.
    if (!currentKey) return false;
    const actual = new Uint8Array(currentKey);
    const expected = decodeKey(publicKey);
    return actual.length === expected.length &&
      actual.every((byte, index) => byte === expected[index]);
  }

  async function currentSubscription() {
    const registration = await serviceWorker();
    return { registration, subscription: await registration.pushManager.getSubscription() };
  }

  const isNativeAndroid = () => !!(window.ApesNative && typeof window.ApesNative.getFcmToken === "function");

  async function enableNative() {
    if (!isNativeAndroid()) return false;
    if (typeof window.ApesNative.areNotificationsEnabled === "function" &&
        !window.ApesNative.areNotificationsEnabled()) {
      if (typeof window.ApesNative.requestNotificationPermission === "function") {
        window.ApesNative.requestNotificationPermission();
        await new Promise(resolve => setTimeout(resolve, 1200));
      }
      if (!window.ApesNative.areNotificationsEnabled()) {
        throw new Error("APES ยังไม่ได้รับสิทธิ์แจ้งเตือน กรุณาอนุญาตการแจ้งเตือนในการตั้งค่า Android แล้วกลับมาเปิด APES อีกครั้ง");
      }
    }
    await syncNativeFcmToken();
    const token = window.ApesNative.getFcmToken();
    if (!token) throw new Error("กำลังเชื่อมต่อ Firebase กรุณาปิดแล้วเปิด APES ใหม่");
    const status = await invoke({ action: "fcm_status" });
    if (!status?.enabled) throw new Error("ลงทะเบียนรับสายกับ Firebase ไม่สำเร็จ กรุณาตรวจอินเทอร์เน็ตแล้วลองอีกครั้ง");
    return { enabled: true, native: true };
  }

  async function enable() {
    if (isNativeAndroid()) return await enableNative();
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

    // A PushSubscription is permanently bound to the VAPID public key used at creation.
    // If the server key has changed, retire the old endpoint and subscribe with the current
    // key before saving the replacement. This prevents FCM 403 "invalid JWT provided".
    if (subscription && !matchesApplicationServerKey(subscription, config.publicKey)) {
      const oldEndpoint = subscription.endpoint;
      await invoke({ action: "unsubscribe", endpoint: oldEndpoint });
      const removed = await subscription.unsubscribe();
      if (!removed || await registration.pushManager.getSubscription()) {
        throw new Error("เปลี่ยนกุญแจรับสายเดิมไม่สำเร็จ กรุณาปิดแล้วเปิดการแจ้งเตือนอีกครั้ง");
      }
      subscription = null;
    }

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
    if (isNativeAndroid()) {
      const token = window.ApesNative.getFcmToken();
      if (token) await invoke({ action: "unregister_fcm", token });
      lastNativeFcmToken = "";
      lastNativeRegistrationKey = "";
      lastNativeAccessToken = "";
      return { enabled: false, native: true };
    }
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
      if (isNativeAndroid()) {
        if (typeof window.ApesNative.areNotificationsEnabled === "function" &&
            !window.ApesNative.areNotificationsEnabled()) return false;
        const token = window.ApesNative.getFcmToken();
        if (!token) return false;
        const status = await invoke({ action: "fcm_status" });
        return status?.enabled === true;
      }
      if (!("Notification" in window) || Notification.permission !== "granted") return false;
      const { subscription } = await currentSubscription();
      if (!subscription) return false;
      const config = await invoke({ action: "config" });
      if (!config?.publicKey) return false;
      if (!matchesApplicationServerKey(subscription, config.publicKey)) return false;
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
      } else if (isNativeAndroid() && typeof window.ApesNative.areNotificationsEnabled === "function" &&
                 !window.ApesNative.areNotificationsEnabled()) {
        control.textContent = "🔔 อนุญาตการแจ้งเตือนใน Android";
        control.setAttribute("aria-pressed", "false");
        control.title = "เปิดสิทธิ์การแจ้งเตือนของ APES ONE ในการตั้งค่า Android";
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
      const result = enabled
        ? (isNativeAndroid() ? { enabled: true, native: true } : await disable())
        : await enable();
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

  async function incoming(conversationId, callId) {
    try {
      const result = await invoke({ action: "incoming", conversationId, callId });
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


  let lastNativeFcmToken = "";
  let lastNativeRegistrationKey = "";
  let lastNativeAccessToken = "";
  async function syncNativeFcmToken() {
    try {
      const client = db();
      if (!client || !window.ApesNative?.getFcmToken) return false;
      const token = window.ApesNative.getFcmToken();
      if (!token) return false;
      const { data } = await client.auth.getSession();
      const session = data?.session;
      if (!session?.user || !session.access_token) return false;
      const registrationKey = session.user.id + ":" + token;
      if (registrationKey === lastNativeRegistrationKey) return false;
      await invoke({ action: "register_fcm", token, deviceLabel: "APES Android" });
      lastNativeFcmToken = token;
      lastNativeRegistrationKey = registrationKey;
      lastNativeAccessToken = session.access_token;
      console.info("APES Android call notifications registered.");
      return true;
    } catch (error) {
      console.warn("APES Android FCM registration:", error);
      return false;
    }
  }

  async function unregisterNativeFcmToken() {
    if (!lastNativeFcmToken || !lastNativeAccessToken) return;
    const token = lastNativeFcmToken;
    const accessToken = lastNativeAccessToken;
    lastNativeFcmToken = "";
    lastNativeRegistrationKey = "";
    lastNativeAccessToken = "";
    try {
      await fetch(SUPABASE_URL + "/functions/v1/" + FUNCTION_NAME, {
        method: "POST",
        headers: {
          "Authorization": "Bearer " + accessToken,
          "apikey": SUPABASE_KEY,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ action: "unregister_fcm", token }),
        keepalive: true,
      });
    } catch (error) {
      console.warn("APES Android FCM unregister:", error);
    }
  }

  window.addEventListener("apes:native-ready", () => { syncNativeFcmToken(); });
  window.addEventListener("load", () => { syncNativeFcmToken(); });
  const nativeClient = db();
  nativeClient?.auth?.onAuthStateChange((event, session) => {
    if (session?.user) setTimeout(syncNativeFcmToken, 0);
    else if (event === "SIGNED_OUT") unregisterNativeFcmToken();
  });

  window.apesCallPush = { enable, disable, isEnabled, syncButtonState, toggleNotifications, start, incoming, finish };
})();
