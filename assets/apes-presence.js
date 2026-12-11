(() => {
  "use strict";
  if (!window.supabase?.createClient) return;

  const SUPABASE_URL = "https://kjnhcsyknsmaxvhylzup.supabase.co";
  const SUPABASE_KEY = "sb_publishable_ivNMNX9_Sl-wrBONFbvE_Q_linepRyq";
  const PRESENCE_API = SUPABASE_URL + "/functions/v1/apes-pokdeng-real";
  const client = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });

  let session = null;
  let timer = null;
  let sending = false;
  let lastPing = 0;

  async function heartbeat(force = false) {
    if (!session?.access_token || sending) return;
    const now = Date.now();
    if (!force && now - lastPing < 8000) return;
    sending = true;
    try {
      const response = await fetch(PRESENCE_API, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "apikey": SUPABASE_KEY,
          "Authorization": "Bearer " + session.access_token
        },
        body: JSON.stringify({ action: "presence_heartbeat" }),
        keepalive: true
      });
      if (response.ok) lastPing = Date.now();
      else if (response.status === 403) {
        // Not an active Hidden Realm member: stop retrying until the page or session reloads.
        if (timer) clearInterval(timer);
        timer = null;
      }
    } catch (_) {
      // Presence is best-effort; ordinary APES pages remain usable offline.
    } finally {
      sending = false;
    }
  }

  function setSession(nextSession) {
    session = nextSession || null;
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
    lastPing = 0;
    if (!session?.access_token) return;
    heartbeat(true);
    timer = window.setInterval(() => heartbeat(true), 12000);
  }

  client.auth.getSession().then(({ data, error }) => {
    if (!error) setSession(data.session);
  }).catch(() => {});

  client.auth.onAuthStateChange((_event, nextSession) => setSession(nextSession));
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) heartbeat(true);
  });
  window.addEventListener("focus", () => heartbeat(true));
})();
