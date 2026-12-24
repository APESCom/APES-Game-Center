(() => {
"use strict";
const OWNER_ID="619d5c69-c170-485b-917e-3fbdab96db39";
const ZONE=document.body?.dataset?.apesCrownZone||"apes-one";
const storageKeyFor=zone=>"apes.crown-wardrobe.v1."+OWNER_ID+"."+zone;
const normalizeZone=zone=>zone==="hidden-realm"?"hidden-realm":zone==="sticker-shop"?"sticker-shop":"apes-one";
const PRESETS=[
{id:"gold",name:"มงกุฎทอง",description:"เจ้าของ APES",base:"#F3C64F",shadow:"#8A5B12",edge:"#80500D",highlight:"#FFF0A6",band:"#D9971D",gem:"#168BEA",gemEdge:"#07529A",sparkle:"#FFE58B"},
{id:"silver",name:"มงกุฎเงิน",description:"ควบคุม / ตรวจสอบ",base:"#C0C6CE",shadow:"#59616C",edge:"#737D89",highlight:"#FFFFFF",band:"#89939F",gem:"#315A78",gemEdge:"#203E56",sparkle:"#F4F7FA"},
{id:"marketplace-green",name:"มงกุฎเขียว",description:"แอดมิน Marketplace",base:"#239B58",shadow:"#07542D",edge:"#064B29",highlight:"#BDF5D1",band:"#117541",gem:"#F1D36B",gemEdge:"#8C6814",sparkle:"#D9FFE7"},
{id:"realm-green",name:"มงกุฎเขียว",description:"แอดมินแดนลับแล",base:"#239B58",shadow:"#07542D",edge:"#064B29",highlight:"#BDF5D1",band:"#117541",gem:"#F1D36B",gemEdge:"#8C6814",sparkle:"#D9FFE7"},
{id:"white",name:"มงกุฎขาว",description:"แอดมินเกมทั่วไป",base:"#F0F0F0",shadow:"#858B91",edge:"#AEB4BA",highlight:"#FFFFFF",band:"#C8CDD2",gem:"#4A79A5",gemEdge:"#294B6B",sparkle:"#FFFFFF"},
{id:"black",name:"มงกุฎดำ",description:"ผู้พัฒนาเว็บ",base:"#202126",shadow:"#030407",edge:"#05070B",highlight:"#D7DEE8",band:"#080A10",gem:"#E7E9EF",gemEdge:"#7D8796",sparkle:"#E9EDF4"},
{id:"red",name:"มงกุฎแดง",description:"ฝ่ายขายและการตลาด",base:"#D62839",shadow:"#570B18",edge:"#780E1D",highlight:"#FFD0D6",band:"#9E1425",gem:"#FFE7EA",gemEdge:"#8E1020",sparkle:"#FFC4CC"}
];
let dialog=null,switcher=null,dialogStatus=null,adminDialog=null,adminStatus=null,adminButton=null;
const ZONES=["apes-one","hidden-realm","sticker-shop"];
const remoteSelections=new Map();
const clientForPreferences=()=>window.apesSupabaseClient||window.apesStickerMarketClient||null;
function localSelectedId(zone){
  try{const value=localStorage.getItem(storageKeyFor(zone));if(PRESETS.some(p=>p.id===value))return value;}catch(_){}
  return null;
}
function defaultSelectedId(zone){
  return zone==="hidden-realm"?"realm-green":zone==="sticker-shop"?"red":"gold";
}
function selectedId(zone=ZONE){
  const room=normalizeZone(zone);
  return remoteSelections.get(room)||localSelectedId(room)||defaultSelectedId(room);
}
function selectedPreset(zone=ZONE){return PRESETS.find(p=>p.id===selectedId(zone))||PRESETS[0];}
function displayLabel(p){return p.description;}
async function loadPreferences(){
  const client=clientForPreferences();
  if(!client?.from)return;
  try{
    const {data,error}=await client.from("apes_owner_crown_display_preferences")
      .select("zone,preset_id").eq("user_id",OWNER_ID);
    if(error)throw error;
    const found=new Set();
    (data||[]).forEach(row=>{
      const zone=normalizeZone(row.zone);
      if(ZONES.includes(row.zone)&&PRESETS.some(p=>p.id===row.preset_id)){
        remoteSelections.set(zone,row.preset_id);
        found.add(zone);
      }
    });
    let signedInOwner=false;
    try{
      const authResult=await client.auth?.getUser?.();
      signedInOwner=authResult?.data?.user?.id===OWNER_ID;
    }catch(_){}
    if(signedInOwner){
      for(const zone of ZONES){
        const legacy=localSelectedId(zone);
        if(!found.has(zone)&&legacy){
          const {error:saveError}=await client.from("apes_owner_crown_display_preferences")
            .upsert({user_id:OWNER_ID,zone,preset_id:legacy,updated_at:new Date().toISOString()},{onConflict:"user_id,zone"});
          if(!saveError){remoteSelections.set(zone,legacy);found.add(zone);}
          else console.warn("APES crown preference migration:",saveError);
        }
      }
    }
    refresh();
  }catch(error){console.warn("APES crown display preferences:",error);}
}
async function savePreference(zone,presetId){
  const client=clientForPreferences();
  if(!client?.from||!client?.auth?.getUser)throw new Error("ระบบบันทึกมงกุฎยังเชื่อมต่อไม่พร้อม");
  const {data,error:authError}=await client.auth.getUser();
  if(authError||data?.user?.id!==OWNER_ID)throw new Error("ต้องเข้าสู่ระบบบัญชีเจ้าของ APES เพื่อเปลี่ยนมงกุฎ");
  const {error}=await client.from("apes_owner_crown_display_preferences").upsert({
    user_id:OWNER_ID,zone:normalizeZone(zone),preset_id,updated_at:new Date().toISOString()
  },{onConflict:"user_id,zone"});
  if(error)throw error;
  remoteSelections.set(normalizeZone(zone),presetId);
  try{localStorage.setItem(storageKeyFor(normalizeZone(zone)),presetId);}catch(_){}
  refresh();
}
function svgMarkup(p,c){return '<svg class="'+(c||"")+'" viewBox="0 0 96 64" role="img" aria-hidden="true" focusable="false">'+
'<path d="M8 15 L25 29 L33 7 L48 25 L63 7 L71 29 L88 15 L80 48 Q48 57 16 48 Z" fill="'+p.shadow+'" opacity=".8" transform="translate(0 3)"/>'+
'<path d="M8 13 L25 27 L33 5 L48 23 L63 5 L71 27 L88 13 L80 46 Q48 55 16 46 Z" fill="'+p.base+'" stroke="'+p.edge+'" stroke-width="2.8" stroke-linejoin="round"/>'+
'<path d="M13 18 L25 28 L32 10 M83 18 L71 28 L64 10 M48 25 L48 43" fill="none" stroke="'+p.highlight+'" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>'+
'<path d="M16 39 Q48 47 80 39 L78 51 Q48 59 18 51 Z" fill="'+p.band+'" stroke="'+p.edge+'" stroke-width="2.4" stroke-linejoin="round"/>'+
'<path d="M20 42 Q48 49 76 42" fill="none" stroke="'+p.highlight+'" stroke-width="1.5" stroke-linecap="round"/>'+
'<path d="M48 29 L55 37 L48 45 L41 37 Z" fill="'+p.gem+'" stroke="'+p.gemEdge+'" stroke-width="1.8"/>'+
'<path d="M48 31 L52 37 L48 42 Z" fill="'+p.highlight+'" opacity=".9"/>'+
'<circle cx="8" cy="13" r="3.3" fill="'+p.sparkle+'" stroke="'+p.edge+'" stroke-width="1.5"/><circle cx="33" cy="5" r="3.3" fill="'+p.sparkle+'" stroke="'+p.edge+'" stroke-width="1.5"/><circle cx="48" cy="23" r="3.3" fill="'+p.sparkle+'" stroke="'+p.edge+'" stroke-width="1.5"/><circle cx="63" cy="5" r="3.3" fill="'+p.sparkle+'" stroke="'+p.edge+'" stroke-width="1.5"/><circle cx="88" cy="13" r="3.3" fill="'+p.sparkle+'" stroke="'+p.edge+'" stroke-width="1.5"/></svg>';}
function el(tag,cls,txt){const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n;}
function injectStyles(){if(document.getElementById("apesCrownWardrobeStyles"))return;const s=el("style");s.id="apesCrownWardrobeStyles";s.textContent=[
".apes-crown-switcher{display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:34px;padding:6px 10px;border:1px solid rgba(224,190,111,.65);border-radius:10px;background:linear-gradient(145deg,#332711,#171108);color:#f8e8b8;font:800 12px/1.2 system-ui,sans-serif;cursor:pointer;white-space:nowrap}",
".apes-crown-switcher svg{width:25px;height:18px;display:block;overflow:visible;filter:drop-shadow(0 1px 2px #0009)}.apes-crown-switcher:hover{filter:brightness(1.12)}",
".apes-crown-switcher-host{display:flex;justify-content:center;align-items:center;min-height:36px;margin:0 auto 8px;padding:0 6px}.apes-crown-switcher-host .apes-crown-switcher{max-width:100%}",
".apes-crown-dialog{width:min(460px,calc(100vw - 28px));max-width:460px;padding:0;border:1px solid #8b713e;border-radius:20px;background:linear-gradient(150deg,#1b2119,#0c100d);color:#f7f2e5;box-shadow:0 22px 70px #000c}",
".apes-crown-dialog::backdrop{background:rgba(0,0,0,.72);backdrop-filter:blur(5px)}.apes-crown-dialog-inner{padding:20px}",
".apes-crown-dialog h2{margin:0;color:#f3d58e;font:900 22px/1.3 system-ui,sans-serif}.apes-crown-dialog p{margin:8px 0 16px;color:#c9d1c8;font:13px/1.7 system-ui,sans-serif}",
".apes-crown-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px}.apes-crown-choice{display:grid;justify-items:center;align-content:center;gap:8px;min-height:116px;padding:12px 8px;border:1px solid #53604f;border-radius:13px;background:#111a13;color:#f4f4ec;font:800 12px/1.4 system-ui,sans-serif;cursor:pointer}",
".apes-crown-choice svg{width:68px;height:46px;filter:drop-shadow(0 2px 3px #000a)}.apes-crown-choice small{color:#b9c5b9;font-size:10px;font-weight:600}",
".apes-crown-choice[aria-pressed=true]{border:2px solid #e5bf60;background:#29220f;box-shadow:0 0 0 2px #e5bf6030}.apes-crown-dialog-foot{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-top:16px}",
".apes-crown-dialog-note{color:#9eaa9f;font:11px/1.6 system-ui,sans-serif}.apes-crown-close{border:1px solid #58614f;border-radius:9px;padding:8px 13px;background:#182118;color:#f0e5c8;font:800 12px system-ui,sans-serif;cursor:pointer}",
"@media(max-width:520px){.apes-crown-dialog-inner{padding:16px}.apes-crown-grid{gap:6px}.apes-crown-choice{padding:8px 4px;min-height:105px}.apes-crown-choice svg{width:56px;height:40px}.apes-crown-choice span{font-size:11px}.apes-crown-choice small{font-size:9px}}"
].join("");document.head.append(s);}
function decorateAvatar(node,userId,profile,zoneOverride){
  if(!node||String(userId||"")!==OWNER_ID)return;
  const room=normalizeZone(zoneOverride||node.dataset.apesCrownZone||ZONE),p=selectedPreset(room),status=displayLabel(p);
  node.dataset.apesCrownZone=room;
  node.dataset.apesDisplayedStatus=status;
  node.title=status;
  node.querySelectorAll(".apes-owner-crown,.apes-owner-title,:scope > .apes-insignia-avatar-badge").forEach(x=>x.remove());
  node.classList.add("apes-owner-frame","apes-owner-avatar-inline");
  node.style.setProperty("border-color",p.base,"important");
  const crown=el("span","apes-owner-crown apes-owner-crown-"+p.id);
  crown.innerHTML=svgMarkup(p,"apes-owner-crown-art");
  if(window.apesInsignia?.bindTooltip)window.apesInsignia.bindTooltip(crown,status);
  else{crown.title=status;crown.setAttribute("aria-label",status);crown.dataset.apesTooltip=status;}
  node.append(crown);
  if(node.id==="profileAvatar"||node.classList.contains("apes-view-avatar")){
    const label=el("span","apes-owner-title",status);
    label.style.setProperty("color",p.highlight,"important");
    label.style.setProperty("letter-spacing","0.35px","important");
    label.style.setProperty("font-size",status.length>15?"8px":"9px","important");
    label.style.setProperty("text-shadow","0 1px 3px rgba(0,0,0,.9)","important");
    node.append(label);
  }
}
function updateSwitcher(){if(!switcher)return;const p=selectedPreset(ZONE);switcher.innerHTML=svgMarkup(p,"apes-crown-switcher-art")+'<span>'+displayLabel(p)+'</span>';switcher.title="มงกุฎปัจจุบัน: "+displayLabel(p)+" · คลิกเพื่อเปลี่ยน";switcher.setAttribute("aria-label",switcher.title);}
function htmlStatusBadgeForUser(userId,zone=ZONE){
  if(String(userId||"")!==OWNER_ID)return "";
  const p=selectedPreset(zone),label=displayLabel(p);
  const safe=label.replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
  return '<span class="apes-insignia apes-owner-display-status" title="'+safe+'" style="color:'+p.highlight+';background:'+p.shadow+';border-color:'+p.base+'">'+safe+'</span>';
}
function refresh(){document.querySelectorAll(".apes-owner-frame").forEach(n=>decorateAvatar(n,OWNER_ID,undefined,n.dataset.apesCrownZone||ZONE));updateSwitcher();}
function openWardrobe(){
  if(!dialog)return;
  const grid=dialog.querySelector(".apes-crown-grid"),active=selectedId(ZONE);
  if(dialogStatus)dialogStatus.textContent="สถานะที่แสดงจะเปลี่ยนตามมงกุฎที่เลือก โดยไม่เปลี่ยนสิทธิ์จริง";
  grid.replaceChildren();
  PRESETS.forEach(p=>{
    const b=el("button","apes-crown-choice");
    b.type="button";b.setAttribute("aria-pressed",String(p.id===active));
    b.innerHTML=svgMarkup(p,"")+'<span>'+p.name+'</span><small>'+p.description+'</small>';
    b.addEventListener("click",async()=>{
      grid.querySelectorAll("button").forEach(button=>button.disabled=true);
      if(dialogStatus)dialogStatus.textContent="กำลังบันทึกมงกุฎและสถานะที่แสดง…";
      try{
        await savePreference(ZONE,p.id);
        dialog.close();
      }catch(error){
        if(dialogStatus)dialogStatus.textContent="บันทึกไม่สำเร็จ: "+(error?.message||"กรุณาลองใหม่");
        grid.querySelectorAll("button").forEach(button=>button.disabled=false);
      }
    });
    grid.append(b);
  });
  if(typeof dialog.showModal==="function")dialog.showModal();
}
function ensureDialog(){
  if(dialog)return;
  dialog=el("dialog","apes-crown-dialog");
  const inner=el("div","apes-crown-dialog-inner");
  inner.append(el("h2","","เลือกมงกุฎและสถานะที่จะแสดง"));
  inner.append(el("p","","เลือกสีมงกุฎให้ตรงกับบทบาทที่ต้องการแสดงต่อสมาชิก สถานะจริงและสิทธิ์การดูแลระบบจะไม่เปลี่ยนตามการเลือกนี้"));
  inner.append(el("div","apes-crown-grid"));
  const foot=el("div","apes-crown-dialog-foot");
  dialogStatus=el("small","apes-crown-dialog-note","บันทึกการเลือกไว้ในบัญชีเพื่อให้แสดงเหมือนกันทุกอุปกรณ์");
  foot.append(dialogStatus);
  const close=el("button","apes-crown-close","ปิด");
  close.type="button";close.addEventListener("click",()=>dialog.close());
  foot.append(close);inner.append(foot);dialog.append(inner);
  dialog.addEventListener("click",e=>{if(e.target===dialog)dialog.close();});
  document.body.append(dialog);
}
function ensureSwitcher(){
  if(switcher)return;
  switcher=el("button","apes-crown-switcher");
  switcher.type="button";
  switcher.addEventListener("click",openWardrobe);
  if(ZONE==="sticker-shop"){
    const area=document.querySelector(".market-links");
    if(area)area.append(switcher);
  }else{
    const area=document.querySelector(".profile-image-actions");
    if(area){
      const host=el("div","apes-crown-switcher-host");
      area.insertAdjacentElement("afterend",host);
      host.append(switcher);
    }
  }
  updateSwitcher();
}

const WEB_ADMIN_ROLES=[
  {key:"executive",label:"ผู้บริหาร APES ONE",badge:"web_executive",assignable:true},
  {key:"web_auditor",label:"ผู้ควบคุม / ตรวจสอบ APES",badge:"web_auditor",assignable:true},
  {key:"web_marketing",label:"ฝ่ายขายและการตลาด APES",badge:"web_marketing",assignable:true},
  {key:"web_accounting",label:"ฝ่ายบัญชี APES · อ่านรายงานเท่านั้น",badge:"web_accounting",assignable:true},
  {key:"web_developer",label:"ผู้พัฒนา APES · ตรวจสอบระบบเท่านั้น",badge:"web_developer",assignable:true}
];
function ensureAdminStyles(){
  if(document.getElementById("apesWebAdminManagerStyles"))return;
  const style=el("style");style.id="apesWebAdminManagerStyles";
  style.textContent=".apes-web-admin-slot{display:block;width:100%;margin:12px 0 0}.apes-web-admin-button{width:100%;box-sizing:border-box;cursor:pointer;font-family:inherit}.apes-web-admin-dialog{width:min(560px,calc(100vw - 24px));max-height:min(82vh,760px);overflow:auto;padding:0;border:1px solid #d5b45f;border-radius:18px;background:#fff;color:#243126;box-shadow:0 24px 80px #0006}.apes-web-admin-dialog::backdrop{background:#101810a8;backdrop-filter:blur(3px)}.apes-web-admin-inner{padding:18px}.apes-web-admin-inner h2{margin:0;color:#315d3c;font-size:20px}.apes-web-admin-inner p{margin:7px 0 14px;color:#637166;font-size:12px;line-height:1.6}.apes-web-admin-status{display:block;min-height:22px;margin:8px 0;color:#805b12;font-size:12px}.apes-web-admin-list{display:grid;gap:9px}.apes-web-admin-row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px;align-items:center;padding:11px;border:1px solid #e2e8df;border-radius:12px;background:#f8fbf7}.apes-web-admin-name{font-weight:800;color:#263b2a;overflow-wrap:anywhere}.apes-web-admin-assigned{display:flex;flex-wrap:wrap;gap:5px;margin-top:5px}.apes-web-admin-chip{display:inline-flex;align-items:center;gap:5px;padding:4px 7px;border-radius:20px;background:#e9f0e8;color:#31563b;font-size:10px}.apes-web-admin-chip button{border:0;background:transparent;color:#9c2929;font-weight:900;cursor:pointer}.apes-web-admin-actions{display:flex;align-items:center;gap:6px}.apes-web-admin-actions select{max-width:145px;padding:7px;border:1px solid #cbd5c9;border-radius:8px;background:#fff;color:#243126;font-size:11px}.apes-web-admin-actions button,.apes-web-admin-close{padding:8px 10px;border:0;border-radius:8px;background:#23683c;color:#fff;font-size:11px;font-weight:800;cursor:pointer}.apes-web-admin-close{margin-top:14px;background:#59645a}@media(max-width:520px){.apes-web-admin-row{grid-template-columns:1fr}.apes-web-admin-actions{justify-content:flex-end}.apes-web-admin-actions select{flex:1;max-width:none}.apes-web-admin-slot{margin-top:10px}}";
  document.head.append(style);
}
function ensureAdminDialog(){
  if(adminDialog)return;
  adminDialog=el("dialog","apes-web-admin-dialog");
  const inner=el("div","apes-web-admin-inner");
  inner.append(el("h2","","👑 แต่งตั้งมงกุฎผู้บริหาร APES ONE"));
  inner.append(el("p","","เลือกรายชื่อเพื่อนที่ยืนยันแล้ว จากนั้นเลือกมงกุฎและตำแหน่งผู้บริหาร APES ONE การแต่งตั้งและถอดถอนถูกตรวจสอบสิทธิ์ซ้ำในฐานข้อมูล"));
  adminStatus=el("small","apes-web-admin-status","กำลังโหลดรายชื่อเพื่อน…");
  inner.append(adminStatus);
  inner.append(el("div","apes-web-admin-list"));
  const close=el("button","apes-web-admin-close","ปิดหน้าต่าง");close.type="button";close.addEventListener("click",()=>adminDialog.close());
  inner.append(close);adminDialog.append(inner);
  adminDialog.addEventListener("click",event=>{if(event.target===adminDialog)adminDialog.close();});
  document.body.append(adminDialog);
}
async function openWebAdminManager(){
  const client=clientForPreferences();
  if(!client?.auth?.getUser||!client?.from){return;}
  ensureAdminStyles();ensureAdminDialog();
  if(!adminDialog.open)adminDialog.showModal();
  const list=adminDialog.querySelector(".apes-web-admin-list");
  list.replaceChildren();
  adminStatus.textContent="กำลังโหลดรายชื่อเพื่อน…";
  try{
    const {data:authData,error:authError}=await client.auth.getUser();
    const owner=authData?.user;
    if(authError||owner?.id!==OWNER_ID)throw new Error("เฉพาะเจ้าของเว็บไซต์เท่านั้นที่จัดการมงกุฎนี้ได้");
    const {data:friendRows,error:friendError}=await client.from("profile_friendships")
      .select("user_low,user_high").eq("status","accepted")
      .or("user_low.eq."+OWNER_ID+",user_high.eq."+OWNER_ID);
    if(friendError)throw friendError;
    const friendIds=(friendRows||[]).map(row=>row.user_low===OWNER_ID?row.user_high:row.user_low).filter(Boolean);
    if(!friendIds.length){adminStatus.textContent="ยังไม่มีรายชื่อเพื่อนที่ยืนยันแล้ว";return;}
    const [{data:profiles,error:profileError},{data:roles,error:roleError}]=await Promise.all([
      client.from("profiles").select("id,display_name,username").in("id",friendIds),
      client.from("apes_web_roles").select("user_id,role_key").in("user_id",friendIds)
    ]);
    if(profileError)throw profileError;
    if(roleError)throw roleError;
    const profileMap=new Map((profiles||[]).map(profile=>[profile.id,profile]));
    const roleMap=new Map();
    (roles||[]).forEach(row=>{if(!roleMap.has(row.user_id))roleMap.set(row.user_id,[]);roleMap.get(row.user_id).push(row.role_key);});
    const sorted=friendIds.map(id=>({id,profile:profileMap.get(id)})).filter(x=>x.profile)
      .sort((a,b)=>(a.profile.display_name||a.profile.username||"").localeCompare(b.profile.display_name||b.profile.username||"","th"));
    list.replaceChildren();
    sorted.forEach(({id,profile})=>{
      const row=el("section","apes-web-admin-row");
      const details=el("div","");
      details.append(el("div","apes-web-admin-name",profile.display_name||profile.username||"สมาชิก APES"));
      const chips=el("div","apes-web-admin-assigned");
      const assigned=roleMap.get(id)||[];
      assigned.forEach(roleKey=>{
        const definition=WEB_ADMIN_ROLES.find(item=>item.key===roleKey);
        if(!definition)return;
        const chip=el("span","apes-web-admin-chip",definition.label);
        const remove=el("button","","×");remove.type="button";remove.title="ถอดตำแหน่ง "+definition.label;
        remove.addEventListener("click",()=>changeWebRole(id,roleKey,false,chip));
        chip.append(remove);chips.append(chip);
      });
      if(!assigned.some(key=>WEB_ADMIN_ROLES.some(item=>item.key===key)))chips.append(el("small","","ยังไม่มีมงกุฎผู้บริหาร"));
      details.append(chips);row.append(details);
      const actions=el("div","apes-web-admin-actions");
      const select=el("select","");select.setAttribute("aria-label","เลือกมงกุฎและตำแหน่งผู้บริหาร");
      WEB_ADMIN_ROLES.filter(item=>item.assignable).forEach(item=>{const option=el("option","",item.label);option.value=item.key;select.append(option);});
      const assign=el("button","","แต่งตั้ง");assign.type="button";
      assign.addEventListener("click",()=>changeWebRole(id,select.value,true,assign));
      actions.append(select,assign);row.append(actions);list.append(row);
    });
    adminStatus.textContent="พบเพื่อน "+sorted.length+" คน · เลือกตำแหน่งแล้วกดแต่งตั้ง";
  }catch(error){adminStatus.textContent="โหลดไม่สำเร็จ: "+(error?.message||"กรุณาลองใหม่");}
}
async function changeWebRole(userId,roleKey,assign,control){
  const client=clientForPreferences();
  if(assign&&!WEB_ADMIN_ROLES.some(item=>item.key===roleKey&&item.assignable))return;
  if(!assign&&!WEB_ADMIN_ROLES.some(item=>item.key===roleKey))return;
  control.disabled=true;
  try{
    const {data:authData,error:authError}=await client.auth.getUser();
    if(authError||authData?.user?.id!==OWNER_ID)throw new Error("ไม่มีสิทธิ์ดำเนินการ");
    const result=assign
      ?await client.from("apes_web_roles").insert({user_id:userId,role_key:roleKey,assigned_by:OWNER_ID})
      :await client.from("apes_web_roles").delete().eq("user_id",userId).eq("role_key",roleKey);
    if(result.error)throw result.error;
    await openWebAdminManager();
  }catch(error){
    adminStatus.textContent="บันทึกไม่สำเร็จ: "+(error?.message||"กรุณาลองใหม่");
    control.disabled=false;
  }
}
function ensureAdminButton(){
  const slot=document.getElementById("apesWebAdminButtonSlot");
  if(!slot)return;
  if(!adminButton){
    adminButton=el("button","outline-link apes-web-admin-button","👑 จัดการผู้ดูแลเว็บไซต์");
    adminButton.type="button";
    adminButton.append(el("span","","↗"));
    adminButton.addEventListener("click",openWebAdminManager);
  }
  // Match the original APES profile link button exactly. Inline !important
  // prevents other page-level button themes from overriding this control.
  const buttonStyles={
    display:"flex", width:"100%", "box-sizing":"border-box",
    "align-items":"center", "justify-content":"space-between",
    margin:"13px 0 0", padding:"10px 12px",
    border:"1px solid #D4AE00", "border-radius":"10px",
    background:"#F7CC05", color:"#2B2107",
    "font-size":"11px", "font-weight":"800",
    "font-family":"inherit", cursor:"pointer",
    "line-height":"normal", "text-align":"left"
  };
  Object.entries(buttonStyles).forEach(([property,value])=>
    adminButton.style.setProperty(property,value,"important")
  );
  const arrow=adminButton.querySelector("span");
  if(arrow){
    arrow.style.setProperty("margin-left","auto","important");
    arrow.style.setProperty("padding-left","10px","important");
  }
  if(adminButton.parentElement!==slot)slot.append(adminButton);
}

function ensureOwnerCenterLink(){
  // The Owner Center shortcut belongs only to the APES ONE profile card.
  if(ZONE!=="apes-one")return;
  const slot=document.getElementById("apesWebAdminButtonSlot");
  if(!slot)return;
  let link=slot.querySelector(".apes-owner-center-link");
  if(!link){
    link=el("a","outline-link apes-owner-center-link","🏛️ OWNER CENTER");
    link.href="owner.html";
    link.setAttribute("aria-label","เปิดศูนย์จัดการเจ้าของระบบ");
    link.append(el("span","","↗"));
  }
  const linkStyles={
    display:"flex",width:"100%","box-sizing":"border-box",
    "align-items":"center","justify-content":"space-between",
    margin:"8px 0 0",padding:"10px 12px",
    border:"1px solid #D4AE00","border-radius":"10px",
    background:"#F7CC05",color:"#2B2107",
    "font-size":"11px","font-weight":"800",
    "font-family":"inherit","line-height":"normal",
    "text-align":"left","text-decoration":"none"
  };
  Object.entries(linkStyles).forEach(([property,value])=>
    link.style.setProperty(property,value,"important")
  );
  const arrow=link.querySelector("span");
  if(arrow){
    arrow.style.setProperty("margin-left","auto","important");
    arrow.style.setProperty("padding-left","10px","important");
  }
  if(link.parentElement!==slot)slot.append(link);
}

function activate(userId){
  if(String(userId||"")!==OWNER_ID)return;
  injectStyles();ensureDialog();ensureSwitcher();ensureAdminButton();ensureOwnerCenterLink();
  decorateAvatar(document.getElementById("profileAvatar"),userId);
  decorateAvatar(document.getElementById("topAvatar"),userId);
  refresh();
}
const ready=loadPreferences();
window.apesCrownWardrobe={
  activate,decorateAvatar,refresh,ready,loadPreferences,isOwner:userId=>String(userId||"")===OWNER_ID,
  current:()=>selectedPreset(ZONE),currentForZone:zone=>selectedPreset(zone),
  currentLabel:()=>displayLabel(selectedPreset(ZONE)),
  statusForZone:zone=>displayLabel(selectedPreset(zone)),
  htmlStatusBadgeForUser,
  zone:ZONE
};
const authClient=ZONE==="sticker-shop"?(window.apesStickerMarketClient||window.apesSupabaseClient):window.apesSupabaseClient;if(authClient?.auth?.getSession){authClient.auth.getSession().then(({data,error})=>{if(!error)activate(data?.session?.user?.id);}).catch(()=>{});authClient.auth.onAuthStateChange?.((_event,session)=>activate(session?.user?.id));}
})();