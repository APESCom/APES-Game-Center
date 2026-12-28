(() => {
"use strict";
const ROLE_META={
  web_auditor:{label:"ผู้ควบคุม / ตรวจสอบ",title:"ศูนย์ตรวจสอบชุมชน"},
  web_marketing:{label:"ฝ่ายขายและการตลาด",title:"ศูนย์จัดการโปรโมชั่น"},
  web_accounting:{label:"ฝ่ายบัญชี · อ่านอย่างเดียว",title:"รายงานบัญชี APES"},
  web_developer:{label:"ผู้พัฒนา · ตรวจสอบอย่างเดียว",title:"ศูนย์วินิจฉัยระบบ"}
};
const client=()=>window.apesSupabaseClient||null;
let dialog=null,status=null,content=null,launch=null,roles=[];
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
const button=(label,fn)=>{const b=el("button","apes-role-work-button",label);b.type="button";b.addEventListener("click",fn);return b;};
function styles(){
 if(document.getElementById("apesRoleWorkspaceStyles"))return;
 const s=el("style");s.id="apesRoleWorkspaceStyles";
 s.textContent=".apes-role-work-launch{display:inline-flex;align-items:center;justify-content:center;margin:6px 0;padding:8px 12px;border:1px solid #9bbd9e;border-radius:10px;background:#eaf5eb;color:#245b32;font:800 12px system-ui;cursor:pointer}.apes-role-work-dialog{width:min(680px,calc(100vw - 20px));max-height:88vh;overflow:auto;padding:0;border:1px solid #9ab69c;border-radius:18px;background:#fff;color:#243126;box-shadow:0 20px 70px #0007}.apes-role-work-dialog::backdrop{background:#101810aa;backdrop-filter:blur(3px)}.apes-role-work-inner{padding:18px}.apes-role-work-inner h2{margin:0;color:#245b32;font-size:20px}.apes-role-work-status{display:block;min-height:22px;margin:8px 0;color:#795b1c;font-size:12px}.apes-role-work-tabs{display:flex;flex-wrap:wrap;gap:6px;margin:12px 0}.apes-role-work-button{padding:8px 11px;border:0;border-radius:8px;background:#28683d;color:white;font-weight:800;font-size:12px;cursor:pointer}.apes-role-work-button:disabled{opacity:.5;cursor:wait}.apes-role-work-field{display:grid;gap:4px;margin:8px 0;color:#46554a;font-size:12px;font-weight:700}.apes-role-work-field input,.apes-role-work-field textarea{width:100%;box-sizing:border-box;padding:9px;border:1px solid #ccd8cd;border-radius:8px;font:13px system-ui;color:#263329}.apes-role-work-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.apes-role-work-card{padding:11px;margin:8px 0;border:1px solid #dce7dd;border-radius:11px;background:#f7fbf7}.apes-role-work-card strong{display:block;color:#284e31}.apes-role-work-muted{color:#667368;font-size:11px;line-height:1.6}.apes-role-work-table{width:100%;border-collapse:collapse;font-size:11px}.apes-role-work-table th,.apes-role-work-table td{padding:7px;border-bottom:1px solid #e4eae4;text-align:left;vertical-align:top}.apes-role-work-close{margin-top:14px;background:#5a665c}@media(max-width:520px){.apes-role-work-grid{grid-template-columns:1fr}.apes-role-work-inner{padding:13px}}";
 document.head.append(s);
}
async function invoke(action,payload={}){
 const c=client();if(!c?.functions?.invoke)throw new Error("ระบบเรียกศูนย์งานยังไม่พร้อม");
 const {data,error}=await c.functions.invoke("apes-admin",{body:{action,...payload}});
 if(error)throw error;if(data?.error)throw new Error(data.error);return data;
}
function setStatus(message){if(status)status.textContent=message;}
function makeDialog(){
 if(dialog)return;
 dialog=el("dialog","apes-role-work-dialog");
 const inner=el("div","apes-role-work-inner");
 inner.append(el("h2","","ศูนย์ปฏิบัติงาน APES ONE"));
 status=el("small","apes-role-work-status","กำลังตรวจสอบสิทธิ์…");inner.append(status);
 const tabs=el("div","apes-role-work-tabs");
 content=el("div","");inner.append(tabs,content);
 const close=button("ปิดหน้าต่าง",()=>dialog.close());close.classList.add("apes-role-work-close");inner.append(close);
 dialog.append(inner);dialog.addEventListener("click",e=>{if(e.target===dialog)dialog.close();});
 document.body.append(dialog);
}
function field(label,type,value,placeholder){
 const wrap=el("label","apes-role-work-field",label);
 const input=el(type==="textarea"?"textarea":"input","");
 if(type!=="textarea")input.type=type;
 if(value!==undefined)input.value=value;
 if(placeholder)input.placeholder=placeholder;
 wrap.append(input);return {wrap,input};
}
function table(headers,rows){
 const t=el("table","apes-role-work-table"),head=el("thead",""),hr=el("tr","");
 headers.forEach(h=>hr.append(el("th","",h)));head.append(hr);t.append(head);
 const body=el("tbody","");
 rows.forEach(row=>{const tr=el("tr","");row.forEach(value=>tr.append(el("td","",String(value??""))));body.append(tr);});
 t.append(body);return t;
}
function showTabs(){
 const tabs=dialog.querySelector(".apes-role-work-tabs");tabs.replaceChildren();
 content.replaceChildren();
 const actions=[];
 if(roles.includes("web_auditor"))actions.push(["ศูนย์ตรวจสอบ",loadReports]);
 if(roles.includes("web_marketing"))actions.push(["โปรโมชั่น",loadPromotions]);
 if(roles.includes("web_accounting"))actions.push(["รายงานบัญชี",loadAccounting]);
 if(roles.includes("web_developer"))actions.push(["ตรวจระบบ",loadDiagnostics]);
 actions.forEach(([label,fn],i)=>tabs.append(button(label,fn)));
 if(actions.length)actions[0][1]();
}
async function loadPromotions(){
 content.replaceChildren();setStatus("กำลังโหลดแคมเปญ…");
 try{
  const result=await invoke("marketing_list");
  const title=field("ชื่อโปรโมชั่น","text","","เช่น แคมเปญต้อนรับสมาชิก");
  const description=field("รายละเอียด","textarea","","ข้อความสั้นสำหรับแสดงในหน้าเว็บ");
  const image=field("URL รูปภาพ (ถ้ามี)","url","");
  const target=field("ลิงก์ปลายทาง (ถ้ามี)","url","");
  const order=field("ลำดับการแสดงผล","number","100");
  const start=field("เริ่มแสดง","datetime-local","");
  const end=field("สิ้นสุด","datetime-local","");
  const active=el("label","apes-role-work-field","");const check=el("input","");check.type="checkbox";active.append(check,document.createTextNode(" เปิดใช้งานทันที"));
  let editingId=null;
  const save=button("บันทึกโปรโมชั่น",async()=>{
   save.disabled=true;setStatus("กำลังบันทึก…");
   try{
    await invoke("marketing_save",{id:editingId,title:title.input.value,description:description.input.value,image_url:image.input.value,target_url:target.input.value,sort_order:Number(order.input.value),starts_at:start.input.value?new Date(start.input.value).toISOString():null,ends_at:end.input.value?new Date(end.input.value).toISOString():null,is_active:check.checked});
    setStatus("บันทึกโปรโมชั่นแล้ว");await loadPromotions();
   }catch(e){setStatus("บันทึกไม่สำเร็จ: "+e.message);save.disabled=false;}
  });
  const form=el("section","apes-role-work-card");form.append(el("strong","","สร้างโปรโมชั่นใหม่"),title.wrap,description.wrap,image.wrap,target.wrap,order.wrap,start.wrap,end.wrap,active,save);
  content.append(form,el("strong","","รายการโปรโมชั่น"));
  (result.promotions||[]).forEach(p=>{
   const card=el("section","apes-role-work-card");card.append(el("strong","",p.title),el("div","apes-role-work-muted",(p.is_active?"กำลังเปิด":"ปิดอยู่")+" · ลำดับ "+p.sort_order+" · "+(p.starts_at||"ไม่กำหนดวันเริ่ม")));
   if(p.description)card.append(el("p","apes-role-work-muted",p.description));
   const edit=button("แก้ไข",()=>{
    editingId=p.id;title.input.value=p.title||"";description.input.value=p.description||"";
    image.input.value=p.image_url||"";target.input.value=p.target_url||"";
    order.input.value=String(p.sort_order??100);
    start.input.value=p.starts_at?new Date(p.starts_at).toISOString().slice(0,16):"";
    end.input.value=p.ends_at?new Date(p.ends_at).toISOString().slice(0,16):"";
    check.checked=Boolean(p.is_active);save.textContent="บันทึกการแก้ไข";
    form.scrollIntoView({behavior:"smooth",block:"start"});
   });
   const archive=button(p.is_active?"ปิดโปรโมชั่น":"เก็บรายการ",async()=>{try{await invoke("marketing_archive",{promotion_id:p.id});await loadPromotions();}catch(e){setStatus("ทำรายการไม่สำเร็จ: "+e.message);}});
   card.append(edit,archive);content.append(card);
  });
  setStatus("พบโปรโมชั่น "+(result.promotions||[]).length+" รายการ · ฝ่ายการตลาดจัดการได้เฉพาะเนื้อหาโปรโมชั่น");
 }catch(e){setStatus("โหลดโปรโมชั่นไม่สำเร็จ: "+e.message);}
}
async function loadAccounting(){
 content.replaceChildren();setStatus("รายงานนี้เป็นข้อมูลสรุปแบบอ่านอย่างเดียว ไม่มีข้อมูลระบุตัวสมาชิก");
 const now=new Date(),today=new Date(now.getTime()-now.getTimezoneOffset()*60000).toISOString().slice(0,10);
 const first=today.slice(0,8)+"01";
 const from=field("ตั้งแต่วันที่","date",first),to=field("ถึงวันที่","date",today);
 const run=button("เรียกดูรายงาน",async()=>{
  run.disabled=true;setStatus("กำลังรวบรวมข้อมูลสรุป…");content.querySelectorAll(".apes-role-work-result").forEach(n=>n.remove());
  try{
   const data=await invoke("accounting_report",{start_date:from.input.value,end_date:to.input.value});
   const out=el("div","apes-role-work-result");
   out.append(el("h3","","บัญชีเหรียญสมาชิก"),table(["วันที่","กระเป๋า","ประเภท","รายการ","สุทธิ","รับเข้า","จ่ายออก"],data.coin_ledger.map(x=>[x.report_date,x.bucket,x.entry_type,x.entries,x.net_amount,x.credit_amount,x.debit_amount])));
   out.append(el("h3","","บัญชีคลังกลาง"),table(["วันที่","หมวด","ประเภท","รายการ","Gold สุทธิ","Silver สุทธิ"],data.treasury_ledger.map(x=>[x.report_date,x.source_category,x.entry_type,x.entries,x.net_gold,x.net_silver])));
   out.append(el("h3","","ยอดเติม Gold"),table(["วันที่","สถานะ","ออเดอร์","ยอดเงินบาท","Gold"],data.topups.map(x=>[x.report_date,x.status,x.orders,x.amount_thb,x.total_gold])));
   content.append(out);setStatus("รายงานพร้อมแล้ว · อ่านอย่างเดียว · ช่วง "+data.start_date+" ถึง "+data.end_date);
  }catch(e){setStatus("เรียกรายงานไม่สำเร็จ: "+e.message);}finally{run.disabled=false;}
 });
 content.append(el("section","apes-role-work-card", "ฝ่ายบัญชีดูได้เฉพาะยอดรวม ไม่สามารถอนุมัติรายการ เติมเหรียญ โอนเหรียญ หรือแก้ไขบัญชีได้"),from.wrap,to.wrap,run);
}
async function loadDiagnostics(){
 content.replaceChildren();setStatus("กำลังตรวจสุขภาพระบบแบบอ่านอย่างเดียว…");
 try{
  const data=await invoke("developer_diagnostics");
  const grid=el("div","apes-role-work-grid");
  (data.checks||[]).forEach(item=>{const card=el("section","apes-role-work-card");card.append(el("strong","",item.name),el("div","apes-role-work-muted",(item.status==="ok"?"ปกติ":"พบข้อผิดพลาด")+" · จำนวน "+(item.count??"—")));grid.append(card);});
  content.append(grid,el("p","apes-role-work-muted","ตรวจเมื่อ "+new Date(data.checked_at).toLocaleString("th-TH")+" · สิทธิ์นี้ไม่มีคำสั่งแก้โค้ด เผยแพร่ระบบ หรือเข้าถึงข้อมูลการเงิน"));
  setStatus(data.ok?"ตรวจสอบเสร็จ: ผ่าน "+(data.checks||[]).length+" รายการ":"ตรวจสอบเสร็จ: พบจุดผิดปกติ");
 }catch(e){setStatus("ตรวจสอบไม่สำเร็จ: "+e.message);}
}
async function loadReports(){
 content.replaceChildren();setStatus("กำลังโหลดรายงานชุมชน…");
 try{
  const data=await invoke("community_reports",{status:"pending",limit:50});
  content.append(el("p","apes-role-work-muted","รอตรวจ "+data.counts.pending+" · ดำเนินการแล้ว "+data.counts.resolved+" · ยกเลิก "+data.counts.dismissed));
  (data.reports||[]).forEach(report=>{
   const card=el("section","apes-role-work-card");
   card.append(el("strong","",report.group_name_snapshot||"รายงานโพสต์"),el("p","apes-role-work-muted","ผู้รายงาน: "+report.reporter_name+" · ผู้ถูกรายงาน: "+report.reported_user_name),el("p","",report.reason),el("p","apes-role-work-muted",report.details||report.post_body_snapshot||""));
   const actions=el("div","apes-role-work-tabs");
   actions.append(button("จัดการแล้ว",async()=>{await review(report.id,"resolved");}),button("ไม่รับรายงาน",async()=>{await review(report.id,"dismissed");}));
   card.append(actions);content.append(card);
  });
  setStatus("แสดงรายงานที่รอดำเนินการ "+(data.reports||[]).length+" รายการ");
 }catch(e){setStatus("โหลดรายงานไม่สำเร็จ: "+e.message);}
}
async function review(id,decision){
 try{await invoke("review_community_report",{report_id:id,decision});await loadReports();}
 catch(e){setStatus("บันทึกผลตรวจไม่สำเร็จ: "+e.message);}
}
async function open(){
 const c=client();if(!c?.auth?.getUser)return;
 styles();makeDialog();dialog.showModal();setStatus("กำลังตรวจสอบสิทธิ์…");
 try{
  const auth=await c.auth.getUser();if(!auth.data?.user)throw new Error("กรุณาเข้าสู่ระบบ");
  const data=await invoke("my_web_roles");roles=data.roles||[];
  if(!roles.length){dialog.close();return;}
  setStatus("สิทธิ์ของคุณ: "+roles.map(k=>ROLE_META[k]?.label||k).join(" · "));
  showTabs();
 }catch(e){setStatus("เปิดศูนย์งานไม่ได้: "+e.message);}
}
function ensureButton(){
 if(launch||!document.querySelector(".profile-image-actions"))return;
 launch=el("button","apes-role-work-launch","🛠️ ศูนย์งานตามตำแหน่ง");
 launch.type="button";launch.addEventListener("click",open);
 document.querySelector(".profile-image-actions").append(launch);
}
let activatedUserId=null,activationPromise=null;
async function activate(user){
 if(!user?.id)return;
 const requestUserId=user.id;
 if(activatedUserId===requestUserId&&activationPromise)return activationPromise;
 if(activatedUserId!==requestUserId){
  roles=[];launch?.remove();launch=null;
 }
 activatedUserId=requestUserId;
 activationPromise=(async()=>{
  const c=client();
  if(!c?.from)return;
  const {data,error}=await c.from("apes_web_roles")
   .select("role_key")
   .eq("user_id",requestUserId)
   .in("role_key",["web_auditor","web_marketing","web_accounting","web_developer"]);
  if(error)throw error;
  if(activatedUserId!==requestUserId)return;
  roles=[...new Set((data||[]).map(row=>row.role_key))];
  if(roles.length){styles();ensureButton();}
  else{launch?.remove();launch=null;}
 })().catch(error=>{
  if(activatedUserId===requestUserId){
   activatedUserId=null;activationPromise=null;roles=[];launch?.remove();launch=null;
  }
  throw error;
 });
 return activationPromise.catch(()=>{});
}
const c=client();
if(c?.auth?.getSession){
 c.auth.getSession().then(({data,error})=>{if(!error)activate(data?.session?.user);}).catch(()=>{});
 c.auth.onAuthStateChange?.((_event,session)=>{if(session?.user)activate(session.user);else{activatedUserId=null;activationPromise=null;launch?.remove();launch=null;roles=[];}});
}
window.apesWebRoleWorkspace={refresh:()=>activate(null),open};
})();