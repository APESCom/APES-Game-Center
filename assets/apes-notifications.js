(() => {
  "use strict";
  const button = document.getElementById("apesNotificationsButton");
  if (!button || window.top !== window.self) return;

  const SUPABASE_URL = "https://kjnhcsyknsmaxvhylzup.supabase.co";
  const SUPABASE_KEY = "sb_publishable_ivNMNX9_Sl-wrBONFbvE_Q_linepRyq";
  const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });

  const icons = {
    friend_request: "👥", friend_accepted: "🤝", friend_declined: "👤", pokdeng_friend_invite: "🃏", pokdeng_friend_invite: "🃏",
    message: "✉", post_comment: "💬", comment_reply: "↪",
    post_reaction: "♥", group_comment: "♧", group_reaction: "♥",
    new_follower: "＋", page_follower: "▣", group_join_request: "♧", group_join_approved: "✓", group_join_rejected: "×", page_comment: "▣", page_reaction: "♥", admin_gold_slip_review: "💳", gold_topup_paid: "✦", gold_topup_rejected: "⚠",
    reward_approved: "🏆", reward_rejected: "🎁", reward_fulfilled: "🎉", new_member_registration: "🆕"
  };
  let user = null, channel = null, notifications = [], open = false, refreshTimer = null, unreadTotal = 0;
  let soundEnabled = false, audioContext = null;
  try { soundEnabled = localStorage.getItem("apesNotificationSound") === "on"; } catch (_) {}
  let soundButton = null;
  let callPushLoadPromise = null;

  function ensureCallPushReady() {
    if (window.apesCallPush?.toggleNotifications) return Promise.resolve();

    if (!callPushLoadPromise) {
      callPushLoadPromise = new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = new URL("assets/apes-call-push.js?v=3", document.baseURI).href;
        script.async = true;
        script.onload = () => {
          if (window.apesCallPush?.toggleNotifications) resolve();
          else reject(new Error("ไฟล์ระบบรับสายโหลดแล้ว แต่เริ่มต้นไม่สำเร็จ กรุณารีเฟรชหน้า"));
        };
        script.onerror = () => reject(new Error("โหลดไฟล์ระบบรับสายไม่สำเร็จ กรุณาตรวจอินเทอร์เน็ตแล้วลองอีกครั้ง"));
        document.head.appendChild(script);
      }).catch(error => {
        callPushLoadPromise = null;
        throw error;
      });
    }

    return callPushLoadPromise;
  }
  function updateSoundButton() {
    soundButton.textContent = soundEnabled ? "🔊 ปิดเสียงแจ้งเตือน" : "🔇 เปิดเสียงแจ้งเตือน";
    soundButton.setAttribute("aria-pressed", String(soundEnabled));
  }
  function playNotificationSound() {
    if (!soundEnabled) return;
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return;
      audioContext = audioContext || new AudioContextClass();
      if (audioContext.state === "suspended") audioContext.resume();
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      const now = audioContext.currentTime;
      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(880, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.055, now + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);
      oscillator.connect(gain);
      gain.connect(audioContext.destination);
      oscillator.start(now);
      oscillator.stop(now + 0.21);
    } catch (error) { console.warn("APES notification sound:", error); }
  }

  const panel = document.createElement("section");
  panel.className = "apes-notification-panel";
  panel.id = "apesNotificationPanel";
  panel.hidden = true;
  panel.setAttribute("aria-label", "ศูนย์แจ้งเตือน APES");
  panel.innerHTML = `
    <header class="apes-notification-head">
      <div><b>การแจ้งเตือน</b><small>แจ้งเตือนทันทีเมื่อเปิด APES อยู่</small></div>
      <button type="button" class="apes-notification-close" aria-label="ปิด">×</button>
    </header>
    <div class="apes-notification-tools">
      <button type="button" class="apes-notification-markall">อ่านทั้งหมดแล้ว</button>
      <button type="button" class="apes-notification-permission">🔔 อนุญาตรับสายแม้ไม่ได้เปิด APES</button>
      <button type="button" class="apes-notification-sound">🔇 เปิดเสียงแจ้งเตือน</button>
    </div>
    <div class="apes-notification-list" aria-live="polite"><div class="apes-notification-empty">กำลังโหลด...</div></div>`;
  document.body.appendChild(panel);
  soundButton = panel.querySelector(".apes-notification-sound");

  const badge = button.querySelector(".apes-notification-count");
  const list = panel.querySelector(".apes-notification-list");
  const close = () => { open = false; panel.hidden = true; button.setAttribute("aria-expanded", "false"); };
  const fmtTime = value => {
    const d = new Date(value);
    if (!Number.isFinite(d.getTime())) return "";
    return d.toLocaleString("th-TH", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  };
  const safeTarget = value => {
    try {
      const u = new URL(value || "index.html", location.href);
      return u.origin === location.origin ? u.href : location.origin + "/APES-Game-Center/index.html";
    } catch (_) { return "index.html"; }
  };
  function render() {
    const unread = unreadTotal;
    badge.textContent = unread > 99 ? "99+" : String(unread);
    badge.hidden = unread === 0;
    // Mirror unread totals to the installed APES icon where the OS supports app badging.
    if (navigator.setAppBadge && unread > 0) navigator.setAppBadge(unread).catch(() => {});
    else if (navigator.clearAppBadge && unread === 0) navigator.clearAppBadge().catch(() => {});
    if (!notifications.length) {
      list.innerHTML = '<div class="apes-notification-empty"><span>✧</span><b>ยังไม่มีการแจ้งเตือน</b><small>เมื่อมีความเคลื่อนไหว ระบบจะแสดงไว้ที่นี่</small></div>';
      return;
    }
    list.replaceChildren();
    notifications.forEach(n => {
      const row = document.createElement("button");
      row.type = "button";
      row.className = "apes-notification-item" + (n.read_at ? "" : " is-unread");
      const icon = document.createElement("span");
      icon.className = "apes-notification-icon";
      icon.textContent = icons[n.notification_type] || "🔔";
      const copy = document.createElement("span");
      copy.className = "apes-notification-copy";
      const title = document.createElement("b");
      title.textContent = n.title || "แจ้งเตือน APES";
      const body = document.createElement("span");
      body.textContent = n.body || "";
      const time = document.createElement("small");
      time.textContent = fmtTime(n.created_at);
      copy.append(title, body, time);
      row.append(icon, copy);
      if (!n.read_at) {
        const dot = document.createElement("i");
        dot.className = "apes-notification-unread-dot";
        row.append(dot);
      }
      row.addEventListener("click", async () => {
        if (!n.read_at) {
          const { error } = await db.from("apes_notifications").update({ read_at: new Date().toISOString() }).eq("id", n.id).eq("recipient_id", user.id);
          if (error) console.warn("APES notification read state:", error);
        }
        location.href = safeTarget(n.target_url);
      });
      list.append(row);
    });
  }
  async function refresh() {
    if (!user) return;
    const [{ data, error }, { count, error: countError }] = await Promise.all([
      db.from("apes_notifications")
        .select("id,actor_id,notification_type,title,body,target_url,entity_id,created_at,read_at")
        .eq("recipient_id", user.id).order("created_at", { ascending: false }).limit(40),
      db.from("apes_notifications").select("id", { count: "exact", head: true })
        .eq("recipient_id", user.id).is("read_at", null)
    ]);
    if (error) {
      console.warn("APES notifications:", error);
      list.innerHTML = '<div class="apes-notification-empty">โหลดการแจ้งเตือนไม่สำเร็จ กรุณาลองใหม่</div>';
      return;
    }
    notifications = data || [];
    unreadTotal = countError ? notifications.filter(n => !n.read_at).length : (count || 0);
    render();
  }
  function toast(n) {
    let node = document.getElementById("apesNotificationToast");
    if (!node) {
      node = document.createElement("div");
      node.id = "apesNotificationToast";
      node.className = "apes-notification-toast";
      node.setAttribute("role", "status");
      document.body.appendChild(node);
    }
    node.textContent = (icons[n.notification_type] || "🔔") + " " + (n.title || "แจ้งเตือนใหม่") + (n.body ? " · " + n.body : "");
    node.classList.add("show");
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => node.classList.remove("show"), 4200);
  }
  function onNewNotification(n) {
    refresh();
    if (!n || n.recipient_id !== user?.id) return;
    if (n.notification_type === "new_member_registration") playNotificationSound();
    if (document.hidden && "Notification" in window && Notification.permission === "granted") {
      (async () => {
        const options = {
          body: n.body || "มีการแจ้งเตือนใหม่",
          icon: new URL("assets/apes-favicon.svg", location.href).href,
          badge: new URL("assets/apes-favicon.svg", location.href).href,
          tag: "apes-" + n.id,
          data: { url: safeTarget(n.target_url) }
        };
        try {
          if ("serviceWorker" in navigator) {
            const registration = await navigator.serviceWorker.ready;
            await registration.showNotification(n.title || "APES", options);
          } else if (!/iPhone|iPad|iPod/i.test(navigator.userAgent)) {
            const notice = new Notification(n.title || "APES", options);
            notice.onclick = () => { window.focus(); location.href = safeTarget(n.target_url); };
          }
        } catch (error) { console.warn("APES system notification:", error); }
      })();
    } else if (!document.hidden) {
      toast(n);
    }
  }
  button.addEventListener("click", async () => {
    open = !open;
    panel.hidden = !open;
    button.setAttribute("aria-expanded", String(open));
    if (open) await refresh();
  });
  updateSoundButton();
  soundButton.addEventListener("click", () => {
    soundEnabled = !soundEnabled;
    try { localStorage.setItem("apesNotificationSound", soundEnabled ? "on" : "off"); } catch (_) {}
    updateSoundButton();
    if (soundEnabled) playNotificationSound();
  });
  panel.querySelector(".apes-notification-close").addEventListener("click", close);
  panel.querySelector(".apes-notification-markall").addEventListener("click", async () => {
    if (!user) return;
    const { error } = await db.from("apes_notifications").update({ read_at: new Date().toISOString() })
      .eq("recipient_id", user.id).is("read_at", null);
    if (error) console.warn("APES mark all notifications:", error);
    await refresh();
  });
  panel.querySelector(".apes-notification-permission").addEventListener("click", async event => {
    const control = event.currentTarget;
    control.disabled = true;
    try {
      if (!window.apesCallPush?.toggleNotifications) {
        control.textContent = "กำลังโหลดระบบรับสาย...";
        await ensureCallPushReady();
      }
      await window.apesCallPush.toggleNotifications().catch(() => {});
    } catch (error) {
      console.error("APES background call loader:", error);
      control.textContent = "โหลดระบบรับสายไม่สำเร็จ — แตะเพื่อลองอีกครั้ง";
      alert(error.message || "โหลดระบบรับสายไม่สำเร็จ กรุณารีเฟรชหน้า");
    } finally {
      control.disabled = false;
    }
  });
  document.addEventListener("click", event => {
    if (open && !panel.contains(event.target) && !button.contains(event.target)) close();
  });
  document.addEventListener("keydown", event => { if (event.key === "Escape") close(); });

  const destination = location.hash.match(/^#view-(feed|groups|pages)$/);
  if (destination) {
    setTimeout(() => document.querySelector('.section-tab[data-view="' + destination[1] + '"]')?.click(), 0);
  } else if (location.hash === "#friends") {
    setTimeout(() => document.getElementById("profileFriendRequestsButton")?.click(), 250);
  }

  db.auth.getUser().then(async ({ data, error }) => {
    if (error || !data.user) return;
    user = data.user;
    await refresh();
    channel = db.channel("apes-notifications-" + user.id)
      .on("postgres_changes", {
        event: "INSERT", schema: "public", table: "apes_notifications",
        filter: "recipient_id=eq." + user.id
      }, payload => onNewNotification(payload.new))
      .subscribe();
    refreshTimer = setInterval(refresh, 60000);
  });
  window.addEventListener("beforeunload", () => {
    if (channel) db.removeChannel(channel);
    if (refreshTimer) clearInterval(refreshTimer);
  });
})();
