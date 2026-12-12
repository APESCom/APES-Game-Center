(() => {
"use strict";
const url="https://kjnhcsyknsmaxvhylzup.supabase.co";
const key="sb_publishable_ivNMNX9_Sl-wrBONFbvE_Q_linepRyq";
const client=window.supabase.createClient(url,key,{auth:{persistSession:true,autoRefreshToken:true}});
const badge=document.getElementById("messengerUnreadBadge");
if(!badge)return;
let timer=null;
async function refresh(){
 const {data:{user}}=await client.auth.getUser();
 if(!user){badge.hidden=true;return}
 const {data:members,error}=await client.from("apes_conversation_members").select("conversation_id,last_read_at").eq("user_id",user.id);
 if(error||!members?.length){badge.hidden=true;return}
 let total=0;
 for(const member of members){
  const {count}=await client.from("apes_messages").select("id",{count:"exact",head:true}).eq("conversation_id",member.conversation_id).neq("sender_id",user.id).gt("created_at",member.last_read_at);
  total+=count||0;
  if(total>=99)break;
 }
 badge.textContent=total>99?"99+":String(total);
 badge.hidden=total===0;
}
function schedule(){clearTimeout(timer);timer=setTimeout(refresh,450)}
client.auth.getUser().then(refresh);
client.channel("apes-messenger-badge").on("postgres_changes",{event:"INSERT",schema:"public",table:"apes_messages"},schedule).subscribe();
})();

/* APES Messenger: independent, closable and draggable inbox/chat windows. */
function installMessengerDock(){
 const launch=document.getElementById("messengerTopButton");
 if(!launch||document.getElementById("apesMessengerDock"))return;
 const baseUrl=new URL(launch.getAttribute("href")||"messenger.html",location.href);
 const realm=baseUrl.searchParams.get("realm");
 const inboxUrl=new URL("messenger.html",location.href);
 inboxUrl.searchParams.set("dock","inbox");
 if(realm)inboxUrl.searchParams.set("realm",realm);

 const style=document.createElement("style");
 style.textContent=`
 #apesMessengerDock,#apesMessengerChatDock{
  position:fixed;z-index:9990;display:none;flex-direction:column;overflow:hidden;
  background:#fff;border:1px solid #d8dadf;border-radius:15px 15px 0 0;
  box-shadow:0 12px 42px rgba(0,0,0,.25)
 }
 #apesMessengerDock{right:18px;bottom:16px;width:360px;height:520px;max-width:calc(100vw - 36px);max-height:calc(100dvh - 32px)}
 #apesMessengerDock.is-open{display:flex}
 #apesMessengerChatDock{right:390px;bottom:16px;width:360px;height:520px;max-width:calc(100vw - 36px);max-height:calc(100dvh - 32px);z-index:9992}
 #apesMessengerChatDock.is-open{display:flex}
 .apes-dock-bar{
  height:42px;min-height:42px;display:flex;align-items:center;justify-content:space-between;
  padding:0 10px 0 13px;background:linear-gradient(135deg,#17452e 0%,#0b2116 58%,#07170f 100%);color:#f4ca58;font:800 13px Arial,sans-serif;border-bottom:1px solid rgba(244,202,88,.42);box-shadow:inset 0 1px 0 rgba(255,255,255,.06);
  cursor:grab;touch-action:none;user-select:none
 }
 .apes-dock-bar:active{cursor:grabbing}
 .apes-dock-controls{display:flex;align-items:center;gap:7px}
 #apesMessengerDock button,#apesMessengerChatDock button{
  min-width:30px;height:29px;padding:0 8px;border:0;border-radius:8px;
  background:rgba(75,227,148,.13);border:1px solid rgba(244,202,88,.34);color:#f4ca58;font:800 13px Arial,sans-serif;line-height:1
 }
 #apesMessengerDock button:hover,#apesMessengerChatDock button:hover{background:rgba(75,227,148,.27);border-color:rgba(244,202,88,.72);color:#ffe58b}
 #apesMessengerDock iframe{width:100%;height:calc(100% - 42px);border:0;background:#fff}
 #apesMessengerChatDock iframe{display:block;flex:1 1 auto;width:100%;height:calc(100% - 42px);min-height:0;border:0;background:#fff}
 #apesMessengerRestore,#apesMessengerChatRestore{
  position:fixed;z-index:9991;right:16px;bottom:16px;width:58px;height:58px;padding:0;
  border:3px solid #fff;border-radius:50%;display:none;align-items:center;justify-content:center;
  background:linear-gradient(145deg,#62efa4,#188f5a);color:#062315;font:700 19px Arial,sans-serif;
  box-shadow:0 5px 22px rgba(0,0,0,.28);overflow:visible
 }
 #apesMessengerRestore.is-visible,#apesMessengerChatRestore.is-visible{display:flex}
 #apesMessengerRestore .apes-restore-avatar,#apesMessengerChatRestore .apes-restore-avatar{
  display:flex;width:100%;height:100%;align-items:center;justify-content:center;border-radius:50%;overflow:hidden
 }
 #apesMessengerRestore .apes-restore-avatar img,#apesMessengerChatRestore .apes-restore-avatar img{width:100%;height:100%;object-fit:cover}
 #apesMessengerRestore .apes-restore-initials,#apesMessengerChatRestore .apes-restore-initials{
  display:flex;width:100%;height:100%;align-items:center;justify-content:center;
  border-radius:50%;background:linear-gradient(135deg,#62efa4,#188f5a);color:#062315
 }
 #apesMessengerRestore .apes-restore-label,#apesMessengerChatRestore .apes-restore-label{
  position:absolute;right:66px;white-space:nowrap;background:#17212b;color:#fff;border-radius:8px;
  padding:6px 9px;font:600 12px Arial,sans-serif;opacity:0;pointer-events:none;transition:opacity .15s
 }
 #apesMessengerRestore:hover .apes-restore-label,#apesMessengerChatRestore:hover .apes-restore-label{opacity:1}
 @media(max-width:620px){
  #apesMessengerDock{right:12px;bottom:12px;width:min(420px,calc(100vw - 24px));height:min(76dvh,680px);max-height:calc(100dvh - 24px);border-radius:14px}
  #apesMessengerDock .apes-dock-bar{height:40px;min-height:40px;padding:0 9px;font-size:11px}
  #apesMessengerDock iframe{height:calc(100% - 40px)}
  #apesMessengerChatDock{right:12px;bottom:12px;inset:auto;width:min(420px,calc(100vw - 24px));height:min(76dvh,680px);max-width:calc(100vw - 24px);max-height:calc(100dvh - 24px);border:1px solid #d8dadf;border-radius:14px;z-index:10002}
  #apesMessengerChatDock .apes-dock-bar{display:flex;height:42px;min-height:42px}
  #apesMessengerChatDock iframe{height:calc(100% - 42px);max-height:none;flex:1 1 auto;min-height:0}
  #apesMessengerRestore,#apesMessengerChatRestore{right:12px;bottom:14px;width:52px;height:52px}
 }
 @media(hover:none) and (pointer:coarse){
  #apesMessengerChatDock{right:12px;bottom:12px;inset:auto;width:min(420px,calc(100vw - 24px));height:min(76dvh,680px);max-width:calc(100vw - 24px);max-height:calc(100dvh - 24px);border:1px solid #d8dadf;border-radius:14px;z-index:10002}
  #apesMessengerChatDock .apes-dock-bar{display:flex;height:42px;min-height:42px}
  #apesMessengerChatDock iframe{height:calc(100% - 42px);max-height:none;flex:1 1 auto;min-height:0}
 }
 `;
 document.head.appendChild(style);

 const dock=document.createElement("section");
 dock.id="apesMessengerDock";
 dock.innerHTML='<div class="apes-dock-bar" id="apesInboxDragHandle"><strong>✉ APES MESSENGER</strong><div class="apes-dock-controls"><button type="button" id="apesDockMin" title="ย่อหน้าต่าง" aria-label="ย่อหน้าต่าง">−</button><button type="button" id="apesDockClose" title="ปิดรายชื่อข้อความ" aria-label="ปิดรายชื่อข้อความ">×</button></div></div><iframe title="APES Messenger รายชื่อข้อความ" loading="lazy" src="'+inboxUrl.href.replace(/&/g,"&amp;")+'"></iframe>';
 document.body.appendChild(dock);
 const inboxFrame=dock.querySelector("iframe");

 const chatDock=document.createElement("section");
 chatDock.id="apesMessengerChatDock";
 chatDock.setAttribute("aria-label","หน้าต่างบทสนทนา");
 chatDock.innerHTML='<div class="apes-dock-bar" id="apesChatDragHandle"><strong id="apesChatDockTitle">✉ กำลังสนทนา</strong><div class="apes-dock-controls"><button type="button" id="apesChatDockMin" title="ย่อหน้าต่างแชท" aria-label="ย่อหน้าต่างแชท">−</button><button type="button" id="apesChatDockClose" title="ปิดบทสนทนา" aria-label="ปิดบทสนทนา">×</button></div></div>';
 document.body.appendChild(chatDock);

 function makeRestoreButton(id,labelText){
  const b=document.createElement("button");b.id=id;b.type="button";b.setAttribute("aria-label",labelText);
  b.innerHTML='<span class="apes-restore-avatar"><span class="apes-restore-initials">✉</span></span><span class="apes-restore-label">'+labelText+'</span>';
  document.body.appendChild(b);return b;
 }
 const inboxRestore=makeRestoreButton("apesMessengerRestore","เปิด APES MESSENGER");
 const chatRestore=makeRestoreButton("apesMessengerChatRestore","เปิดบทสนทนา");

 function setRestoreIdentity(button,data){
  const avatar=button.querySelector(".apes-restore-avatar"),label=button.querySelector(".apes-restore-label");
  if(avatar){
   if(data.avatarUrl){const img=document.createElement("img");img.src=data.avatarUrl;img.alt="";avatar.replaceChildren(img)}
   else{const initials=document.createElement("span");initials.className="apes-restore-initials";initials.textContent=data.isGroup?"♧":((data.displayName||"APES").trim().split(/\\s+/).slice(0,2).map(x=>x[0]||"").join("").toUpperCase()||"A");avatar.replaceChildren(initials)}
  }
  button.title=data.displayName||"เปิดแชท";if(label)label.textContent=data.displayName||label.textContent;
 }
 function showInbox(){dock.classList.add("is-open");inboxRestore.classList.remove("is-visible")}
 function hideInbox(){dock.classList.remove("is-open");inboxRestore.classList.remove("is-visible")}
 function minimizeInbox(){dock.classList.remove("is-open");inboxRestore.classList.add("is-visible")}
 function minimizeChat(){chatDock.classList.remove("is-open");chatRestore.classList.add("is-visible")}
 function closeChat(){
  chatDock.classList.remove("is-open");chatRestore.classList.remove("is-visible");
  const frame=chatDock.querySelector("iframe");
  if(frame){frame.src="about:blank";frame.remove()}
  const title=document.getElementById("apesChatDockTitle");if(title)title.textContent="✉ กำลังสนทนา";
 }
 function openChat(data){
  if(!data?.conversationId)return;
  setRestoreIdentity(chatRestore,data);
  const title=document.getElementById("apesChatDockTitle");
  if(title)title.textContent="✉ "+(data.displayName||"กำลังสนทนา");
  let frame=chatDock.querySelector("iframe");
  if(!frame){
   frame=document.createElement("iframe");frame.title="APES Messenger บทสนทนา";
   frame.setAttribute("allow","camera; microphone; autoplay; clipboard-read; clipboard-write");
   chatDock.appendChild(frame);
  }
  const nextUrl=new URL("messenger.html",location.href);
  nextUrl.searchParams.set("dock","chat");nextUrl.searchParams.set("conversation",data.conversationId);
  if(realm)nextUrl.searchParams.set("realm",realm);
  if(frame.dataset.conversationId!==data.conversationId){
   frame.dataset.conversationId=data.conversationId;frame.src=nextUrl.href;
  }
  chatDock.classList.add("is-open");chatRestore.classList.remove("is-visible");
 }
 function makeDraggable(element,handle){
  if(!element||!handle)return;
  let drag=null;
  handle.addEventListener("pointerdown",event=>{
   if(event.button!==0||event.target.closest("button"))return;
   const rect=element.getBoundingClientRect();
   drag={pointerId:event.pointerId,dx:event.clientX-rect.left,dy:event.clientY-rect.top};
   element.style.left=rect.left+"px";element.style.top=rect.top+"px";
   element.style.right="auto";element.style.bottom="auto";
   element.style.zIndex=String(10010);
   handle.setPointerCapture?.(event.pointerId);
   event.preventDefault();
  });
  handle.addEventListener("pointermove",event=>{
   if(!drag||event.pointerId!==drag.pointerId)return;
   const maxLeft=Math.max(0,window.innerWidth-element.offsetWidth);
   const maxTop=Math.max(0,window.innerHeight-element.offsetHeight);
   const left=Math.min(maxLeft,Math.max(0,event.clientX-drag.dx));
   const top=Math.min(maxTop,Math.max(0,event.clientY-drag.dy));
   element.style.left=left+"px";element.style.top=top+"px";
  });
  const stop=event=>{if(drag&&event.pointerId===drag.pointerId){drag=null;try{handle.releasePointerCapture(event.pointerId)}catch(_){}}};
  handle.addEventListener("pointerup",stop);handle.addEventListener("pointercancel",stop);
 }
 makeDraggable(dock,document.getElementById("apesInboxDragHandle"));
 makeDraggable(chatDock,document.getElementById("apesChatDragHandle"));

 window.addEventListener("message",event=>{
  if(event.origin!==location.origin)return;
  const data=event.data;if(!data||typeof data!=="object")return;
  if(event.source===inboxFrame.contentWindow&&data.type==="apes-messenger-active-chat"){openChat(data);return}
  const frame=chatDock.querySelector("iframe");
  if(frame&&event.source===frame.contentWindow){
   if(data.type==="apes-messenger-close-chat"){closeChat();return}
   if(data.type==="apes-messenger-chat-back"){closeChat();showInbox();return}
  }
 });
 launch.addEventListener("click",event=>{
  event.preventDefault();
  if(dock.classList.contains("is-open"))hideInbox();else showInbox();
 });
 inboxRestore.addEventListener("click",showInbox);
 chatRestore.addEventListener("click",()=>{chatDock.classList.add("is-open");chatRestore.classList.remove("is-visible")});
 dock.querySelector("#apesDockMin").addEventListener("click",minimizeInbox);
 dock.querySelector("#apesDockClose").addEventListener("click",hideInbox);
 chatDock.querySelector("#apesChatDockMin").addEventListener("click",minimizeChat);
 chatDock.querySelector("#apesChatDockClose").addEventListener("click",closeChat);
 document.addEventListener("keydown",event=>{
  if(event.key==="Escape"){
   if(chatDock.classList.contains("is-open"))closeChat();
   else if(dock.classList.contains("is-open"))hideInbox();
  }
 });
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",installMessengerDock,{once:true});
else installMessengerDock();
