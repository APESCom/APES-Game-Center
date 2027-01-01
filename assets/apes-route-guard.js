(() => {
  "use strict";
  const SUPABASE_URL = "https://kjnhcsyknsmaxvhylzup.supabase.co";
  const SUPABASE_KEY = "sb_publishable_ivNMNX9_Sl-wrBONFbvE_Q_linepRyq";
  const LOGIN_URL = new URL("login.html", window.location.href).href;
  // Recovery links may be redirected to the app Site URL instead of login.html.
  // Forward the untouched Supabase callback fragment before any homepage client can consume it.
  const callbackParams = new URLSearchParams(window.location.search);
  const callbackHash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  const isRecoveryCallback =
    callbackHash.get("type") === "recovery" ||
    callbackParams.get("type") === "recovery" ||
    callbackParams.get("flow") === "recovery";
  if (isRecoveryCallback) {
    const recoveryLogin = new URL(LOGIN_URL);
    recoveryLogin.searchParams.set("flow", "recovery");
    if (callbackParams.has("code")) {
      recoveryLogin.searchParams.set("code", callbackParams.get("code"));
    }
    recoveryLogin.hash = window.location.hash;
    window.location.replace(recoveryLogin.href);
    return;
  }
  if (!window.supabase?.createClient) {
    window.location.replace(LOGIN_URL);
    return;
  }
  const client = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: true, experimental: { recoveryCodes: true } }
  });
  client.auth.getSession().then(({ data, error }) => {
    if (error || !data.session) {
      window.location.replace(LOGIN_URL);
      return;
    }
    client.auth.mfa.getAuthenticatorAssuranceLevel().then(({data:aal,error:aalError}) => {
      if (aalError || (aal?.nextLevel === "aal2" && aal?.currentLevel !== "aal2")) {
        const login = new URL(LOGIN_URL);
        login.searchParams.set("mfa","required");
        login.searchParams.set("next",window.location.pathname + window.location.search + window.location.hash);
        window.location.replace(login.href);
        return;
      }
      document.documentElement.classList.remove("apes-auth-check");
    }).catch(() => window.location.replace(LOGIN_URL));
    client.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") window.location.replace(LOGIN_URL);
    });
  }).catch(() => window.location.replace(LOGIN_URL));
})();