(() => {
  "use strict";
  const SUPABASE_URL = "https://kjnhcsyknsmaxvhylzup.supabase.co";
  const SUPABASE_KEY = "sb_publishable_ivNMNX9_Sl-wrBONFbvE_Q_linepRyq";
  const LOGIN_URL = new URL("index.html", window.location.href).href;
  if (!window.supabase?.createClient) {
    window.location.replace(LOGIN_URL);
    return;
  }
  const client = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: true }
  });
  client.auth.getSession().then(({ data, error }) => {
    if (error || !data.session) {
      window.location.replace(LOGIN_URL);
      return;
    }
    document.documentElement.classList.remove("apes-auth-check");
    client.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") window.location.replace(LOGIN_URL);
    });
  }).catch(() => window.location.replace(LOGIN_URL));
})();