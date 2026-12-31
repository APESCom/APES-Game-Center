(() => {
  "use strict";
  const SUPABASE_URL = "https://kjnhcsyknsmaxvhylzup.supabase.co";
  const SUPABASE_KEY = "sb_publishable_ivNMNX9_Sl-wrBONFbvE_Q_linepRyq";
  const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
  const $ = id => document.getElementById(id);
  const status = (message, kind="") => {
    $("realmAdminStatus").textContent = message;
    $("realmAdminStatus").className = "status" + (kind ? " " + kind : "");
  };
  const call = async (name,args={}) => {
    const {data,error}=await db.rpc(name,args);
    if(error) throw error;
    if(data?.ok===false) throw new Error(data.error||"operation_failed");
    return data;
  };
  const friendly = message => ({
    hidden_realm_admin_required:"บัญชีนี้ไม่มีสิทธิ์แอดมินแดนลับแล",
    hidden_realm_request_not_found:"ไม่พบคำขอนี้ อาจถูกจัดการไปแล้ว",
    hidden_realm_request_not_found_or_closed:"คำขอนี้ถูกปิดหรือจัดการไปแล้ว",
    hidden_realm_request_not_editable:"แก้ไขข้อมูลไม่ได้ เพราะคำขอเปลี่ยนสถานะแล้ว",
    invalid_hidden_realm_applicant_info:"กรุณากรอกชื่อ อายุอย่างน้อย 35 ปี และจุดประสงค์ให้ครบ",
    hidden_realm_applicant_info_incomplete:"ข้อมูลผู้ขอยังไม่ครบ กรุณาบันทึกชื่อ อายุ และจุดประสงค์ก่อนส่งกติกา",
    terms_acknowledgement_required:"ก่อนออกบัตร ต้องยืนยันว่าผู้ขออ่านและเข้าใจกติกาแล้ว",
    hidden_realm_history_check_required:"ต้องบันทึกผลตรวจประวัติว่า ผ่าน ก่อนตรวจทรัพย์สินและออกบัตร",
    hidden_realm_history_check_failed:"คำขอนี้ไม่ผ่านการตรวจประวัติ จึงยังออกบัตรไม่ได้",
    hidden_realm_request_not_ready_for_history_review:"คำขอยังไม่อยู่ในขั้นตอนตรวจประวัติ",
    hidden_realm_history_check_required:"ต้องบันทึกผลตรวจประวัติว่า 'ผ่าน' ก่อนตรวจทรัพย์สินและออกบัตร",
    hidden_realm_history_check_failed:"คำขอนี้ไม่ผ่านการตรวจประวัติ จึงยังออกบัตรไม่ได้",
    hidden_realm_request_not_ready_for_history_review:"คำขอยังไม่อยู่ในขั้นตอนตรวจประวัติ",
    insufficient_gold:"Gold ไม่ถึงเกณฑ์ ต้องมีอย่างน้อย 100 Gold",
    insufficient_silver:"Silver ไม่ถึงเกณฑ์ ต้องมีอย่างน้อย 1,000 Silver",
    minimum_age_35_required:"บัญชีนี้ไม่ผ่านเกณฑ์อายุ 35 ปี",
    wallet_not_found:"ไม่พบกระเป๋าเหรียญของผู้ขอ"
  })[message] || message || "เกิดข้อผิดพลาด";
  function button(label,cls,handler,disabled=false){
    const b=document.createElement("button");b.type="button";b.textContent=label;
    if(cls)b.className=cls;b.disabled=disabled;b.addEventListener("click",handler);return b;
  }
  function field(labelText,value,type="text"){
    const wrap=document.createElement("div"),label=document.createElement("label"),input=document.createElement(type==="textarea"?"textarea":"input");
    label.textContent=labelText;input.value=value??"";
    if(type!=="textarea")input.type=type;
    wrap.append(label,input);return {wrap,input};
  }
  function render(rows){
    const box=$("realmRequestList");box.replaceChildren();
    $("realmRequestCount").textContent=rows.length+" คำขอที่กำลังดำเนินการ";
    if(!rows.length){const empty=document.createElement("div");empty.className="empty";empty.textContent="ยังไม่มีคำขอบัตรผ่านที่รอดำเนินการ";box.append(empty);return;}
    for(const item of rows){
      const card=document.createElement("article");card.className="request-card";
      const head=document.createElement("div");head.className="request-head";
      const title=document.createElement("div"),name=document.createElement("strong"),meta=document.createElement("div"),badge=document.createElement("span");
      name.textContent=item.display_name||item.applicant_name||"สมาชิก APES";
      meta.className="request-meta";
      meta.textContent=(item.username?"@"+item.username+" • ":"")+"ส่งคำขอ "+new Date(item.created_at).toLocaleString("th-TH");
      badge.className="badge";badge.textContent=({requested:"รอสอบถามข้อมูล",info_collected:"ข้อมูลครบแล้ว",terms_sent:"ส่งกติกาแล้ว รอผู้ขอตอบกลับ"})[item.status]||item.status;
      title.append(name,meta);head.append(title,badge);card.append(head);

      const assets=document.createElement("div");
      assets.className="request-assets "+(item.asset_eligible?"eligible":"ineligible");
      const goldAmount=Number(item.gold_balance||0).toLocaleString("th-TH");
      const silverAmount=Number(item.silver_balance||0).toLocaleString("th-TH");
      assets.textContent="ตรวจทรัพย์สินครั้งแรก • Gold "+goldAmount+" / 100 ขั้นต่ำ • Silver "+silverAmount+" / 1,000 ขั้นต่ำ • "+(item.asset_eligible?"ผ่านเกณฑ์ทั้งสองสกุล":"ยังไม่ผ่านเกณฑ์");
      card.append(assets);
      if(item.status==="terms_sent"){
        const historyStatus=item.history_check_status||"pending";
        const history=document.createElement("div");
        history.className="request-assets "+(historyStatus==="passed"?"eligible":"ineligible");
        history.textContent="ผลตรวจประวัติ • "+(historyStatus==="passed"?"ผ่านแล้ว":historyStatus==="failed"?"ไม่ผ่าน":"รอแอดมินตรวจสอบ")+
          (item.history_checked_at?" • "+new Date(item.history_checked_at).toLocaleString("th-TH"):"")+
          (item.history_check_note?" • "+item.history_check_note:"");
        card.append(history);
      }

      const fields=document.createElement("div");fields.className="fields";
      const applicantName=field("ชื่อผู้ขอ",item.applicant_name||item.display_name||"");
      const applicantAge=field("อายุ",item.applicant_age??"","number");applicantAge.input.min="35";applicantAge.input.max="120";
      const purpose=field("จุดประสงค์ในการเข้าแดนลับแล",item.purpose||"","textarea");purpose.wrap.classList.add("wide");
      fields.append(applicantName.wrap,applicantAge.wrap,purpose.wrap);card.append(fields);

      const actions=document.createElement("div");actions.className="actions";
      actions.append(button("เปิดแชท / รับคำขอ","secondary",async()=>{
        try{await call("accept_hidden_realm_chat_request",{p_request_id:item.id});location.href="messenger.html?conversation="+encodeURIComponent(item.conversation_id);}
        catch(e){status(friendly(e.message),"bad");}
      }));
      actions.append(button("บันทึกข้อมูลผู้สมัคร","",async()=>{
        try{
          await call("update_hidden_realm_request_info",{
            p_request_id:item.id,p_applicant_name:applicantName.input.value.trim(),
            p_applicant_age:Number(applicantAge.input.value),p_purpose:purpose.input.value.trim()
          });
          status("บันทึกข้อมูลผู้สมัครแล้ว","good");await load();
        }catch(e){status(friendly(e.message),"bad");}
      },item.status==="terms_sent"));
      actions.append(button("ส่งกติกาในแชท","secondary",async()=>{
        try{await call("send_hidden_realm_terms",{p_request_id:item.id});status("ส่งข้อความชี้แจงในแชทแล้ว","good");await load();}
        catch(e){status(friendly(e.message),"bad");}
      },item.status!=="info_collected"));

      if(item.status==="terms_sent"){
        const historyPassed=item.history_check_status==="passed";
        if(!historyPassed){
          actions.append(button("บันทึกผลตรวจประวัติ • ผ่าน","",async()=>{
            if(!confirm("ยืนยันว่าตรวจสอบประวัติสมาชิกแล้วและผลผ่านใช่หรือไม่?"))return;
            try{
              await call("record_hidden_realm_history_review",{
                p_request_id:item.id,p_passed:true,p_note:"แอดมินตรวจประวัติแล้ว: ผ่าน"
              });
              status("บันทึกผลตรวจประวัติผ่านแล้ว • ขั้นต่อไปจึงตรวจทรัพย์สิน","good");
              await load();
            }catch(e){status(friendly(e.message),"bad");}
          }));
          actions.append(button("บันทึกผลตรวจประวัติ • ไม่ผ่าน","danger",async()=>{
            if(!confirm("ยืนยันว่าผลตรวจประวัติไม่ผ่านใช่หรือไม่? คำขอนี้จะยังออกบัตรผ่านไม่ได้"))return;
            try{
              await call("record_hidden_realm_history_review",{
                p_request_id:item.id,p_passed:false,p_note:"แอดมินตรวจประวัติแล้ว: ไม่ผ่าน"
              });
              status("บันทึกผลตรวจประวัติไม่ผ่านแล้ว • ยังไม่สามารถตรวจทรัพย์สินหรือออกบัตรได้","bad");
              await load();
            }catch(e){status(friendly(e.message),"bad");}
          }));
        }else{
          const confirmWrap=document.createElement("label");confirmWrap.className="confirm-row";
          const confirmRead=document.createElement("input");confirmRead.type="checkbox";
          const confirmText=document.createElement("span");confirmText.textContent="ยืนยันว่าผู้ขออ่านและตอบรับว่าเข้าใจวัตถุประสงค์และกติกาแดนลับแลแล้ว";
          confirmWrap.append(confirmRead,confirmText);card.append(confirmWrap);
          actions.append(button("ออกบัตรผ่าน • ตรวจทรัพย์สิน","",async()=>{
            if(!confirmRead.checked){status("กรุณายืนยันว่าผู้ขออ่านและเข้าใจกติกาแล้วก่อนออกบัตร","bad");return;}
            if(!confirm("ยืนยันตรวจทรัพย์สินครั้งแรกใช่หรือไม่? ต้องมี Gold อย่างน้อย 100 และ Silver อย่างน้อย 1,000 เหรียญ โดยระบบจะไม่หักเหรียญใด ๆ และบัตรที่ออกจะติดบัญชีตลอดชีพ"))return;
            try{
              const result=await call("issue_hidden_realm_pass",{p_request_id:item.id,p_confirmed_read:true});
              status(result.already_issued?"บัญชีนี้มีบัตรผ่านตลอดชีพอยู่แล้ว ไม่ตรวจซ้ำและไม่หักเหรียญ":
                "ออกบัตรผ่านตลอดชีพสำเร็จ • Gold "+Number(result.gold_balance||0).toLocaleString("th-TH")+" • Silver "+Number(result.silver_balance||0).toLocaleString("th-TH")+" • ไม่มีการหักเหรียญ","good");
              await load();
            }catch(e){status(friendly(e.message),"bad");}
          }));
        }
      }
      actions.append(button("ปฏิเสธคำขอ","danger",async()=>{
        if(!confirm("ยืนยันปฏิเสธคำขอบัตรผ่านนี้หรือไม่?"))return;
        try{await call("reject_hidden_realm_request",{p_request_id:item.id,p_admin_note:"ไม่อนุมัติคำขอ"});status("ปิดคำขอแล้ว","good");await load();}
        catch(e){status(friendly(e.message),"bad");}
      }));
      card.append(actions);box.append(card);
    }
  }
  async function load(){
    $("refreshRealmRequests").disabled=true;
    status("กำลังโหลดคำขอ...");
    try{
      const {data,error}=await db.rpc("owner_hidden_realm_requests");
      if(error)throw error;
      render(Array.isArray(data)?data:[]);
      status("โหลดรายการคำขอเรียบร้อย","good");
    }catch(e){
      $("realmRequestList").replaceChildren();
      $("realmRequestCount").textContent="—";
      status(friendly(e.message),"bad");
    }finally{$("refreshRealmRequests").disabled=false;}
  }

  const OWNER_ID = "619d5c69-c170-485b-917e-3fbdab96db39";
  const SCENE_BUCKET = "apes-hidden-realm-scenes";
  const SCENE_KEY = "hidden-realm/kingdom-scene";
  async function setupSceneManager(user) {
    const panel = $("realmSceneManager");
    if (!panel || user?.id !== OWNER_ID) return;
    panel.hidden = false;
    const fileInput = $("realmSceneFile");
    const preview = $("realmScenePreview");
    const sceneStatus = $("realmSceneStatus");
    const saveButton = $("realmSceneSave");
    const storage = db.storage.from(SCENE_BUCKET);
    const publicUrl = () => storage.getPublicUrl(SCENE_KEY).data.publicUrl + "?v=" + Date.now();
    preview.src = publicUrl();
    preview.onerror = () => { preview.removeAttribute("src"); };
    saveButton.addEventListener("click", async () => {
      const file = fileInput.files?.[0];
      if (!file) { sceneStatus.textContent = "กรุณาเลือกภาพ PNG, JPG หรือ WebP ก่อน"; return; }
      if (!["image/png","image/jpeg","image/webp"].includes(file.type)) {
        sceneStatus.textContent = "รองรับเฉพาะไฟล์ PNG, JPG และ WebP"; return;
      }
      if (file.size > 20 * 1024 * 1024) {
        sceneStatus.textContent = "ไฟล์มีขนาดเกิน 20 MB"; return;
      }
      if (!confirm("ยืนยันเปลี่ยนภาพฉากหลักแดนลับแลให้สมาชิกทุกคนเห็นหรือไม่?")) return;
      saveButton.disabled = true;
      sceneStatus.textContent = "กำลังอัปโหลดและเปลี่ยนภาพฉาก...";
      try {
        const { error } = await storage.upload(SCENE_KEY, file, {
          upsert: true, cacheControl: "0", contentType: file.type
        });
        if (error) throw error;
        preview.src = publicUrl();
        fileInput.value = "";
        sceneStatus.textContent = "เปลี่ยนภาพสำเร็จ สมาชิกทุกคนจะเห็นภาพใหม่เมื่อเปิดหน้าแดนลับแล";
      } catch (error) {
        sceneStatus.textContent = error?.message || "อัปโหลดไม่สำเร็จ กรุณาตรวจสิทธิ์และลองใหม่";
      } finally { saveButton.disabled = false; }
    });
  }

  $("refreshRealmRequests").addEventListener("click",load);
  db.auth.getSession().then(({data,error})=>{
    if(error||!data.session){status("กรุณาเข้าสู่ระบบ APES ก่อนใช้งาน","bad");return;}
    setupSceneManager(data.session.user);
    load();
  });
})();
