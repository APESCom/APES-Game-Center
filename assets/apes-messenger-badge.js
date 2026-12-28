(() => {
"use strict";
const url="https://kjnhcsyknsmaxvhylzup.supabase.co";
const key="sb_publishable_ivNMNX9_Sl-wrBONFbvE_Q_linepRyq";
const client=window.supabase.createClient(url,key,{auth:{persistSession:true,autoRefreshToken:true}});
const badge=document.getElementById("messengerUnreadBadge");
if(!badge)return;
let timer=null;
const verifiedUserPromise = typeof window.apesGetVerifiedUser === "function"
 ? window.apesGetVerifiedUser()
 : client.auth.getUser().then(({data,error})=>error?null:data?.user||null);
async function refresh(){
 const user=await verifiedUserPromise;
 if(!user){badge.hidden=true;return}
 const {data:members,error}=await client.from("apes_conversation_members").select("conversation_id,last_read_at").eq("user_id",user.id);
 if(error||!members?.length){badge.hidden=true;return}
 const unreadFilters=(members||[]).flatMap(member=>{
  if(!member.last_read_at)return [];
  const readAt=new Date(member.last_read_at);
  if(!Number.isFinite(readAt.getTime()))return [];
  return ["and(conversation_id.eq."+member.conversation_id+",created_at.gt."+readAt.toISOString()+")"];
 });
 if(!unreadFilters.length){badge.hidden=true;return}
 const {count,error:countError}=await client.from("apes_messages")
  .select("id",{count:"exact",head:true})
  .neq("sender_id",user.id)
  .or(unreadFilters.join(","));
 if(countError){console.warn("APES unread badge count:",countError);return}
 const total=count||0;
 badge.textContent=total>99?"99+":String(total);
 badge.hidden=total===0;
}
function schedule(){clearTimeout(timer);timer=setTimeout(refresh,450)}
refresh().catch(error=>console.warn("APES messenger badge:",error));
client.channel("apes-messenger-badge").on("postgres_changes",{event:"INSERT",schema:"public",table:"apes_messages"},schedule).subscribe();
})();

/* APES Messenger dock: one frame, one window, one drag handle. */
function installMessengerDock(){
 const launch=document.getElementById("messengerTopButton");
 if(!launch||document.getElementById("apesMessengerDock"))return;
 const source=new URL(launch.getAttribute("href")||"messenger.html",location.href);
 const frameUrl=new URL("messenger.html",location.href);frameUrl.searchParams.set("dock","single");
 const realm=source.searchParams.get("realm");if(realm)frameUrl.searchParams.set("realm",realm);
 const style=document.createElement("style");
 style.textContent=`
 #apesMessengerDock{position:fixed;right:18px;bottom:16px;z-index:9990;display:none;flex-direction:column;overflow:hidden;width:380px;height:min(580px,calc(100dvh - 32px));max-width:calc(100vw - 36px);max-height:calc(100dvh - 24px);border:1px solid #d8dadf;border-radius:15px;background:#fff;box-shadow:0 12px 42px rgba(0,0,0,.25)}
 #apesMessengerDock.is-open{display:flex}
 #apesMessengerDock .apes-dock-bar{flex:0 0 44px;height:44px;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:0 10px 0 13px;background:linear-gradient(135deg,#17452e 0%,#0b2116 58%,#07170f 100%);color:#f4ca58;border-bottom:1px solid rgba(244,202,88,.42);font:800 13px Arial,sans-serif;cursor:grab;touch-action:none;user-select:none}
 #apesMessengerDock .apes-dock-bar:active{cursor:grabbing}
 #apesMessengerDock .apes-dock-controls{display:flex;align-items:center;gap:7px}
 #apesMessengerDock .apes-dock-controls button{width:31px;min-width:31px;height:29px;padding:0;border:1px solid rgba(244,202,88,.34);border-radius:8px;background:rgba(75,227,148,.13);color:#f4ca58;font:800 15px Arial,sans-serif;line-height:1;cursor:pointer}
 #apesMessengerDock iframe{display:block;flex:1 1 auto;width:100%;height:calc(100% - 44px);min-height:0;border:0;background:#fff}
 #apesMessengerRestore{position:fixed;right:16px;bottom:16px;z-index:9991;display:none;width:56px;height:56px;padding:0;align-items:center;justify-content:center;border:3px solid #fff;border-radius:50%;background:linear-gradient(145deg,#62efa4,#188f5a);color:#062315;font:800 20px Arial,sans-serif;box-shadow:0 5px 22px rgba(0,0,0,.28)}
 #apesMessengerRestore.is-visible{display:flex}
 @media(max-width:620px){#apesMessengerDock{right:8px;bottom:8px;left:8px;top:auto;width:auto;height:calc(100dvh - 24px);height:calc(100svh - 24px);max-width:none;max-height:calc(100dvh - 24px);border-radius:14px 14px 10px 10px}#apesMessengerDock .apes-dock-bar{height:46px;flex-basis:46px;padding:0 10px;font-size:12px}#apesMessengerDock iframe{height:calc(100% - 46px)}#apesMessengerRestore{right:12px;bottom:14px;width:52px;height:52px}}
 `;
 document.head.appendChild(style);
 const dock=document.createElement("section");dock.id="apesMessengerDock";
 dock.innerHTML='<div class="apes-dock-bar" id="apesMessengerDragHandle"><strong>✉ APES MESSENGER</strong><div class="apes-dock-controls"><button type="button" id="apesMessengerMinimize" title="ย่อหน้าต่าง" aria-label="ย่อหน้าต่าง">−</button><button type="button" id="apesMessengerClose" title="ปิดหน้าต่าง" aria-label="ปิดหน้าต่าง">×</button></div></div><iframe title="APES MESSENGER" loading="lazy" allow="camera; microphone; autoplay; clipboard-read; clipboard-write"></iframe>';
 document.body.appendChild(dock);
 const iframe=dock.querySelector("iframe");
 let messengerLoaded=false;
 const restore=document.createElement("button");restore.id="apesMessengerRestore";restore.type="button";restore.setAttribute("aria-label","เปิด APES MESSENGER");restore.textContent="✉";document.body.appendChild(restore);
 function show(){
  dock.classList.add("is-open");restore.classList.remove("is-visible");
  if(!messengerLoaded){iframe.src=frameUrl.href;messengerLoaded=true;}
 }
 function hide(){dock.classList.remove("is-open");restore.classList.remove("is-visible")}
 function minimize(){dock.classList.remove("is-open");restore.classList.add("is-visible")}
 launch.addEventListener("click",event=>{event.preventDefault();dock.classList.contains("is-open")?hide():show()});
 restore.addEventListener("click",show);
 dock.querySelector("#apesMessengerMinimize").addEventListener("click",minimize);
 dock.querySelector("#apesMessengerClose").addEventListener("click",hide);
 document.addEventListener("keydown",event=>{if(event.key==="Escape"&&dock.classList.contains("is-open"))hide()});
 const handle=dock.querySelector("#apesMessengerDragHandle");let drag=null;
 handle.addEventListener("pointerdown",event=>{
  if(event.button!==0||event.target.closest("button"))return;
  const rect=dock.getBoundingClientRect();drag={id:event.pointerId,dx:event.clientX-rect.left,dy:event.clientY-rect.top};
  dock.style.left=rect.left+"px";dock.style.top=rect.top+"px";dock.style.right="auto";dock.style.bottom="auto";
  handle.setPointerCapture(event.pointerId);event.preventDefault();
 });
 handle.addEventListener("pointermove",event=>{
  if(!drag||event.pointerId!==drag.id)return;
  dock.style.left=Math.max(0,Math.min(window.innerWidth-dock.offsetWidth,event.clientX-drag.dx))+"px";
  dock.style.top=Math.max(0,Math.min(window.innerHeight-dock.offsetHeight,event.clientY-drag.dy))+"px";
 });
 const stop=event=>{if(!drag||event.pointerId!==drag.id)return;drag=null;try{handle.releasePointerCapture(event.pointerId)}catch(_){}};
 handle.addEventListener("pointerup",stop);handle.addEventListener("pointercancel",stop);
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",installMessengerDock,{once:true});
else installMessengerDock();
