(() => {
  "use strict";
  const URL_BASE = "https://kjnhcsyknsmaxvhylzup.supabase.co";
  const PUBLIC_KEY = "sb_publishable_ivNMNX9_Sl-wrBONFbvE_Q_linepRyq";
  const APP_URL = new URL("game-center.html", location.href).href;
  const $ = (id) => document.getElementById(id);
  const status = $("authMessage");
  const loginForm = $("loginForm");
  const loginButton = $("loginButton");
  const registerButton = $("registerButton");
  const dialog = $("registerDialog");
  const registerForm = $("registerForm");
  let redirecting = false;
  const supabase = window.supabase.createClient(URL_BASE, PUBLIC_KEY, {
    auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: true }
  });
  function showMessage(text, kind = "info") {
    status.textContent = text || "";
    status.dataset.kind = kind;
  }
  function enterApp() {
    if (redirecting) return;
    redirecting = true;
    showMessage("เข้าสู่ระบบสำเร็จ กำลังเข้าสู่ APES…", "success");
    location.replace(APP_URL);
  }
  function errorText(error) {
    const value = String(error?.message || "").toLowerCase();
    if (value.includes("invalid login credentials")) return "อีเมลหรือรหัสผ่านไม่ถูกต้อง";
    if (value.includes("email not confirmed")) return "กรุณายืนยันอีเมลก่อนเข้าสู่ระบบ";
    if (value.includes("already registered")) return "อีเมลนี้สมัครสมาชิกไว้แล้ว กรุณาเข้าสู่ระบบ";
    if (value.includes("rate limit") || value.includes("too many")) return "ทำรายการบ่อยเกินไป กรุณารอสักครู่";
    if (value.includes("fetch") || value.includes("network")) return "เชื่อมต่อระบบไม่ได้ กรุณาตรวจสอบอินเทอร์เน็ต";
    return error?.message || "เกิดข้อผิดพลาด กรุณาลองใหม่";
  }
  supabase.auth.onAuthStateChange((event, session) => {
    if ((event === "SIGNED_IN" || event === "INITIAL_SESSION") && session) {
      setTimeout(enterApp, 0);
    }
  });
  supabase.auth.getSession().then(({ data, error }) => {
    if (error) showMessage(errorText(error), "error");
    else if (data.session) enterApp();
  });
  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    loginButton.disabled = true;
    loginButton.textContent = "กำลังเข้าสู่ระบบ…";
    showMessage("");
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: $("loginEmail").value.trim(),
        password: $("loginPassword").value
      });
      if (error) throw error;
      if (data.session) enterApp();
    } catch (error) {
      showMessage(errorText(error), "error");
    } finally {
      loginButton.disabled = false;
      loginButton.textContent = "LOGIN • เข้าสู่ระบบ";
    }
  });
  registerButton.addEventListener("click", () => {
    showMessage("");
    dialog.showModal();
  });
  $("closeRegister").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
  const birth = $("birthDate");
  const today = new Date();
  birth.max = [today.getFullYear(), String(today.getMonth() + 1).padStart(2, "0"), String(today.getDate()).padStart(2, "0")].join("-");
  registerForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const fullName = $("fullName").value.trim().replace(/\s+/g, " ");
    const email = $("registerEmail").value.trim();
    const phone = $("phone").value.trim().replace(/[\\s()-]/g, "");
    const birthDate = birth.value;
    const address = $("address").value.trim();
    const password = $("registerPassword").value;
    const confirmation = $("confirmPassword").value;
    const formMessage = $("registerMessage");
    if (!fullName || !email || !phone || !birthDate || !address) {
      formMessage.textContent = "กรุณากรอกข้อมูลให้ครบทุกช่อง";
      return;
    }
    if (!/^\\+?\\d{8,15}$/.test(phone)) {
      formMessage.textContent = "กรุณาตรวจสอบรูปแบบเบอร์โทรศัพท์";
      return;
    }
    if (new Date(birthDate + "T00:00:00") > new Date()) {
      formMessage.textContent = "วันเกิดต้องไม่เป็นวันที่ในอนาคต";
      return;
    }
    if (password.length < 8) {
      formMessage.textContent = "รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร";
      return;
    }
    if (password !== confirmation) {
      formMessage.textContent = "รหัสผ่านและการยืนยันรหัสผ่านไม่ตรงกัน";
      return;
    }
    const submit = $("createAccountButton");
    submit.disabled = true;
    submit.textContent = "กำลังสมัครสมาชิก…";
    formMessage.textContent = "";
    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            display_name: fullName,
            full_name: fullName,
            phone,
            birth_date: birthDate,
            address
          },
          emailRedirectTo: new URL("index.html", location.href).href
        }
      });
      if (error) throw error;
      registerForm.reset();
      dialog.close();
      if (data.session) enterApp();
      else showMessage("สมัครสมาชิกเรียบร้อยแล้ว กรุณาเปิดอีเมลเพื่อยืนยันบัญชีก่อนเข้าสู่ระบบ", "success");
    } catch (error) {
      formMessage.textContent = errorText(error);
    } finally {
      submit.disabled = false;
      submit.textContent = "สร้างบัญชี APES";
    }
  });
})();