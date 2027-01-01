(() => {
  "use strict";
  const URL_BASE = "https://kjnhcsyknsmaxvhylzup.supabase.co";
  const PUBLIC_KEY = "sb_publishable_ivNMNX9_Sl-wrBONFbvE_Q_linepRyq";
  const APP_URL = new URL("index.html", location.href).href;
  const $ = id => document.getElementById(id);
  const status = $("authMessage");
  const loginForm = $("loginForm");
  const loginButton = $("loginButton");
  const registerButton = $("registerButton");
  const dialog = $("registerDialog");
  const registerForm = $("registerForm");
  const params = new URLSearchParams(location.search);
  const hashParams = new URLSearchParams(location.hash.replace(/^#/, ""));
  let redirecting = false;
  let registrationInFlight = false;
  let recoveryMode =
    params.get("flow") === "recovery" ||
    params.get("type") === "recovery" ||
    hashParams.get("type") === "recovery";
  // Once the password is updated, this page must not re-enter recovery mode
  // when the user signs in from the same URL.
  let recoveryCompleted = false;
  let challengeFactorId = null;
  let authCheck = null;
  if (!window.supabase?.createClient) {
    if (status) { status.textContent = "โหลดระบบยืนยันตัวตนไม่สำเร็จ กรุณารีเฟรชหน้าเว็บหรือลองใหม่ภายหลัง"; status.dataset.kind = "error"; }
    [loginButton, registerButton].filter(Boolean).forEach(button => { button.disabled = true; });
    return;
  }
  const supabase = window.supabase.createClient(URL_BASE, PUBLIC_KEY, {
    auth: {
      autoRefreshToken:true,
      persistSession:true,
      detectSessionInUrl:true,
      experimental:{recoveryCodes:true}
    }
  });

  function showMessage(text,kind="info") {
    status.textContent=text||"";
    status.dataset.kind=kind;
  }
  function makePanel(id,className,title) {
    const panel=document.createElement("section");
    panel.id=id; panel.className=className; panel.hidden=true;
    if(title) panel.append(Object.assign(document.createElement("h2"),{textContent:title}));
    return panel;
  }
  const mfaPanel=makePanel("loginMfaPanel","auth-extra-panel","ยืนยันตัวตน 2 ชั้น");
  mfaPanel.innerHTML += '<p class="auth-extra-note">กรอกรหัส 6 หลักจากแอป Authenticator หรือใช้รหัสสำรองหนึ่งครั้ง</p><form id="mfaTotpForm" class="auth-extra-form"><label>เลือกอุปกรณ์ Authenticator<select name="factorId" id="mfaFactorSelect" required></select></label><label>รหัสยืนยัน 6 หลัก<input name="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" required></label><button class="btn btn-login" type="submit">ยืนยันรหัส</button></form><form id="mfaRecoveryForm" class="auth-extra-form"><label>รหัสสำรอง<input name="code" autocomplete="one-time-code" required placeholder="กรอกรหัสสำรอง"></label><button class="btn btn-register" type="submit">ใช้รหัสสำรอง</button></form><button id="mfaBackButton" class="auth-text-button" type="button">กลับหน้าเข้าสู่ระบบ</button>';
  const forgotPanel=makePanel("forgotPasswordPanel","auth-extra-panel","กู้คืนรหัสผ่าน");
  forgotPanel.innerHTML += '<p class="auth-extra-note">เราจะส่งลิงก์กู้คืนไปยังอีเมลที่ผูกกับบัญชี APES</p><form id="forgotPasswordForm" class="auth-extra-form"><label>อีเมล<input name="email" type="email" autocomplete="email" required placeholder="อีเมลที่สมัครสมาชิก"></label><button class="btn btn-login" type="submit">ส่งลิงก์กู้คืน</button></form><button id="forgotBackButton" class="auth-text-button" type="button">กลับหน้าเข้าสู่ระบบ</button>';
  const resetPanel=makePanel("passwordRecoveryPanel","auth-extra-panel","ตั้งรหัสผ่านใหม่");
  resetPanel.innerHTML += '<p class="auth-extra-note">ตั้งรหัสผ่านใหม่หลังยืนยันลิงก์ในอีเมลและผ่าน MFA (ถ้าเปิดใช้งาน)</p><form id="passwordRecoveryForm" class="auth-extra-form"><label>รหัสผ่านใหม่<input name="password" type="password" minlength="8" autocomplete="new-password" required></label><label>ยืนยันรหัสผ่าน<input name="confirm" type="password" minlength="8" autocomplete="new-password" required></label><button class="btn btn-login" type="submit">บันทึกรหัสผ่านใหม่</button></form>';
  loginForm.insertAdjacentElement("afterend",mfaPanel);
  mfaPanel.insertAdjacentElement("afterend",forgotPanel);
  forgotPanel.insertAdjacentElement("afterend",resetPanel);
  const forgotButton=document.createElement("button");
  forgotButton.type="button"; forgotButton.className="auth-text-button";
  forgotButton.textContent="ลืมรหัสผ่าน?";
  loginForm.append(forgotButton);

  function panels(which) {
    loginForm.hidden=which!=="login";
    mfaPanel.hidden=which!=="mfa";
    forgotPanel.hidden=which!=="forgot";
    resetPanel.hidden=which!=="reset";
    if(which!=="login") showMessage("");
  }
  function safeNextUrl() {
    const next=params.get("next");
    if(!next) return APP_URL;
    try {
      const target=new URL(next,location.href);
      const base=new URL(".",location.href).pathname;
      if(target.origin===location.origin && target.pathname.startsWith(base)) return target.href;
    } catch(_) {}
    return APP_URL;
  }
  function enterApp(isNewSignup = false) {
    if(redirecting || recoveryMode) return;
    redirecting=true;
    showMessage("เข้าสู่ระบบสำเร็จ กำลังเข้าสู่ APES…","success");
    const destination = isNewSignup
      ? new URL("index.html?welcome=signup", location.href).href
      : safeNextUrl();
    location.replace(destination);
  }
  function errorText(error) {
    const value=String(error?.message||"").toLowerCase();
    if(value.includes("weak_password")||value.includes("weak password")) return "รหัสผ่านไม่ผ่านเงื่อนไขของ Supabase Auth ฝั่งเซิร์ฟเวอร์ กรุณาตรวจสอบการตั้งค่า Password Strength ให้กำหนดขั้นต่ำ 8 ตัวอักษรและไม่บังคับชนิดอักขระ";
    if(value.includes("same_password")||value.includes("new password should be different from the old password")) return "รหัสผ่านนี้ตรงกับรหัสผ่านปัจจุบันแล้วครับ หากจำรหัสผ่านนี้ได้ ให้กลับไปเข้าสู่ระบบด้วยรหัสนี้ได้เลย";
    if(value.includes("invalid login credentials")) return "อีเมลหรือรหัสผ่านไม่ถูกต้อง";
    if(value.includes("email not confirmed")) return "กรุณายืนยันอีเมลก่อนเข้าสู่ระบบ";
    if(value.includes("already registered")) return "อีเมลนี้สมัครสมาชิกไว้แล้ว กรุณาเข้าสู่ระบบ";
    if(value.includes("over_email_send_rate_limit")||value.includes("email rate limit exceeded")) return "ระบบอีเมลของ APES ใช้โควต้าส่งเมลชั่วคราวเต็ม จึงส่งอีเมลยืนยันสมัครสมาชิก/กู้คืนรหัสผ่านไม่ได้ในขณะนี้ (Supabase 429) รายการนี้ยังไม่สำเร็จ กรุณาอย่ากดซ้ำจนกว่าจะตั้งค่าระบบอีเมลของ APES";
    if(value.includes("rate limit")||value.includes("too many")) return "ระบบจำกัดจำนวนคำขอชั่วคราว กรุณารอสักครู่ก่อนลองใหม่";
    if(value.includes("fetch")||value.includes("network")) return "เชื่อมต่อระบบไม่ได้ กรุณาตรวจสอบอินเทอร์เน็ต";
    return error?.message||"เกิดข้อผิดพลาด กรุณาลองใหม่";
  }
  async function processSession(session,event) {
    if(!session||redirecting) return;
    if(authCheck) return authCheck;
    authCheck=(async()=>{
      if(!recoveryCompleted && (
        event==="PASSWORD_RECOVERY" ||
        params.get("flow")==="recovery" ||
        params.get("type")==="recovery" ||
        hashParams.get("type")==="recovery"
      )) recoveryMode=true;
      const {data,error}=await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if(error) throw error;
      const needsMfa=data.nextLevel==="aal2"&&data.currentLevel!=="aal2";
      if(needsMfa) {
        await showMfaChallenge();
      } else if(recoveryMode) {
        panels("reset");
        showMessage("ยืนยันตัวตนแล้ว กรุณาตั้งรหัสผ่านใหม่","success");
      } else {
        enterApp(event === "SIGNED_IN" && registrationInFlight);
      }
    })().catch(error=>{
      panels("login");
      showMessage("ตรวจสอบความปลอดภัยไม่สำเร็จ: "+errorText(error),"error");
    }).finally(()=>{authCheck=null;});
    return authCheck;
  }
  async function showMfaChallenge() {
    const {data,error}=await supabase.auth.mfa.listFactors();
    if(error) throw error;
    const factors=(data?.totp||[]).filter(f=>f.status==="verified");
    const factorSelect=$("mfaFactorSelect");
    factorSelect.replaceChildren();
    factors.forEach((factor,index)=>{
      const option=document.createElement("option");
      option.value=factor.id;
      option.textContent=factor.friendly_name||("Authenticator "+(index+1));
      factorSelect.append(option);
    });
    challengeFactorId=factors[0]?.id||null;
    factorSelect.addEventListener("change",()=>{challengeFactorId=factorSelect.value;});
    panels("mfa");
    if(!challengeFactorId) {
      $("mfaTotpForm").hidden=true;
      showMessage("บัญชีนี้ต้องยืนยัน MFA แต่ไม่พบ Authenticator ที่พร้อมใช้งาน ให้ใช้รหัสสำรองหรือขอความช่วยเหลือในการกู้คืนบัญชี","error");
    } else {
      $("mfaTotpForm").hidden=false;
      $("mfaTotpForm").elements.code.focus();
      showMessage("บัญชีนี้เปิดการยืนยัน 2 ชั้นไว้แล้ว กรุณายืนยันก่อนเข้าใช้งาน","info");
    }
  }
  async function verifyTotp(event) {
    event.preventDefault();
    const form=event.currentTarget;
    const code=form.elements.code.value.trim();
    if(!/^\d{6}$/.test(code)){showMessage("กรุณากรอกรหัส 6 หลัก","error");return;}
    const submit=form.querySelector("button[type=submit]");
    submit.disabled=true;
    try {
      challengeFactorId=form.elements.factorId.value||challengeFactorId;
      if(!challengeFactorId) throw new Error("ไม่พบ Authenticator ที่ยืนยันแล้ว");
      const challenge=await supabase.auth.mfa.challenge({factorId:challengeFactorId});
      if(challenge.error) throw challenge.error;
      const verify=await supabase.auth.mfa.verify({factorId:challengeFactorId,challengeId:challenge.data.id,code});
      if(verify.error) throw verify.error;
      const {data,error}=await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if(error) throw error;
      if(data.currentLevel!=="aal2") throw new Error("การยืนยันยังไม่ถึงระดับความปลอดภัย 2");
      if(recoveryMode) { panels("reset"); showMessage("ยืนยันตัวตนแล้ว กรุณาตั้งรหัสผ่านใหม่","success"); }
      else enterApp();
    } catch(error) { showMessage("รหัสยืนยันไม่ถูกต้องหรือหมดอายุ: "+errorText(error),"error"); }
    finally { submit.disabled=false; form.elements.code.value=""; }
  }
  async function verifyRecoveryCode(event) {
    event.preventDefault();
    const form=event.currentTarget;
    const code=form.elements.code.value.trim();
    const submit=form.querySelector("button[type=submit]");
    submit.disabled=true;
    try {
      const {error}=await supabase.auth.mfa.recoveryCodes.verify({code});
      if(error) throw error;
      const {data, error:aalError}=await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if(aalError) throw aalError;
      if(data.currentLevel!=="aal2") throw new Error("การยืนยันยังไม่ถึงระดับความปลอดภัย 2");
      if(recoveryMode) { panels("reset"); showMessage("ยืนยันตัวตนแล้ว กรุณาตั้งรหัสผ่านใหม่","success"); }
      else enterApp();
    } catch(error) { showMessage("ใช้รหัสสำรองไม่สำเร็จ: "+errorText(error),"error"); }
    finally { submit.disabled=false; form.elements.code.value=""; }
  }

  supabase.auth.onAuthStateChange((event,session)=>{
    if(event==="PASSWORD_RECOVERY") recoveryMode=true;
    if(event==="PASSWORD_RECOVERY"||event==="SIGNED_IN"||event==="INITIAL_SESSION") {
      setTimeout(()=>processSession(session,event),0);
    }
  });
  supabase.auth.getSession().then(({data,error})=>{
    if(error) showMessage(errorText(error),"error");
    else if(data.session) processSession(data.session,"INITIAL_SESSION");
    else if(params.get("password")==="changed") showMessage("รหัสผ่านถูกเปลี่ยนแล้ว กรุณาเข้าสู่ระบบใหม่","success");
  });

  loginForm.addEventListener("submit",async event=>{
    event.preventDefault();
    loginButton.disabled=true; loginButton.textContent="กำลังเข้าสู่ระบบ…"; showMessage("");
    try {
      const {error}=await supabase.auth.signInWithPassword({
        email:$("loginEmail").value.trim().toLowerCase(),
        password:$("loginPassword").value
      });
      if(error) throw error;
    } catch(error) { showMessage(errorText(error),"error"); }
    finally { loginButton.disabled=false; loginButton.textContent="LOGIN • เข้าสู่ระบบ"; }
  });
  $("mfaTotpForm").addEventListener("submit",verifyTotp);
  $("mfaRecoveryForm").addEventListener("submit",verifyRecoveryCode);
  $("mfaBackButton").addEventListener("click",async()=>{
    await supabase.auth.signOut({scope:"local"});
    panels("login"); showMessage("ออกจากขั้นตอนยืนยัน 2 ชั้นแล้ว","info");
  });
  forgotButton.addEventListener("click",()=>{panels("forgot");$("forgotPasswordForm").elements.email.value=$("loginEmail").value.trim();});
  $("forgotBackButton").addEventListener("click",()=>panels("login"));
  $("forgotPasswordForm").addEventListener("submit",async event=>{
    event.preventDefault();
    const form=event.currentTarget;
    const submit=form.querySelector("button[type=submit]");
    submit.disabled=true;
    try {
      const email=form.elements.email.value.trim();
      const recoveryRedirect = new URL("login.html", location.href);
      recoveryRedirect.searchParams.set("flow", "recovery");
      const {error}=await supabase.auth.resetPasswordForEmail(email,{redirectTo:recoveryRedirect.href});
      if(error) throw error;
      panels("login");
      showMessage("หากอีเมลนี้ลงทะเบียนไว้ ระบบจะส่งลิงก์กู้คืนให้ กรุณาตรวจสอบกล่องจดหมายและ Spam","success");
    } catch(error) { showMessage(errorText(error),"error"); }
    finally { submit.disabled=false; }
  });
  $("passwordRecoveryForm").addEventListener("submit",async event=>{
    event.preventDefault();
    const form=event.currentTarget;
    const password=form.elements.password.value;
    const confirm=form.elements.confirm.value;
    if(password.length<8){showMessage("รหัสผ่านใหม่ต้องมีอย่างน้อย 8 ตัวอักษร","error");return;}
    if(!/[a-z]/.test(password)||!/[A-Z]/.test(password)||!/[0-9]/.test(password)){
      showMessage("รหัสผ่านต้องมีตัวพิมพ์เล็ก ตัวพิมพ์ใหญ่ และตัวเลข","error");return;
    }
    if(password!==confirm){showMessage("รหัสผ่านใหม่ไม่ตรงกัน","error");return;}
    const submit=form.querySelector("button[type=submit]");
    submit.disabled=true;
    try {
      const {error}=await supabase.auth.updateUser({password});
      if(error) throw error;
      // Clear the recovery marker after the password is saved. Otherwise, a
      // later SIGNED_IN event on this page would incorrectly show the reset form again.
      recoveryCompleted=true;
      recoveryMode=false;
      params.delete("flow");
      if(params.get("type")==="recovery") params.delete("type");
      hashParams.delete("type");
      const cleanUrl=new URL(location.href);
      cleanUrl.searchParams.delete("flow");
      if(cleanUrl.searchParams.get("type")==="recovery") cleanUrl.searchParams.delete("type");
      cleanUrl.hash="";
      history.replaceState(history.state,"",cleanUrl.href);
      await supabase.auth.signOut({scope:"global"});
      panels("login");
      showMessage("เปลี่ยนรหัสผ่านเรียบร้อยแล้ว กรุณาเข้าสู่ระบบใหม่","success");
    } catch(error) { showMessage("เปลี่ยนรหัสผ่านไม่สำเร็จ: "+errorText(error),"error"); }
    finally { submit.disabled=false; }
  });

  function updateRegisterRoute(open) {
    const url=new URL(location.href);
    if(open) url.searchParams.set("view","register");
    else url.searchParams.delete("view");
    history.replaceState(history.state, "", url);
  }
  registerButton.addEventListener("click",()=>{
    showMessage("");
    updateRegisterRoute(true);
    if(!dialog.open) dialog.showModal();
  });
  $("closeRegister").addEventListener("click",()=>dialog.close());
  dialog.addEventListener("click",event=>{if(event.target===dialog)dialog.close();});
  dialog.addEventListener("close",()=>{
    if(new URLSearchParams(location.search).get("view")==="register") updateRegisterRoute(false);
  });
  // Keep the registration form open after a refresh or when its URL is shared.
  if(params.get("view")==="register" && !dialog.open) dialog.showModal();
  const occupationSelect=$("occupationKey");
  const otherOccupationField=$("otherOccupationField");
  const otherOccupationInput=$("occupationOther");
  const syncOtherOccupationField=()=>{
    const show=occupationSelect?.value==="other";
    if(otherOccupationField) otherOccupationField.hidden=!show;
    if(otherOccupationInput) otherOccupationInput.required=show;
    if(!show && otherOccupationInput) otherOccupationInput.value="";
  };
  occupationSelect?.addEventListener("change",syncOtherOccupationField);
  syncOtherOccupationField();

  const birth=$("birthDate");
  // Match the UTC calendar date used by the database trigger's current_date.
  const databaseTodayUtc=new Date().toISOString().slice(0,10);
  birth.max=databaseTodayUtc;
  registerForm.addEventListener("submit",async event=>{
    event.preventDefault();
    if (registrationInFlight) return;

    const fullName=$("fullName").value.replace(/[\u0000-\u001f\u007f]/g,"").trim().replace(/\s+/g," ");
    const email=$("registerEmail").value.trim().toLowerCase();
    const phone=$("phone").value.trim().replace(/[\s()-]/g,"");
    const birthDate=birth.value;
    const address=$("address").value.trim();
    const occupationKey=occupationSelect?.value||"";
    const occupationOther=otherOccupationInput?.value.replace(/[\u0000-\u001f\u007f]/g,"").trim().replace(/\s+/g," ")||"";
    const password=$("registerPassword").value;
    const confirmation=$("confirmPassword").value;
    const formMessage=$("registerMessage");
    const submit=$("createAccountButton");

    if(!fullName||fullName.length>100||!email||email.length>254||!birthDate){
      formMessage.textContent="กรุณากรอกชื่อ–นามสกุล อีเมล และวันเกิดให้ครบถ้วน";return;
    }
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){
      formMessage.textContent="กรุณาตรวจสอบรูปแบบอีเมล";return;
    }
    if(address.length>500){
      formMessage.textContent="ที่อยู่ต้องมีความยาวไม่เกิน 500 ตัวอักษร";return;
    }
    if(occupationKey==="other"&&(!occupationOther||occupationOther.length>60)){
      formMessage.textContent="กรุณาระบุอาชีพไม่เกิน 60 ตัวอักษร หรือเลือกข้ามไปก่อน";return;
    }
    if(phone && !/^\+?\d{8,15}$/.test(phone)){
      formMessage.textContent="กรุณาตรวจสอบรูปแบบเบอร์โทรศัพท์ หรือเว้นว่างเพื่อเพิ่มภายหลัง";return;
    }

    const birthParts=birthDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    const birthValue=birthParts ? new Date(Date.UTC(Number(birthParts[1]),Number(birthParts[2])-1,Number(birthParts[3]))) : null;
    const todayUtc=Date.parse(databaseTodayUtc+"T00:00:00Z");
    if(!birthValue ||
       birthValue.getUTCFullYear()!==Number(birthParts[1]) ||
       birthValue.getUTCMonth()!==Number(birthParts[2])-1 ||
       birthValue.getUTCDate()!==Number(birthParts[3]) ||
       birthValue.getTime()<Date.UTC(1900,0,1) ||
       birthValue.getTime()>todayUtc){
      formMessage.textContent="กรุณาระบุวันเกิดที่ถูกต้อง ตั้งแต่ปี 1900 และต้องไม่เป็นวันที่ในอนาคต";return;
    }
    if(password.length<8){
      formMessage.textContent="รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร";return;
    }
    if(!/[a-z]/.test(password)||!/[A-Z]/.test(password)||!/[0-9]/.test(password)){
      formMessage.textContent="รหัสผ่านต้องมีตัวพิมพ์เล็ก ตัวพิมพ์ใหญ่ และตัวเลข";return;
    }
    if(password!==confirmation){
      formMessage.textContent="รหัสผ่านและการยืนยันรหัสผ่านไม่ตรงกัน";return;
    }

    registrationInFlight=true;
    submit.disabled=true;
    submit.textContent="กำลังสมัครสมาชิก…";
    formMessage.textContent="";
    try {
      const {data,error}=await supabase.auth.signUp({
        email,password,
        options:{
          data:{
            display_name:fullName,
            full_name:fullName,
            phone:phone||null,
            birth_date:birthDate,
            address:address||null,
            occupation_key:occupationKey||null,
            occupation_label:occupationKey==="other"?occupationOther:null
          },
          emailRedirectTo:new URL("index.html?welcome=signup",location.href).href
        }
      });
      if(error) throw error;
      if(!data?.user?.id) throw new Error("ระบบไม่ได้ยืนยันการสร้างบัญชี กรุณาลองใหม่");

      // Supabase returns an obfuscated user with no identities for an existing email.
      // Keep the form open and avoid falsely telling the person that signup succeeded.
      if(Array.isArray(data.user.identities) && data.user.identities.length===0){
        if(data.session) await supabase.auth.signOut({scope:"local"});
        formMessage.textContent="ไม่สามารถยืนยันการสมัครด้วยอีเมลนี้ได้ หากเคยสมัครแล้ว กรุณาเข้าสู่ระบบหรือใช้เมนูลืมรหัสผ่าน";
        return;
      }

      registerForm.reset();
      syncOtherOccupationField();
      dialog.close();
      if(data.session) enterApp(true);
      else showMessage("สมัครสมาชิกสำเร็จแล้ว กรุณาเปิดอีเมลเพื่อยืนยันบัญชี เมื่อยืนยันเรียบร้อยจะพบข้อความต้อนรับจาก APES","success");
    } catch(error) {
      formMessage.textContent=errorText(error);
    } finally {
      registrationInFlight=false;
      submit.disabled=false;
      submit.textContent="สร้างบัญชี APES";
    }
  });
})();