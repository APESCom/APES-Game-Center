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

/* APES Messenger dock: keep the Social feed available while chatting. */
function installMessengerDock(){
 const launch=document.getElementById("messengerTopButton");
 if(!launch||document.getElementById("apesMessengerDock"))return;
 const style=document.createElement("style");
 style.textContent=`
 #apesMessengerDock{position:fixed;z-index:9990;right:18px;bottom:16px;width:360px;height:520px;max-width:calc(100vw - 36px);max-height:calc(100dvh - 32px);display:none;flex-direction:column;background:#0c2116;border:1px solid #31543f;border-radius:16px;overflow:hidden;box-shadow:0 12px 42px rgba(0,0,0,.24)}
 #apesMessengerDock.is-open{display:flex}
 #apesMessengerDock .apes-dock-bar{height:40px;min-height:40px;display:flex;align-items:center;justify-content:space-between;padding:0 12px;background:#25b976;color:#f2fff7;font:700 13px Arial,sans-serif;cursor:default}
 #apesMessengerDock .apes-dock-controls{display:flex;gap:7px}
 #apesMessengerDock button{width:28px;height:28px;border:0;border-radius:50%;background:rgba(255,255,255,.2);color:#fff;font-size:18px;line-height:1}
 #apesMessengerDock iframe{width:100%;height:calc(100% - 40px);border:0;background:#0b1c12}
 #apesMessengerRestore{position:fixed;z-index:9991;right:16px;bottom:16px;width:58px;height:58px;padding:0;border:3px solid #fff;border-radius:50%;display:none;align-items:center;justify-content:center;background:linear-gradient(145deg,#62efa4,#188f5a);color:#062315;font:700 19px Arial,sans-serif;box-shadow:0 5px 22px rgba(0,0,0,.28);overflow:visible}
 #apesMessengerRestore.is-visible{display:flex}
 #apesMessengerRestore .apes-restore-avatar{display:flex;width:100%;height:100%;align-items:center;justify-content:center;border-radius:50%;overflow:hidden}\n #apesMessengerRestore .apes-restore-avatar img{width:100%;height:100%;object-fit:cover}
 #apesMessengerRestore .apes-restore-initials{display:flex;width:100%;height:100%;align-items:center;justify-content:center;border-radius:50%;background:linear-gradient(135deg,#62efa4,#188f5a);color:#062315}
 #apesMessengerRestore .apes-restore-label{position:absolute;right:66px;white-space:nowrap;background:#17212b;color:#fff;border-radius:8px;padding:6px 9px;font:600 12px Arial,sans-serif;opacity:0;pointer-events:none;transition:opacity .15s}
 #apesMessengerRestore:hover .apes-restore-label{opacity:1}
 #apesMessengerRestore.is-visible{display:flex}
 @media(max-width:620px){
  #apesMessengerRestore{right:12px;bottom:14px;width:52px;height:52px}
  #apesMessengerDock{right:12px;bottom:72px;width:min(300px,calc(100vw - 72px));height:min(430px,62dvh);max-height:calc(100dvh - 100px);border-radius:14px;box-shadow:0 8px 32px rgba(0,0,0,.24)}
  #apesMessengerDock .apes-dock-bar{height:36px;min-height:36px;padding:0 9px;font-size:11px}
  #apesMessengerDock .apes-dock-controls button{width:25px;height:25px}
  #apesMessengerDock iframe{height:calc(100% - 36px)}
 }
 `;
 document.head.appendChild(style);
 const dock=document.createElement("section");
 dock.id="apesMessengerDock";
 dock.innerHTML='<div class="apes-dock-bar"><strong>✉ APES MESSENGER</strong><div class="apes-dock-controls"><button type="button" id="apesDockMin" aria-label="ย่อหน้าต่าง">−</button><button type="button" id="apesDockClose" aria-label="ปิดหน้าต่าง">×</button></div></div><iframe title="APES Messenger" loading="lazy" src="messenger.html"></iframe>';
 document.body.appendChild(dock);
 const restore=document.createElement("button");
 restore.id="apesMessengerRestore";restore.type="button";restore.setAttribute("aria-label","เปิดแชทที่ย่อไว้");restore.innerHTML='<span class="apes-restore-avatar"><span class="apes-restore-initials">✉</span></span><span class="apes-restore-label">เปิดแชท APES</span>';
 document.body.appendChild(restore);
 const show=()=>{dock.classList.add("is-open");restore.classList.remove("is-visible")};
 window.addEventListener("message",event=>{
  if(event.origin!==location.origin||event.source!==dock.querySelector("iframe").contentWindow)return;
  const data=event.data;if(!data||data.type!=="apes-messenger-active-chat")return;
  const avatar=restore.querySelector(".apes-restore-avatar"),label=restore.querySelector(".apes-restore-label");
  if(avatar){
   if(data.avatarUrl){const img=document.createElement("img");img.src=data.avatarUrl;img.alt="";avatar.replaceChildren(img)}
   else{const initials=document.createElement("span");initials.className="apes-restore-initials";initials.textContent=data.isGroup?"♧":((data.displayName||"APES").trim().split(/\s+/).slice(0,2).map(x=>x[0]||"").join("").toUpperCase()||"A");avatar.replaceChildren(initials)}
  }
  restore.title=data.displayName||"เปิดแชท";if(label)label.textContent=data.displayName||"เปิดแชท";
  restore.dataset.conversationId=data.conversationId||"";
 });
 const minimize=()=>{dock.classList.remove("is-open");restore.classList.add("is-visible")};
 const close=()=>{dock.classList.remove("is-open");restore.classList.remove("is-visible")};
 launch.addEventListener("click",event=>{event.preventDefault();show()});
 restore.addEventListener("click",show);
 dock.querySelector("#apesDockMin").addEventListener("click",minimize);
 dock.querySelector("#apesDockClose").addEventListener("click",close);
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",installMessengerDock,{once:true});
else installMessengerDock();
