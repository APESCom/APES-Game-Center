(() => {
  "use strict";
  const SUPABASE_URL = "https://kjnhcsyknsmaxvhylzup.supabase.co";
  const SUPABASE_KEY = "sb_publishable_ivNMNX9_Sl-wrBONFbvE_Q_linepRyq";
  const MIN_AGE = 35;
  const client = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });

  async function check() {
    const { data, error } = await client.auth.getSession();
    if (error || !data.session) return { eligible: false, reason: "authentication_required" };
    const response = await fetch(SUPABASE_URL + "/functions/v1/apes-age-gate", {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: SUPABASE_KEY,
        Authorization: "Bearer " + data.session.access_token },
      body: JSON.stringify({ action: "check" })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.ok) throw new Error(result.error || "age_check_failed");
    return result;
  }

  function showStatus(node, reason) {
    const messages = {
      authentication_required: "กรุณาเข้าสู่ระบบ APES ก่อนเข้าใช้งาน",
      birth_date_required: "บัญชีนี้ยังไม่มีข้อมูลวันเกิด กรุณาบันทึกวันเกิดในโปรไฟล์ APES",
      invalid_birth_date: "ข้อมูลวันเกิดไม่ถูกต้อง กรุณาตรวจสอบข้อมูลในโปรไฟล์ APES",
      minimum_age_not_met: "บัญชีนี้ยังไม่ผ่านเกณฑ์อายุ 35 ปีบริบูรณ์",
      minimum_age_35_required: "บัญชีนี้ยังไม่ผ่านเกณฑ์อายุ 35 ปีบริบูรณ์"
    };
    if (node) node.textContent = messages[reason] || "ตรวจสอบอายุไม่สำเร็จ กรุณาลองอีกครั้ง";
  }

  async function init() {
    const menu = document.getElementById("apesHiddenRealmMenu");
    if (menu) {
      menu.hidden = true;
      try {
        const result = await check();
        menu.hidden = !result.eligible;
      } catch (error) {
        console.error("APES age scan:", error);
        menu.hidden = true;
      }
      return;
    }

    const mode = document.body.dataset.apesAgeGate;
    if (!mode) return;
    const status = document.getElementById("ageStatus") ||
      document.getElementById("apesPokdengAgeMessage");
    const content = document.getElementById("ageGatedContent");
    const retry = document.getElementById("retryButton") ||
      document.getElementById("apesPokdengAgeRetry");
    const login = document.getElementById("apesPokdengAgeLogin");
    const overlay = document.getElementById("apesPokdengAgeGate");
    const runCheck = async () => {
      if (content) content.hidden = true;
      if (overlay) overlay.hidden = false;
      if (retry) retry.disabled = true;
      if (status) status.textContent = "กำลังตรวจสอบสิทธิ์สมาชิก APES…";
      try {
        const result = await check();
        if (!result.eligible) {
          showStatus(status, result.reason || "minimum_age_not_met");
          if (login) login.hidden = result.reason !== "authentication_required";
          return;
        }
        if (mode === "redirect") {
          location.replace("hidden-realm-games.html");
          return;
        }
        if (mode === "catalogue") {
          if (status) status.textContent = "ผ่านการตรวจสอบอายุแล้ว ยินดีต้อนรับสู่แดนลับแล";
          if (content) content.hidden = false;
          if (overlay) overlay.hidden = true;
          return;
        }
        if (mode === "launch-script") {
          if (overlay) overlay.hidden = true;
          const source = document.getElementById("apesPokdengAppSource");
          if (source && !document.getElementById("apesPokdengAppRuntime")) {
            const script = document.createElement("script");
            script.id = "apesPokdengAppRuntime";
            script.textContent = source.textContent;
            document.body.appendChild(script);
          }
        }
      } catch (error) {
        console.error("APES age scan:", error);
        if (status) status.textContent = "ตรวจสอบอายุไม่สำเร็จ กรุณาลองอีกครั้ง";
      } finally {
        if (retry) retry.disabled = false;
      }
    };
    if (retry) retry.addEventListener("click", runCheck);
    await runCheck();
  }

  window.APESAgeScan = { check, minimumAge: MIN_AGE };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();
})();