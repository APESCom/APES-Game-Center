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

/* APES Messenger: inbox and active conversation are independent windows. */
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
 #apesMessengerDock{position:fixed;z-index:9990;right:18px;bottom:16px;width:360px;height:520px;max-width:calc(100vw - 36px);max-height:calc(100dvh - 32px);display:none;flex-direction:column;background:#fff;border:1px solid #d8dadf;border-radius:16px;overflow:hidden;box-shadow:0 12px 42px rgba(0,0,0,.24)}
 #apesMessengerDock.is-open{display:flex}
 #apesMessengerDock .apes-dock-bar{height:40px;min-height:40px;display:flex;align-items:center;justify-content:space-between;padding:0 12px;background:#1877f2;color:#fff;font:700 13px Arial,sans-serif}
 #apesMessengerDock .apes-dock-controls{display:flex;gap:7px}
 #apesMessengerDock button{width:28px;height:28px;border:0;border-radius:50%;background:rgba(255,255,255,.2);color:#fff;font-size:18px;line-height:1}
 #apesMessengerDock iframe{width:100%;height:calc(100% - 40px);border:0;background:#fff}
 #apesMessengerChatDock{position:fixed;z-index:9992;right:390px;bottom:16px;width:360px;height:520px;max-width:calc(100vw - 36px);max-height:calc(100dvh - 32px);display:none;overflow:hidden;background:#fff;border:1px solid #d8dadf;border-radius:16px 16px 0 0;box-shadow:0 12px 42px rgba(0,0,0,.24)}
 #apesMessengerChatDock.is-open{display:block}
 #apesMessengerChatDock iframe{display:block;width:100%;height:100%;border:0;background:#fff}
 #apesMessengerRestore{position:fixed;z-index:9991;right:16px;bottom:16px;width:58px;height:58px;padding:0;border:3px solid #fff;border-radius:50%;display:none;align-items:center;justify-content:center;background:linear-gradient(145deg,#62efa4,#188f5a);color:#062315;font:700 19px Arial,sans-serif;box-shadow:0 5px 22px rgba(0,0,0,.28);overflow:visible}
 #apesMessengerRestore.is-visible{display:flex}
 #apesMessengerRestore .apes-restore-avatar{display:flex;width:100%;height:100%;align-items:center;justify-content:center;border-radius:50%;overflow:hidden}
 #apesMessengerRestore .apes-restore-avatar img{width:100%;height:100%;object-fit:cover}
 #apesMessengerRestore .apes-restore-initials{display:flex;width:100%;height:100%;align-items:center;justify-content:center;border-radius:50%;background:linear-gradient(135deg,#62efa4,#188f5a);color:#062315}
 #apesMessengerRestore .apes-restore-label{position:absolute;right:66px;white-space:nowrap;background:#17212b;color:#fff;border-radius:8px;padding:6px 9px;font:600 12px Arial,sans-serif;opacity:0;pointer-events:none;transition:opacity .15s}
 #apesMessengerRestore:hover .apes-restore-label{opacity:1}
 @media(max-width:620px){
  #apesMessengerDock{right:12px;bottom:12px;width:min(420px,calc(100vw - 24px));height:min(76dvh,680px);max-height:calc(100dvh - 24px);border-radius:14px}
  #apesMessengerDock .apes-dock-bar{height:38px;min-height:38px;padding:0 9px;font-size:11px}
  #apesMessengerDock iframe{height:calc(100% - 38px)}
  #apesMessengerChatDock{inset:0;width:100vw;height:100dvh;max-width:none;max-height:none;right:0;bottom:0;border:0;border-radius:0;z-index:10002}
  #apesMessengerRestore{right:12px;bottom:14px;width:52px;height:52px}
 }
 @media(hover:none) and (pointer:coarse){
  #apesMessengerChatDock{inset:0;width:100vw;height:100dvh;max-width:none;max-height:none;right:0;bottom:0;border:0;border-radius:0;z-index:10002}
 }
 `;
 document.head.appendChild(style);

 const dock=document.createElement("section");
 dock.id="apesMessengerDock";
 dock.innerHTML='<div class="apes-dock-bar"><strong>✉ APES MESSENGER</strong><div class="apes-dock-controls"><button type="button" id="apesDockMin" aria-label="ย่อหน้าต่าง">−</button><button type="button" id="apesDockClose" aria-label="ปิดรายชื่อข้อความ">×</button></div></div><iframe title="APES Messenger รายชื่อข้อความ" loading="lazy" src="'+inboxUrl.href.replace(/&/g,"&amp;")+'"></iframe>';
 document.body.appendChild(dock);
 const inboxFrame=dock.querySelector("iframe");

 const chatDock=document.createElement("section");
 chatDock.id="apesMessengerChatDock";
 chatDock.setAttribute("aria-label","หน้าต่างบทสนทนา");
 document.body.appendChild(chatDock);

 const restore=document.createElement("button");
 restore.id="apesMessengerRestore";restore.type="button";restore.setAttribute("aria-label","เปิดรายชื่อข้อความ");restore.innerHTML='<span class="apes-restore-avatar"><span class="apes-restore-initials">✉</span></span><span class="apes-restore-label">เปิด APES Messenger</span>';
 document.body.appendChild(restore);

 let activeConversationId="";
 function showInbox(){dock.classList.add("is-open");restore.classList.remove("is-visible")}
 function hideInbox(){dock.classList.remove("is-open");restore.classList.remove("is-visible")}
 function minimizeInbox(){dock.classList.remove("is-open");restore.classList.add("is-visible")}
 function openChat(data){
  if(!data?.conversationId)return;
  const avatar=restore.querySelector(".apes-restore-avatar");
  const label=restore.querySelector(".apes-restore-label");
  if(avatar){
   if(data.avatarUrl){const img=document.createElement("img");img.src=data.avatarUrl;img.alt="";avatar.replaceChildren(img)}
   else{const initials=document.createElement("span");initials.className="apes-restore-initials";initials.textContent=data.isGroup?"♧":((data.displayName||"APES").trim().split(/\s+/).slice(0,2).map(x=>x[0]||"").join("").toUpperCase()||"A");avatar.replaceChildren(initials)}
  }
  restore.title=data.displayName||"เปิดแชท";if(label)label.textContent=data.displayName||"เปิดแชท";
  activeConversationId=data.conversationId;
  let frame=chatDock.querySelector("iframe");
  if(!frame){
   frame=document.createElement("iframe");
   frame.title="APES Messenger บทสนทนา";
   frame.setAttribute("allow","camera; microphone; autoplay; clipboard-read; clipboard-write");
   chatDock.appendChild(frame);
  }
  const nextUrl=new URL("messenger.html",location.href);
  nextUrl.searchParams.set("dock","chat");
  nextUrl.searchParams.set("conversation",data.conversationId);
  if(realm)nextUrl.searchParams.set("realm",realm);
  if(frame.dataset.conversationId!==data.conversationId){
   frame.dataset.conversationId=data.conversationId;
   frame.src=nextUrl.href;
  }
  chatDock.classList.add("is-open");
  // The inbox and chat are separate surfaces. Closing or minimizing the inbox
  // must never remove this conversation frame.
 }
 function closeChat(){
  chatDock.classList.remove("is-open");
  const frame=chatDock.querySelector("iframe");
  if(frame){frame.src="about:blank";frame.remove();activeConversationId=""}
 }
 window.addEventListener("message",event=>{
  if(event.origin!==location.origin)return;
  const data=event.data;
  if(!data||typeof data!=="object")return;
  if(event.source===inboxFrame.contentWindow&&data.type==="apes-messenger-active-chat"){
   openChat(data);
   return;
  }
  const chatFrame=chatDock.querySelector("iframe");
  if(chatFrame&&event.source===chatFrame.contentWindow){
   if(data.type==="apes-messenger-close-chat"){closeChat();return}
   if(data.type==="apes-messenger-chat-back"){closeChat();showInbox();return}
  }
 });
 launch.addEventListener("click",event=>{
  event.preventDefault();
  if(dock.classList.contains("is-open"))hideInbox();
  else showInbox();
 });
 restore.addEventListener("click",showInbox);
 dock.querySelector("#apesDockMin").addEventListener("click",minimizeInbox);
 dock.querySelector("#apesDockClose").addEventListener("click",hideInbox);
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",installMessengerDock,{once:true});
else installMessengerDock();
