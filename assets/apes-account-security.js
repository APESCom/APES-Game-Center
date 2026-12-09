(() => {
  "use strict";
  const client = window.apesSupabaseClient;
  if (!client) { console.error("APES security: Supabase client is unavailable."); return; }
  const $ = id => document.getElementById(id);
  let layer = null;
  let enrollment = null;
  let activeFactor = null;
  const el = (tag, cls, value) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (value !== undefined) node.textContent = String(value);
    return node;
  };
  const button = (label, cls, action) => {
    const node = el("button", cls, label);
    node.type = "button";
    node.addEventListener("click", action);
    return node;
  };
  const notify = message => {
    const node = $("toast");
    if (!node) { window.alert(message); return; }
    node.textContent = message;
    node.classList.add("show");
    clearTimeout(notify.timer);
    notify.timer = setTimeout(() => node.classList.remove("show"), 3500);
  };
  function ensureLayer() {
    if (layer) return;
    layer = el("div","apes-security-layer");
    layer.hidden = true;
    layer.innerHTML = '<section class="apes-security-dialog" role="dialog" aria-modal="true" aria-labelledby="apesSecurityTitle"><header><div><small>APES ACCOUNT</small><h2 id="apesSecurityTitle">ความปลอดภัยบัญชี</h2></div><button type="button" class="apes-security-close" aria-label="ปิด">×</button></header><div id="apesSecurityBody"></div></section>';
    document.body.append(layer);
    layer.querySelector(".apes-security-close").addEventListener("click",close);
    layer.addEventListener("click",event=>{if(event.target===layer)close();});
  }
  function close() {
    if (layer) layer.hidden = true;
    enrollment = null;
  }
  function status(text,kind="info") {
    const box = $("apesSecurityMessage");
    if (!box) return;
    box.textContent = text;
    box.dataset.kind = kind;
  }
  async function loadSecurity() {
    const body = $("apesSecurityBody");
    body.replaceChildren(el("p","apes-security-loading","กำลังตรวจสอบความปลอดภัย..."));
    try {
      const [factorsResult,aalResult] = await Promise.all([
        client.auth.mfa.listFactors(),
        client.auth.mfa.getAuthenticatorAssuranceLevel()
      ]);
      if (factorsResult.error) throw factorsResult.error;
      if (aalResult.error) throw aalResult.error;
      const factors = (factorsResult.data?.totp || []).filter(f=>f.status==="verified");
      activeFactor = factors[0] || null;
      const section = el("section","apes-security-block");
      section.append(el("h3","","การยืนยันตัวตน 2 ชั้น (Authenticator)"));
      const on = factors.length > 0;
      const state = el("p",on?"apes-security-state is-on":"apes-security-state",on
        ? "เปิดใช้งานแล้ว · ต้องกรอกรหัสจากแอป Authenticator ก่อนเข้าใช้งาน"
        : "ยังไม่ได้เปิดใช้งาน · แนะนำให้เปิดเพื่อป้องกันการยึดบัญชี");
      section.append(state);
      if (!on) {
        section.append(button("เปิดใช้ Authenticator","apes-security-primary",()=>startEnrollment("APES Authenticator")));
      } else {
        section.append(el("p","apes-security-note","ใช้ Google Authenticator, Microsoft Authenticator, 1Password หรือแอปที่รองรับ TOTP"));
        section.append(el("p","apes-security-note",factors.length+" อุปกรณ์/แอปยืนยันตัวตนที่ลงทะเบียนไว้"));
        section.append(button("＋ เพิ่มแอป Authenticator สำรอง","apes-security-secondary",()=>startEnrollment("APES Backup Authenticator")));
        const codeStatus = await client.auth.mfa.recoveryCodes.getStatus().catch(()=>({data:null,error:{}}));
        const remainingCodes = Number(codeStatus?.data?.remaining ?? 0);
        const hasUnusedBackupCodes = Number.isFinite(remainingCodes) && remainingCodes > 0;
        const backupMessage = hasUnusedBackupCodes
          ? "มีรหัสสำรองที่ยังไม่ใช้เหลือ " + remainingCodes + " รหัส"
          : codeStatus?.data
            ? "รหัสสำรองถูกใช้หมดแล้ว กรุณาสร้างชุดใหม่"
            : "ยังไม่มีรหัสสำรอง หรือระบบรหัสสำรองยังไม่เปิดในโครงการนี้";
        section.append(el("p","apes-security-note",backupMessage));
        section.append(button("สร้าง / เปลี่ยนรหัสสำรอง","apes-security-secondary",generateRecoveryCodes));
        section.append(button("ปิด Authenticator","apes-security-danger",disableMfa));
      }
      const password = el("section","apes-security-block");
      password.append(el("h3","","รหัสผ่าน"));
      password.append(el("p","apes-security-note","ใช้รหัสผ่านที่ไม่ซ้ำกับเว็บไซต์อื่น แนะนำอย่างน้อย 12 ตัวอักษร"));
      const form = el("form","apes-security-password-form");
      form.innerHTML = '<label>รหัสผ่านปัจจุบัน<input name="current" type="password" autocomplete="current-password" required></label><label>รหัสผ่านใหม่<input name="next" type="password" minlength="12" autocomplete="new-password" required></label><label>ยืนยันรหัสผ่านใหม่<input name="confirm" type="password" minlength="12" autocomplete="new-password" required></label><button class="apes-security-primary" type="submit">เปลี่ยนรหัสผ่าน</button>';
      form.addEventListener("submit",changePassword);
      password.append(form);
      const info = el("section","apes-security-block");
      info.append(el("h3","","การกู้คืนบัญชี"));
      info.append(el("p","apes-security-note","กู้คืนเบื้องต้นผ่านลิงก์ยืนยันที่ส่งไปยังอีเมลที่ผูกกับบัญชี และใช้รหัสสำรองแทน Authenticator ได้เมื่อจำเป็น"));
      info.append(el("p","apes-security-warning","การกู้คืนด้วยการพิสูจน์ตัวตนจริงผ่าน NDID/eKYC ยังไม่เปิดใช้งาน เพราะ APES ยังไม่ได้เชื่อมต่อผู้ให้บริการที่ได้รับอนุญาต")); 
      info.append(el("p","apes-security-note","ขณะนี้กู้คืนได้ด้วยลิงก์ยืนยันที่ส่งไปยังอีเมลที่ลงทะเบียนไว้ และรหัสสำรองหรือ Authenticator หากสูญเสียอีเมลและทุกวิธียืนยันพร้อมกัน จะยังไม่สามารถกู้คืนอัตโนมัติได้ ห้ามส่งรหัสผ่าน รหัส OTP หรือรหัสสำรองให้ผู้ใด"));
      body.replaceChildren(section,password,info,el("p","apes-security-note","ระดับการยืนยันของเซสชันปัจจุบัน: "+(aalResult.data?.currentLevel||"ไม่ทราบ")));
    } catch(error) {
      body.replaceChildren(el("p","apes-security-error","ตรวจสอบความปลอดภัยไม่สำเร็จ: "+(error.message||"เกิดข้อผิดพลาด")));
    }
  }
  async function startEnrollment(friendlyName="APES Authenticator") {
    const body = $("apesSecurityBody");
    body.replaceChildren(el("p","apes-security-loading","กำลังสร้าง QR Code..."));
    try {
      const {data,error} = await client.auth.mfa.enroll({factorType:"totp",friendlyName});
      if (error) throw error;
      enrollment = {id:data.id,secret:data.totp.secret};
      const box = el("section","apes-security-block");
      box.append(el("h3","","สแกน QR Code"));
      const img = document.createElement("img");
      img.className = "apes-security-qr";
      img.alt = "QR Code สำหรับเชื่อมแอป Authenticator";
      img.src = data.totp.qr_code;
      box.append(img);
      box.append(el("p","apes-security-note","เปิดแอป Authenticator แล้วสแกน QR Code นี้ ห้ามส่งภาพหรือรหัสลับให้ผู้อื่น"));
      const secret = el("code","apes-security-secret",data.totp.secret);
      box.append(el("label","apes-security-secret-label","หรือป้อนรหัสลับนี้ด้วยตนเอง"),secret);
      const form = el("form","apes-security-password-form");
      form.innerHTML = '<label>รหัส 6 หลักจากแอป<input name="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" required></label><button class="apes-security-primary" type="submit">ยืนยันและเปิดใช้ 2 ชั้น</button>';
      form.addEventListener("submit",verifyEnrollment);
      box.append(form,button("ยกเลิก","apes-security-secondary",async()=>{
        if(enrollment?.id) await client.auth.mfa.unenroll({factorId:enrollment.id});
        enrollment=null; await loadSecurity();
      }));
      body.replaceChildren(box);
    } catch(error) {
      body.replaceChildren(el("p","apes-security-error","เริ่มเปิดใช้ไม่ได้: "+(error.message||"เกิดข้อผิดพลาด")));
    }
  }
  async function verifyEnrollment(event) {
    event.preventDefault();
    const code = new FormData(event.currentTarget).get("code").trim();
    if (!enrollment?.id || !/^\d{6}$/.test(code)) { notify("กรุณากรอกรหัส 6 หลัก"); return; }
    const submit=event.currentTarget.querySelector("button[type=submit]");
    submit.disabled=true;
    try {
      const challenge=await client.auth.mfa.challenge({factorId:enrollment.id});
      if(challenge.error) throw challenge.error;
      const verify=await client.auth.mfa.verify({factorId:enrollment.id,challengeId:challenge.data.id,code});
      if(verify.error) throw verify.error;
      enrollment=null;
      await generateRecoveryCodes();
    } catch(error) {
      notify("ยืนยันรหัสไม่สำเร็จ: "+(error.message||"ลองใหม่"));
      submit.disabled=false;
    }
  }
  async function generateRecoveryCodes() {
    const body=$("apesSecurityBody");
    body.replaceChildren(el("p","apes-security-loading","กำลังสร้างรหัสสำรอง..."));
    try {
      const statusResult=await client.auth.mfa.recoveryCodes.getStatus();
      const noExistingSet = statusResult.error?.code === "mfa_factor_not_found";
      if(statusResult.error && !noExistingSet) throw statusResult.error;
      let result;
      if(!noExistingSet) {
        const remaining = Number(statusResult.data?.remaining);
        if(!Number.isFinite(remaining)) throw new Error("ไม่สามารถตรวจสอบสถานะรหัสสำรองได้");
        if(!window.confirm("การสร้างชุดใหม่จะทำให้รหัสสำรองชุดเก่าที่เหลือใช้ไม่ได้ ต้องการสร้างชุดใหม่หรือไม่?")) {
          await loadSecurity(); return;
        }
        result=await client.auth.mfa.recoveryCodes.regenerate();
      } else {
        result=await client.auth.mfa.recoveryCodes.generate({friendlyName:"APES Backup Codes"});
      }
      if(result.error) throw result.error;
      showRecoveryCodes(result.data?.codes||[]);
    } catch(error) {
      body.replaceChildren(el("p","apes-security-error","สร้างรหัสสำรองไม่สำเร็จ: "+(error.message||"เกิดข้อผิดพลาด")));
      body.append(button("กลับไปหน้าความปลอดภัย","apes-security-secondary",loadSecurity));
    }
  }
  function showRecoveryCodes(codes) {
    const body=$("apesSecurityBody");
    const box=el("section","apes-security-block");
    box.append(el("h3","","รหัสสำรองสำหรับกู้คืน"));
    box.append(el("p","apes-security-warning","รหัสเหล่านี้แสดงเพียงครั้งเดียว แต่ละรหัสใช้ได้ครั้งเดียว คัดลอกหรือพิมพ์เก็บไว้ในที่ปลอดภัย ห้ามบันทึกภาพไว้ในเครื่องที่คนอื่นใช้ร่วมกัน"));
    const pre=el("pre","apes-recovery-code-list",codes.join("\n"));
    box.append(pre);
    box.append(button("คัดลอกรหัสทั้งหมด","apes-security-primary",async()=>{
      try { await navigator.clipboard.writeText(codes.join("\n")); notify("คัดลอกรหัสสำรองแล้ว"); }
      catch(_) { notify("คัดลอกไม่ได้ กรุณาเลือกคัดลอกข้อความด้วยตนเอง"); }
    }));
    box.append(button("ฉันเก็บรหัสไว้แล้ว","apes-security-secondary",loadSecurity));
    body.replaceChildren(box);
  }
  async function disableMfa() {
    if(!activeFactor) return;
    const code=window.prompt("กรอกรหัส 6 หลักจาก Authenticator เพื่อยืนยันการปิดระบบ 2 ชั้น");
    if(!code) return;
    try {
      const challenge=await client.auth.mfa.challenge({factorId:activeFactor.id});
      if(challenge.error) throw challenge.error;
      const verified=await client.auth.mfa.verify({factorId:activeFactor.id,challengeId:challenge.data.id,code:code.trim()});
      if(verified.error) throw verified.error;
      const removed=await client.auth.mfa.unenroll({factorId:activeFactor.id});
      if(removed.error) throw removed.error;
      notify("ปิด Authenticator แล้ว บัญชีจะมีการป้องกันลดลง");
      await loadSecurity();
    } catch(error) { notify("ปิด Authenticator ไม่สำเร็จ: "+(error.message||"รหัสไม่ถูกต้อง")); }
  }
  async function changePassword(event) {
    event.preventDefault();
    const form=event.currentTarget;
    const current=form.elements.current.value;
    const next=form.elements.next.value;
    const confirm=form.elements.confirm.value;
    if(next.length<12){notify("รหัสผ่านใหม่ต้องมีอย่างน้อย 12 ตัวอักษร");return;}
    if(!/[a-z]/.test(next)||!/[A-Z]/.test(next)||!/[0-9]/.test(next)||!/[^A-Za-z0-9]/.test(next)){
      notify("รหัสผ่านต้องมีตัวพิมพ์เล็ก ตัวพิมพ์ใหญ่ ตัวเลข และอักขระพิเศษ");return;
    }
    if(next!==confirm){notify("รหัสผ่านใหม่ไม่ตรงกัน");return;}
    if(next===current){notify("รหัสผ่านใหม่ต้องไม่ซ้ำรหัสผ่านเดิม");return;}
    const submit=form.querySelector("button[type=submit]");
    submit.disabled=true;
    try {
      const {error}=await client.auth.updateUser({password:next,current_password:current});
      if(error) throw error;
      await client.auth.signOut({scope:"global"});
      notify("เปลี่ยนรหัสผ่านแล้ว กรุณาเข้าสู่ระบบใหม่ทุกอุปกรณ์");
      location.replace("index.html?password=changed");
    } catch(error) {
      notify("เปลี่ยนรหัสผ่านไม่สำเร็จ: "+(error.message||"ตรวจสอบรหัสผ่านปัจจุบัน"));
      submit.disabled=false;
    }
  }
  async function open() {
    ensureLayer();
    layer.hidden=false;
    await loadSecurity();
  }
  document.addEventListener("click",event=>{
    const trigger=event.target.closest("#profileSecurityButton");
    if(trigger){event.preventDefault();open();}
  });
})();