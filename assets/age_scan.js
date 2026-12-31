(() => {
  "use strict";
  const SUPABASE_URL = "https://kjnhcsyknsmaxvhylzup.supabase.co";
  const SUPABASE_KEY = "sb_publishable_ivNMNX9_Sl-wrBONFbvE_Q_linepRyq";
  const MIN_AGE = 35;
  const client = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
  });
  window.apesSupabaseClient = client;

  async function check() {
    const { data, error } = await client.auth.getSession();
    if (error || !data.session) return {
      eligible: false, age_eligible: false, pass_granted: false,
      reason: "authentication_required"
    };
    const response = await fetch(SUPABASE_URL + "/functions/v1/apes-age-gate", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: SUPABASE_KEY,
        Authorization: "Bearer " + data.session.access_token
      },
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
      minimum_age_35_required: "บัญชีนี้ยังไม่ผ่านเกณฑ์อายุ 35 ปีบริบูรณ์",
      hidden_realm_pass_required: "คุณผ่านเกณฑ์อายุแล้ว แต่ต้องได้รับบัตรผ่านจากแอดมินก่อนจึงจะเข้าแดนลับแลได้"
    };
    if (node) node.textContent = messages[reason] || "ตรวจสอบสิทธิ์ไม่สำเร็จ กรุณาลองอีกครั้ง";
  }

  function requestStatusText(status) {
    if (status === "requested") return "ส่งคำขอแล้ว กรุณารอแอดมินสอบถามข้อมูลในแชท";
    if (status === "info_collected") return "แอดมินกำลังตรวจสอบข้อมูลของคุณ";
    if (status === "terms_sent") return "แอดมินส่งวัตถุประสงค์และกติกาแล้ว กรุณาอ่านในแชท";
    if (status === "rejected") return "คำขอก่อนหน้านี้ไม่ได้รับอนุมัติ คุณสามารถติดต่อแอดมินเพื่อสอบถามได้";
    return "คุณผ่านเกณฑ์อายุแล้ว กรุณาขอบัตรผ่านจากแอดมินแดนลับแล";
  }

  async function openRealmChat(button, status) {
    if (!button) return;
    button.disabled = true;
    const original = button.textContent;
    button.textContent = "กำลังเปิดแชท...";
    try {
      const { data, error } = await client.rpc("create_hidden_realm_access_request");
      if (error) throw error;
      if (data?.pass_granted) {
        location.reload();
        return;
      }
      if (!data?.conversation_id) throw new Error("hidden_realm_conversation_missing");
      location.href = "messenger.html?conversation=" + encodeURIComponent(data.conversation_id);
    } catch (error) {
      const message = String(error?.message || "");
      const friendly = {
        authentication_required: "กรุณาเข้าสู่ระบบก่อนขอบัตรผ่าน",
        birth_date_required: "กรุณาบันทึกวันเกิดในโปรไฟล์ก่อน",
        minimum_age_35_required: "แดนลับแลเปิดสำหรับสมาชิกอายุ 35 ปีขึ้นไปเท่านั้น",
        hidden_realm_admin_not_configured: "ยังไม่ได้กำหนดแอดมินแดนลับแล กรุณาติดต่อเจ้าของเว็บไซต์"
      };
      if (status) status.textContent = friendly[message] || "เปิดคำขอไม่สำเร็จ: " + message;
      button.disabled = false;
      button.textContent = original;
    }
  }

  async function init() {
    const menu = document.getElementById("apesHiddenRealmMenu");
    const mobileMenu = document.getElementById("apesMobileHiddenRealmMenu");
    if ((menu || mobileMenu) && !document.body.dataset.apesAgeGate) {
      if (menu) menu.hidden = true;
      if (mobileMenu) mobileMenu.hidden = true;
      menu.hidden = true;
      try {
        const result = await check();
        if (menu) {
          menu.hidden = !result.age_eligible;
          menu.title = result.pass_granted
            ? "เข้าแดนลับแล"
            : "อายุผ่านเกณฑ์แล้ว — ต้องขอบัตรผ่านจากแอดมิน";
        }
        if (mobileMenu) {
          mobileMenu.hidden = !result.age_eligible;
          mobileMenu.setAttribute("aria-label", result.pass_granted
            ? "เข้าแดนลับแล"
            : "แดนลับแล — ดูเงื่อนไขและขอบัตรผ่าน");
        }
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
    const requestPanel = document.getElementById("realmPassPanel");
    const requestButton = document.getElementById("realmPassRequestButton");
    const retry = document.getElementById("retryButton") ||
      document.getElementById("apesPokdengAgeRetry");
    const login = document.getElementById("apesPokdengAgeLogin");
    const overlay = document.getElementById("apesPokdengAgeGate");
    const realmHomeRoot = document.getElementById("realmHomeRoot");
    const realmAccessScreen = document.getElementById("realmAccessScreen");

    if (requestButton) {
      requestButton.addEventListener("click", () => openRealmChat(requestButton, status));
    }

    const runCheck = async () => {
      if (content) content.hidden = true;
      if (requestPanel) requestPanel.hidden = true;
      if (overlay) overlay.hidden = false;
      if (mode === "realm-world") {
        if (realmHomeRoot) realmHomeRoot.hidden = true;
        if (realmAccessScreen) realmAccessScreen.hidden = false;
      }
      if (retry) retry.disabled = true;
      if (status) status.textContent = "กำลังตรวจสอบสิทธิ์สมาชิก APES…";
      try {
        const result = await check();
        if (!result.age_eligible) {
          showStatus(status, result.reason || "minimum_age_not_met");
          if (login) login.hidden = result.reason !== "authentication_required";
          if (mode === "realm-world" && retry) retry.hidden = false;
          return;
        }

        if (mode === "rules") {
          if (status) status.textContent = "ผ่านเกณฑ์อายุ 35 ปีบริบูรณ์แล้ว กรุณาอ่านวัตถุประสงค์และกติกาให้ครบก่อนดำเนินการ";
          if (content) content.hidden = false;
          if (overlay) overlay.hidden = true;
          return;
        }

        if (mode === "redirect") {
          if (result.pass_granted) {
            location.replace("hidden-realm-world.html");
          } else if (sessionStorage.getItem("apesHiddenRealmRulesAccepted")) {
            location.replace("hidden-realm-games.html");
          } else {
            location.replace("hidden-realm-rules.html");
          }
          return;
        }

        if (mode !== "rules" && !result.pass_granted && !sessionStorage.getItem("apesHiddenRealmRulesAccepted")) {
          location.replace("hidden-realm-rules.html");
          return;
        }

        if (mode === "realm-world") {
          if (!result.pass_granted) {
            location.replace("hidden-realm-games.html");
            return;
          }
          if (menu) {
            menu.hidden = false;
            menu.title = "คุณอยู่ในแดนลับแล";
          }
          document.body.removeAttribute("data-apes-age-gate");
          if (realmAccessScreen) realmAccessScreen.hidden = true;
          if (realmHomeRoot) realmHomeRoot.hidden = false;
          return;
        }

        if (mode === "catalogue" && result.pass_granted) {
          const playMode = new URLSearchParams(location.search).get("play") === "1";
          if (playMode) {
            if (status) status.textContent = "ตรวจสอบบัตรผ่านสำเร็จ ยินดีต้อนรับสู่สนามเกมแดนลับแล";
            if (content) content.hidden = false;
            if (overlay) overlay.hidden = true;
            return;
          }
          location.replace("hidden-realm-world.html");
          return;
        }

        if (mode === "catalogue" && !result.pass_granted) {
          if (status) status.textContent = requestStatusText(result.request_status);
          if (requestPanel) requestPanel.hidden = false;
          if (requestButton) requestButton.textContent =
            result.request_status && result.request_status !== "rejected"
              ? "เปิดแชทกับแอดมิน"
              : "ขอบัตรผ่านแดนลับแล";
          if (overlay) overlay.hidden = true;
          return;
        }

        if (!result.pass_granted) {
          showStatus(status, "hidden_realm_pass_required");
          return;
        }

        if (mode === "catalogue") {
          if (status) status.textContent = "ตรวจสอบบัตรผ่านสำเร็จ ยินดีต้อนรับสู่แดนลับแล";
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
        if (status) status.textContent = "ตรวจสอบสิทธิ์ไม่สำเร็จ กรุณาลองอีกครั้ง";
        if (mode === "realm-world") {
          if (realmHomeRoot) realmHomeRoot.hidden = true;
          if (realmAccessScreen) realmAccessScreen.hidden = false;
          if (retry) retry.hidden = false;
        }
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
