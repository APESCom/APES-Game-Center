(() => {
"use strict";
const SUPABASE_URL="https://kjnhcsyknsmaxvhylzup.supabase.co";
const SUPABASE_KEY="sb_publishable_ivNMNX9_Sl-wrBONFbvE_Q_linepRyq";
const db=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
window.apesSupabaseClient=db;
const APES_OWNER_USER_ID="619d5c69-c170-485b-917e-3fbdab96db39";
const $=id=>document.getElementById(id);
const setCallButtonLabel=(id,label)=>{
 const button=$(id);if(!button)return;
 const text=button.querySelector(".apes-call-button-label");
 if(text)text.textContent=label;
 button.setAttribute("aria-label",label);
 button.title=label;
};
const state={user:null,friends:[],friendsLoadError:null,conversations:[],selected:null,messages:[],reactions:new Map(),profiles:new Map(),members:new Map(),insignias:{web:new Map(),trophies:new Map()},channel:null,replyTo:null,contextMessageId:null,toastTimer:null,messagePressTimer:null,messagePressPoint:null,longPressOpened:false,composerPopup:null,stickerItems:[],selectedFile:null};
const toast=message=>{const n=$("messengerToast");n.textContent=message;n.classList.add("show");clearTimeout(state.toastTimer);state.toastTimer=setTimeout(()=>n.classList.remove("show"),2600)};
const initials=name=>(String(name||"A").trim().split(/\s+/).slice(0,2).map(x=>x[0]).join("")||"A").toUpperCase();
const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const timeLabel=value=>{const d=new Date(value);if(!Number.isFinite(d.getTime()))return"";return d.toLocaleTimeString("th-TH",{hour:"2-digit",minute:"2-digit"})};
const shortTime=value=>{const d=new Date(value),now=new Date();if(d.toDateString()===now.toDateString())return timeLabel(value);return d.toLocaleDateString("th-TH",{day:"numeric",month:"short"})};
const profile=id=>state.profiles.get(id)||{id,display_name:"สมาชิก APES",avatar_url:null};
function insigniaHtml(userId){
  const roles=[];
  const isOwner=String(userId||"")===APES_OWNER_USER_ID;
  const web=isOwner?null:state.insignias.web.get(userId);
  if(web)roles.push(web);
  roles.push(...(state.insignias.trophies.get(userId)||[]));
  const selectedOwnerStatus=window.apesCrownWardrobe?.htmlStatusBadgeForUser?.(userId,"apes-one")||"";
  return selectedOwnerStatus+(window.apesInsignia?.htmlBadges(roles)||"");
}
async function refreshInsignias(){if(!window.apesInsignia)return;state.insignias=await window.apesInsignia.loadForUsers(db,[...state.profiles.keys()]);}
function syncVisibleViewport(){
 const height=window.visualViewport?.height||window.innerHeight;
 document.documentElement.style.setProperty("--apes-visual-height",Math.max(240,height)+"px");
}
syncVisibleViewport();
window.addEventListener("resize",syncVisibleViewport,{passive:true});
window.addEventListener("orientationchange",()=>setTimeout(syncVisibleViewport,180),{passive:true});
window.visualViewport?.addEventListener("resize",syncVisibleViewport,{passive:true});
window.visualViewport?.addEventListener("scroll",syncVisibleViewport,{passive:true});

function avatarMarkup(p,cls="mini-avatar"){const label=esc(initials(p.display_name));return p.avatar_url?'<span class="'+cls+'"><img src="'+esc(p.avatar_url)+'" alt=""></span>':'<span class="'+cls+'">'+label+'</span>'}
function showError(error,fallback){console.error("APES Messenger:",error);toast(error?.message||fallback||"เกิดข้อผิดพลาด กรุณาลองอีกครั้ง")}
async function boot(){
 const bootCallId=new URLSearchParams(location.search).get("incomingCall");
 if(bootCallId){
  $("apesCallTitle").textContent="สายเรียกเข้า APES";
  $("apesCallAvatar").textContent="APES";
  $("apesCallAccept").hidden=false;$("apesCallAccept").disabled=true;
  $("apesCallDecline").hidden=false;$("apesCallDecline").disabled=true;
  $("apesCallHangup").hidden=true;$("apesCallMute").hidden=true;$("apesCallCamera").hidden=true;
  $("apesCallSound").hidden=true;
  callVisible();callStatus("กำลังเชื่อมต่อสายเรียกเข้า...");
 }
 // Prompt an immediate service-worker update check so notification-click routing
 // is not left on an older worker version on installed Android PWAs.
 if("serviceWorker" in navigator){
  navigator.serviceWorker.register(new URL("./sw.js",document.baseURI),{scope:"./"})
   .then(registration=>registration.update())
   .catch(error=>console.warn("APES service worker update:",error));
 }
 const {data,error}=await db.auth.getUser();
 if(error||!data.user){location.href="login.html?next=messenger.html";return}
 state.user=data.user;
 try{await window.apesCrownWardrobe?.loadPreferences?.()}catch(error){console.warn("Crown status settings unavailable:",error)}
 const {error:syncError}=await db.rpc("apes_sync_friend_message_requests");
 if(syncError)console.warn("Friend message request sync:",syncError);
 await loadFriends();
 renderFriendDirectory();
 await loadConversations();
 subscribeMemberships();
 const requestedConversation=new URLSearchParams(location.search).get("conversation");
 if(requestedConversation){
  await openConversation(requestedConversation);
  // Keep dock/realm mode flags so the standalone chat window retains its parent controls.
  const cleanUrl=new URL(location.href);cleanUrl.searchParams.delete("conversation");
  history.replaceState(null,"",cleanUrl.pathname+cleanUrl.search+cleanUrl.hash);
 }
 const acceptButton=$("acceptMessageRequest"),declineButton=$("declineMessageRequest");
 acceptButton.addEventListener("click",acceptMessageRequest);
 declineButton.addEventListener("click",declineMessageRequest);
 const requestMenus=[["incomingRequestToggle","incomingRequestMenu"],["sentRequestToggle","sentRequestMenu"]];
 requestMenus.forEach(([buttonId,menuId])=>{
  const button=$(buttonId),menu=$(menuId);
  button.addEventListener("click",event=>{
   event.stopPropagation();
   const willOpen=menu.hidden;
   requestMenus.forEach(([otherButtonId,otherMenuId])=>{
    const otherMenu=$(otherMenuId),otherButton=$(otherButtonId);
    otherMenu.hidden=true;otherButton.setAttribute("aria-expanded","false");
   });
   menu.hidden=!willOpen;button.setAttribute("aria-expanded",String(willOpen));
  });
 });
 document.addEventListener("click",event=>{
  if(event.target.closest(".messenger-request-tools"))return;
  requestMenus.forEach(([buttonId,menuId])=>{$(menuId).hidden=true;$(buttonId).setAttribute("aria-expanded","false")});
 });
 $("newChatToggle").addEventListener("click",()=>togglePanel("newChatPanel"));
 $("newGroupToggle").addEventListener("click",()=>togglePanel("newGroupPanel"));
 $("emptyNewChat").addEventListener("click",()=>togglePanel("newChatPanel"));
 $("friendSearch").addEventListener("input",e=>renderFriendSearch(e.target.value,false));
 $("groupFriendSearch").addEventListener("input",e=>renderFriendSearch(e.target.value,true));
 $("conversationSearch").addEventListener("input",renderConversations);
 $("friendDirectorySearch").addEventListener("input",renderFriendDirectory);
 $("showConversationsTab").addEventListener("click",()=>switchMessengerList("conversations"));
 $("showFriendsTab").addEventListener("click",()=>switchMessengerList("friends"));
 $("createGroupButton").addEventListener("click",createGroup);
 $("messageForm").addEventListener("submit",sendMessage);
 $("mobileBack").addEventListener("click",closeChatWindow);
  $("closeChatWindow").addEventListener("click",closeChatWindow);
 $("cancelReply").addEventListener("click",clearReply);
 initComposerTools();
 initMessageInteractions();
}
async function loadFriends(){
 state.friendsLoadError=null;
 const [lowResult,highResult]=await Promise.all([
  db.from("profile_friendships").select("user_high").eq("status","accepted").eq("user_low",state.user.id),
  db.from("profile_friendships").select("user_low").eq("status","accepted").eq("user_high",state.user.id)
 ]);
 const friendshipError=lowResult.error||highResult.error;
 if(friendshipError){
  state.friends=[];state.friendsLoadError=friendshipError.message||"friendship query failed";
  showError(friendshipError,"โหลดรายชื่อเพื่อนไม่สำเร็จ");return;
 }
 const ids=[...new Set([...(lowResult.data||[]).map(row=>row.user_high),...(highResult.data||[]).map(row=>row.user_low)].filter(Boolean))];
 if(!ids.length){state.friends=[];return}
 const {data:people,error:profileError}=await db.from("profiles").select("id,display_name,username,avatar_url").in("id",ids).order("display_name");
 if(profileError){
  state.friends=[];state.friendsLoadError=profileError.message||"profile query failed";
  showError(profileError,"โหลดข้อมูลโปรไฟล์เพื่อนไม่สำเร็จ");return;
 }
 state.friends=people||[];
 state.friends.forEach(person=>state.profiles.set(person.id,person));
}
async function loadConversations(){
 $("conversationList").innerHTML='<div class="messenger-loading">กำลังโหลดบทสนทนา...</div>';
 const {data:myRows,error}=await db.from("apes_conversation_members").select("conversation_id,user_id,last_read_at,is_pinned,is_muted,member_role").eq("user_id",state.user.id);
 if(error){showError(error,"ไม่สามารถโหลดข้อความได้");$("conversationList").innerHTML='<div class="messenger-loading">โหลดไม่สำเร็จ กรุณารีเฟรช</div>';return}
 const ids=(myRows||[]).map(x=>x.conversation_id);
 if(!ids.length){state.conversations=[];state.members.clear();await refreshInsignias();renderFriendDirectory();renderConversations();return}
 const [{data:conversations,error:convError},{data:members,error:memberError},{data:messages,error:msgError}]=await Promise.all([
  db.from("apes_conversations").select("*").in("id",ids),
  db.from("apes_conversation_members").select("*").in("conversation_id",ids),
  db.from("apes_messages").select("id,conversation_id,sender_id,body,created_at").in("conversation_id",ids).order("created_at",{ascending:false}).limit(500)
 ]);
 if(convError||memberError||msgError){showError(convError||memberError||msgError,"โหลดรายการสนทนาไม่สำเร็จ");return}
 const userIds=[...new Set((members||[]).map(m=>m.user_id))];
 const missing=userIds.filter(id=>!state.profiles.has(id));
 if(missing.length){const {data:people}=await db.from("profiles").select("id,display_name,username,avatar_url").in("id",missing);(people||[]).forEach(p=>state.profiles.set(p.id,p))}
 state.members.clear();
 (members||[]).forEach(m=>{if(!state.members.has(m.conversation_id))state.members.set(m.conversation_id,[]);state.members.get(m.conversation_id).push(m)});
 const latest=new Map();
 (messages||[]).forEach(m=>{if(!latest.has(m.conversation_id))latest.set(m.conversation_id,m)});
 state.conversations=(conversations||[]).map(c=>({...c,myMember:(myRows||[]).find(m=>m.conversation_id===c.id),members:state.members.get(c.id)||[],lastMessage:latest.get(c.id)||null})).sort((a,b)=>new Date(b.lastMessage?.created_at||b.created_at)-new Date(a.lastMessage?.created_at||a.created_at));
 await refreshInsignias();
 renderFriendDirectory();
 renderConversations();
 renderMessageRequests();
}
function switchMessengerList(view){
 const friends=view==="friends";
 const tabs=[["showConversationsTab","conversationPane",!friends],["showFriendsTab","friendPane",friends]];
 tabs.forEach(([buttonId,paneId,active])=>{
  const button=$(buttonId),pane=$(paneId);
  button.classList.toggle("active",active);
  button.setAttribute("aria-selected",String(active));
  pane.hidden=!active;
  pane.classList.toggle("active",active);
 });
}
function renderFriendDirectory(){
 const q=$("friendDirectorySearch").value.trim().toLowerCase();
 const rows=state.friends.filter(p=>(p.display_name||"").toLowerCase().includes(q)||(p.username||"").toLowerCase().includes(q));
 $("friendDirectoryCount").textContent=String(state.friends.length);
 const box=$("friendDirectory");
 if(!rows.length){
  if(state.friendsLoadError){
   box.innerHTML='<div class="messenger-loading friend-directory-empty"><b>โหลดรายชื่อเพื่อนไม่สำเร็จ</b><span>ตรวจสอบอินเทอร์เน็ตแล้วลองโหลดรายชื่ออีกครั้ง</span><button type="button" id="friendDirectoryRetry">ลองโหลดอีกครั้ง</button></div>';
   $("friendDirectoryRetry").addEventListener("click",async event=>{
    const button=event.currentTarget;button.disabled=true;button.textContent="กำลังโหลด...";
    await loadFriends();renderFriendDirectory();
   });
  }else if(state.friends.length){
   box.innerHTML='<div class="messenger-loading friend-directory-empty">ไม่พบเพื่อนที่ตรงกับคำค้นหา</div>';
  }else{
   box.innerHTML='<div class="messenger-loading friend-directory-empty"><b>ยังไม่มีรายชื่อเพื่อนที่ยืนยันแล้ว</b><span>เมื่ออีกฝ่ายตอบรับคำขอเป็นเพื่อน รายชื่อจะปรากฏที่นี่และเริ่มโทรได้</span><a href="index.html#friends">ไปดูคำขอเป็นเพื่อน</a></div>';
  }
  return;
 }
 box.innerHTML=rows.slice(0,60).map(p=>'<button type="button" class="conversation-item friend-directory-item" data-directory-friend="'+p.id+'">'+avatarMarkup(p,"conversation-avatar")+'<span class="conversation-info"><span class="conversation-info-top"><b>'+esc(p.display_name||"สมาชิก APES")+'</b>'+insigniaHtml(p.id)+'</span><span class="conversation-preview">@'+esc(p.username||"member")+' · แตะเพื่อเปิดแชทและโทร</span></span><span class="friend-directory-arrow">›</span></button>').join("");
 box.querySelectorAll("[data-directory-friend]").forEach(btn=>btn.addEventListener("click",()=>startDirect(btn.dataset.directoryFriend)));
}
function conversationName(c){
 if(c.conversation_type==="group")return c.title||"กลุ่ม APES";
 const other=(c.members||[]).find(m=>m.user_id!==state.user.id);
 return other?profile(other.user_id).display_name:"บทสนทนา";
}
function conversationAvatar(c){
 if(c.conversation_type==="group")return '<span class="conversation-avatar group">♧</span>';
 const other=(c.members||[]).find(m=>m.user_id!==state.user.id);
 const p=other?profile(other.user_id):profile(state.user.id);
 return p.avatar_url?'<span class="conversation-avatar"><img src="'+esc(p.avatar_url)+'" alt=""></span>':'<span class="conversation-avatar">'+esc(initials(p.display_name))+'</span>';
}
function renderConversations(){
 const query=$("conversationSearch").value.trim().toLowerCase();
 const rows=state.conversations.filter(c=>c.request_status==="accepted"&&conversationName(c).toLowerCase().includes(query));
 $("conversationCount").textContent=String(rows.length);
 if(!rows.length){$("conversationList").innerHTML='<div class="messenger-loading">'+(state.conversations.length?"ไม่พบบทสนทนาที่ค้นหา":"ยังไม่มีข้อความ เริ่มแชทกับเพื่อนของคุณได้เลย")+'</div>';return}
 $("conversationList").innerHTML=rows.map(c=>{
  const last=c.lastMessage;
  const unread=!!(last&&last.sender_id!==state.user.id&&new Date(last.created_at)>new Date(c.myMember?.last_read_at||0));
  const preview=last?(last.sender_id===state.user.id?"คุณ: ":"")+last.body:"เริ่มต้นบทสนทนา";
  return '<button type="button" class="conversation-item '+(state.selected?.id===c.id?"active":"")+'" data-conversation="'+c.id+'">'+conversationAvatar(c)+'<span class="conversation-info"><span class="conversation-info-top"><b>'+esc(conversationName(c))+'</b>'+(c.conversation_type==="direct"?insigniaHtml((c.members.find(m=>m.user_id!==state.user.id)||{}).user_id):"")+'<time>'+shortTime(last?.created_at||c.created_at)+'</time></span><span class="conversation-preview"><span>'+esc(preview)+'</span>'+(unread?'<i class="unread-badge">ใหม่</i>':"")+'</span></span></button>'
 }).join("");
 $("conversationList").querySelectorAll("[data-conversation]").forEach(btn=>btn.addEventListener("click",()=>openConversation(btn.dataset.conversation)));
}
function renderMessageRequests(){
 // Never show message-request controls for users who are already accepted friends.
 const isAcceptedFriendConversation=c=>{const other=(c.members||[]).find(m=>m.user_id!==state.user.id);return !!other&&state.friends.some(p=>p.id===other.user_id)};
 const incoming=state.conversations.filter(c=>c.conversation_type==="direct"&&c.request_status==="pending"&&!isAcceptedFriendConversation(c)&&c.requester_id!==state.user.id&&c.lastMessage);
 const outgoing=state.conversations.filter(c=>c.conversation_type==="direct"&&c.request_status==="pending"&&!isAcceptedFriendConversation(c)&&c.requester_id===state.user.id&&c.lastMessage);
 $("requestCount").textContent=String(incoming.length);
 $("sentRequestCount").textContent=String(outgoing.length);
 const draw=(rows,boxId,emptyText)=>{const box=$(boxId);if(!rows.length){box.innerHTML='<div class="messenger-loading">'+emptyText+'</div>';return}
 box.innerHTML=rows.map(c=>{const other=c.members.find(m=>m.user_id!==state.user.id);const p=other?profile(other.user_id):profile(state.user.id);const last=c.lastMessage;return '<button type="button" class="conversation-item request-item" data-request-conversation="'+c.id+'">'+avatarMarkup(p,"conversation-avatar")+'<span class="conversation-info"><span class="conversation-info-top"><b>'+esc(p.display_name||"สมาชิก APES")+'</b>'+insigniaHtml(p.id)+'<time>'+shortTime(last?.created_at||c.created_at)+'</time></span><span class="conversation-preview">'+esc(last?.body||"ส่งคำขอข้อความ")+'</span></span></button>'}).join("");
 box.querySelectorAll("[data-request-conversation]").forEach(btn=>btn.addEventListener("click",()=>openConversation(btn.dataset.requestConversation)));
 };
 draw(incoming,"messageRequestList","ไม่มีคำขอข้อความใหม่");
 draw(outgoing,"sentRequestList","ไม่มีคำขอที่รอตอบรับ");
}
async function acceptMessageRequest(){
 if(!state.selected)return;
 const {error}=await db.rpc("apes_accept_message_request",{p_conversation_id:state.selected.id});
 if(error){showError(error,"ยอมรับคำขอไม่สำเร็จ");return}
 await loadConversations();await openConversation(state.selected.id);toast("ยอมรับคำขอข้อความแล้ว");
}
async function declineMessageRequest(){
 if(!state.selected)return;
 const id=state.selected.id;
 const {error}=await db.rpc("apes_decline_message_request",{p_conversation_id:id});
 if(error){showError(error,"ปฏิเสธคำขอไม่สำเร็จ");return}
 state.selected=null;$("chatActive").hidden=true;$("chatEmpty").hidden=false;
 await loadConversations();toast("ปฏิเสธคำขอข้อความแล้ว");
}
function togglePanel(id){const panel=$(id),willOpen=panel.hidden; $("newChatPanel").hidden=true;$("newGroupPanel").hidden=true;panel.hidden=!willOpen;if(willOpen){const input=panel.querySelector("input");input?.focus();if(id==="newGroupPanel")renderFriendSearch($("groupFriendSearch").value,true)}}
function renderFriendSearch(value,forGroup){
 const box=$(forGroup?"groupFriendResults":"friendSearchResults"),q=value.trim().toLowerCase();
 const list=state.friends.filter(p=>(p.display_name||"").toLowerCase().includes(q)||(p.username||"").toLowerCase().includes(q)).slice(0,25);
 if(!list.length){box.innerHTML='<p>'+(state.friends.length?"ไม่พบเพื่อนที่ตรงกัน":"คุณยังไม่มีเพื่อนที่ยืนยันแล้ว")+'</p>';return}
 box.innerHTML=list.map(p=>'<button type="button" class="friend-result" data-friend="'+p.id+'">'+avatarMarkup(p)+'<span><b>'+esc(p.display_name||"สมาชิก APES")+'</b>'+insigniaHtml(p.id)+'<small>@'+esc(p.username||"member")+'</small></span><span class="friend-add">'+(forGroup?(selectedGroup.has(p.id)?"✓":"＋"):"›")+'</span></button>').join("");
 box.querySelectorAll("[data-friend]").forEach(btn=>btn.addEventListener("click",()=>{const id=btn.dataset.friend;if(forGroup){if(selectedGroup.has(id))selectedGroup.delete(id);else selectedGroup.add(id);renderFriendSearch($("groupFriendSearch").value,true);renderSelectedGroup()}else startDirect(id)}));
}
const selectedGroup=new Set();
function renderSelectedGroup(){
 $("groupSelectedFriends").innerHTML=[...selectedGroup].map(id=>'<span class="group-chip">'+esc(profile(id).display_name)+' ×</span>').join("");
 $("createGroupButton").disabled=selectedGroup.size===0||!$("groupTitle").value.trim();
}
$("groupTitle").addEventListener("input",renderSelectedGroup);
async function startDirect(targetId){
 const {data,error}=await db.rpc("apes_get_or_create_direct_conversation",{p_target_user:targetId});
 if(error){showError(error,"เปิดแชทส่วนตัวไม่สำเร็จ");return}
 $("newChatPanel").hidden=true;$("newGroupPanel").hidden=true;$("friendSearch").value="";
 await loadConversations();await openConversation(data);

}
async function createGroup(){
 const title=$("groupTitle").value.trim();if(!title||!selectedGroup.size)return;
 $("createGroupButton").disabled=true;
 const {data,error}=await db.rpc("apes_create_group_conversation",{p_title:title,p_member_ids:[...selectedGroup]});
 if(error){showError(error,"สร้างกลุ่มไม่สำเร็จ");renderSelectedGroup();return}
 selectedGroup.clear();$("groupTitle").value="";$("groupFriendSearch").value="";$("groupSelectedFriends").innerHTML="";$("newGroupPanel").hidden=true;
 await loadConversations();await openConversation(data);toast("สร้างกลุ่มเรียบร้อยแล้ว");
}
function isMobileMessenger(){return document.documentElement.classList.contains("messenger-dock")||window.matchMedia("(hover: none) and (pointer: coarse)").matches;}
function closeChatWindow(){
 $("messengerChat").classList.remove("open","mobile-open");
 document.querySelector(".messenger-layout")?.classList.remove("chat-open");
 state.selected=null;$("chatActive").hidden=true;$("chatEmpty").hidden=false;renderConversations();
}
async function openConversation(id){
 let c=state.conversations.find(x=>x.id===id);if(!c)return;
 if(c.conversation_type==="direct"&&c.request_status==="pending"){
  const otherMember=(c.members||[]).find(m=>m.user_id!==state.user.id);
  if(otherMember&&state.friends.some(p=>p.id===otherMember.user_id)){
   const {error:syncError}=await db.rpc("apes_sync_friend_message_requests");
   if(syncError)console.warn("Friend conversation promotion:",syncError);
   await loadConversations();c=state.conversations.find(x=>x.id===id)||c;
  }
 }
 state.selected=c;state.requesterHasSent=false;state.selectedFile=null;if($("messageFileInput"))$("messageFileInput").value="";if($("attachmentPreview"))renderAttachmentPreview();
 const mobileMode=isMobileMessenger();
 $("messengerChat").classList.add("open");
 $("messengerChat").classList.toggle("mobile-open",mobileMode);
 document.querySelector(".messenger-layout")?.classList.toggle("chat-open",mobileMode);
 $("chatEmpty").hidden=true;$("chatActive").hidden=false;
 $("chatTitle").innerHTML=esc(conversationName(c))+(c.conversation_type==="direct"?insigniaHtml((c.members.find(m=>m.user_id!==state.user.id)||{}).user_id):"");
 const other=c.members.filter(m=>m.user_id!==state.user.id),otherUserId=other[0]?.user_id;
 const isFriend=c.conversation_type==="direct"&&!!otherUserId&&state.friends.some(p=>p.id===otherUserId);
 const isPending=c.conversation_type==="direct"&&c.request_status==="pending"&&!isFriend;
 const isIncoming=isPending&&c.requester_id!==state.user.id;
 $("chatSubtitle").textContent=c.conversation_type==="group"?(c.members.length+" สมาชิก"):isIncoming?"คำขอข้อความจากสมาชิกที่ยังไม่ใช่เพื่อน":isPending?"ส่งคำขอแล้ว · รอการตอบรับ":"แชทส่วนตัว";
 $("messageRequestBanner").hidden=!isPending;$("messageRequestActions").hidden=!isIncoming;
 $("messageRequestBanner").textContent=isIncoming?"บุคคลนี้ยังไม่ใช่เพื่อนของคุณ หากยอมรับคำขอ คุณจะสามารถสนทนากันได้ตามปกติ":isPending?"คำขอข้อความของคุณกำลังรอการตอบรับ":"";
 $("messageRequestBanner").classList.toggle("incoming",isIncoming);
 $("messageForm").hidden=isIncoming||(c.request_status==="declined");
 $("messageForm").classList.toggle("composer-request-waiting",isPending&&!isIncoming);
 $("messageInput").disabled=isIncoming||(isPending&&state.requesterHasSent);
 $("sendMessageButton").disabled=isIncoming||(isPending&&state.requesterHasSent);
 $("attachmentButton").disabled=isIncoming||(isPending&&state.requesterHasSent);
 if(isIncoming)$("messageInput").placeholder="ยอมรับคำขอก่อนจึงจะตอบกลับได้";
 else if(isPending)$("messageInput").placeholder="ส่งข้อความแรกเพื่อเริ่มคำขอ";
 else $("messageInput").placeholder="พิมพ์ข้อความ...";
 if(c.conversation_type==="group"){$("chatAvatar").textContent="♧";$("chatAvatar").classList.add("group");}
 else{
  const p=other[0]?profile(other[0].user_id):profile(state.user.id);
  $("chatAvatar").classList.remove("group");
  if(p.avatar_url)$("chatAvatar").innerHTML='<img src="'+esc(p.avatar_url)+'" alt="">';
  else $("chatAvatar").textContent=initials(p.display_name);
 }
 clearReply();await loadMessages(id);
 state.requesterHasSent=state.messages.some(m=>m.sender_id===state.user.id);
 if(isPending&&state.requesterHasSent){$("messageInput").disabled=true;$("sendMessageButton").disabled=true;$("attachmentButton").disabled=true;$("messageInput").placeholder="ส่งคำขอแล้ว รอผู้รับตอบรับ";}
 if(!isIncoming&&c.request_status!=="declined"){
  $("messageForm").hidden=false;$("messageInput").disabled=isPending&&state.requesterHasSent;$("sendMessageButton").disabled=isPending&&state.requesterHasSent;$("attachmentButton").disabled=isPending&&state.requesterHasSent;
  requestAnimationFrame(()=>{$("messageInput").focus({preventScroll:true});$("messageList").scrollTop=$("messageList").scrollHeight;});
 }
 await markRead(id);renderConversations();renderMessageRequests();subscribeMessages(id);
}
async function loadMessages(id){
 $("messageList").innerHTML='<div class="messenger-loading">กำลังโหลดข้อความ...</div>';
 const {data,error}=await db.from("apes_messages").select("*").eq("conversation_id",id).order("created_at",{ascending:true}).limit(200);
 if(error){showError(error,"โหลดข้อความไม่สำเร็จ");return}
 state.messages=data||[];
 const ids=[...new Set(state.messages.map(m=>m.sender_id).filter(id=>!state.profiles.has(id)))];
 if(ids.length){const {data:people}=await db.from("profiles").select("id,display_name,avatar_url").in("id",ids);(people||[]).forEach(p=>state.profiles.set(p.id,p))}
 await loadMessageReactions();
 renderMessages();
}
async function loadMessageReactions(){
 state.reactions.clear();
 const ids=state.messages.map(m=>m.id);
 if(!ids.length)return;
 const {data,error}=await db.from("apes_message_reactions").select("message_id,user_id,reaction").in("message_id",ids);
 if(error){console.warn("Could not load message reactions:",error);return}
 (data||[]).forEach(row=>{
  if(!state.reactions.has(row.message_id))state.reactions.set(row.message_id,[]);
  state.reactions.get(row.message_id).push(row);
 });
}
function reactionMarkup(messageId){
 const rows=state.reactions.get(messageId)||[];
 const counts=new Map();
 rows.forEach(row=>counts.set(row.reaction,(counts.get(row.reaction)||0)+1));
 const chips=[...counts].map(([emoji,count])=>{
  const mine=rows.some(row=>row.user_id===state.user.id&&row.reaction===emoji);
  return '<button type="button" class="message-reaction-chip'+(mine?' mine':'')+'" data-reaction="'+emoji+'" data-message-id="'+messageId+'" aria-label="ความรู้สึก '+emoji+' '+count+' คน">'+emoji+'<span>'+count+'</span></button>';
 }).join("");
 return '<div class="message-reaction-line">'+chips+'<button type="button" class="message-reaction-trigger" data-reaction-trigger="'+messageId+'" aria-label="เพิ่มความรู้สึก">☺</button></div>';
}
function messagePreviewText(message){
 if(!message)return "";
 if(message.deleted_at)return "ข้อความนี้ถูกลบแล้ว";
 if(/^\[\[APES_STICKER:(?:[0-9a-f-]{36}|apes-free-(?:001-(?:0[1-9]|1[0-3])|002-(?:0[1-9]|1[0-6])))\]\]$/i.test(String(message.body||"")))return "สติกเกอร์";
 const attachment=parseAttachmentBody(message.body);if(attachment)return "📎 "+attachment.name;
 return String(message.body||"").slice(0,110);
}
function jumpToMessage(messageId){
 const target=$("messageList").querySelector('[data-message-row="'+messageId+'"]');
 if(!target)return;
 target.scrollIntoView({behavior:"smooth",block:"center"});
 target.classList.remove("message-highlight");
 void target.offsetWidth;
 target.classList.add("message-highlight");
 setTimeout(()=>target.classList.remove("message-highlight"),1500);
}
function renderMessages(){
 if(!state.messages.length){$("messageList").innerHTML='<div class="messenger-loading">ส่งข้อความแรกเพื่อเริ่มต้นบทสนทนา ✨</div>';return}
 const lastMine=[...state.messages].reverse().find(m=>m.sender_id===state.user.id);
 const readers=lastMine?(state.selected?.members||[])
  .filter(member=>member.user_id!==state.user.id&&member.last_read_at&&new Date(member.last_read_at).getTime()>=new Date(lastMine.created_at).getTime())
  .map(member=>({member,person:profile(member.user_id)}))
  .filter(item=>!!item.person.avatar_url):[];
 $("messageList").innerHTML=state.messages.map(m=>{
  const mine=m.sender_id===state.user.id,p=profile(m.sender_id),reply=state.messages.find(x=>x.id===m.reply_to_id),deleted=!!m.deleted_at;
  const stickerMatch=!deleted&&String(m.body||"").match(/^\[\[APES_STICKER:([0-9a-f-]{36}|apes-free-(?:001-(?:0[1-9]|1[0-3])|002-(?:0[1-9]|1[0-6])))\]\]$/i);
  const attachment=!deleted?parseAttachmentBody(m.body):null;
  const body=deleted?'<span class="message-deleted">ข้อความนี้ถูกลบแล้ว</span>':stickerMatch?'<span class="apes-sticker-message-loading">กำลังโหลดสติกเกอร์…</span>':attachment?'<span class="apes-attachment-loading">กำลังโหลดไฟล์แนบ…</span>':esc(m.body);
  return '<article class="message-row '+(mine?"mine":"")+'" data-message-row="'+m.id+'">'+(mine?"":avatarMarkup(p,"message-avatar"))+'<div class="message-content">'+(mine?"":'<div class="message-sender">'+esc(p.display_name)+'</div>')+'<div class="message-bubble" data-message-bubble="'+m.id+'">'+(!deleted&&reply?'<div class="message-reply" role="button" tabindex="0" data-reply-target="'+reply.id+'" title="ไปยังข้อความต้นฉบับ">↳ '+esc(messagePreviewText(reply))+'</div>':"")+body+'</div>'+(deleted?"":reactionMarkup(m.id))+'<div class="message-meta"><time>'+timeLabel(m.created_at)+'</time></div>'+(mine&&m.id===lastMine?.id&&readers.length?'<div class="message-read-receipts" aria-label="สมาชิกที่อ่านข้อความแล้ว">'+readers.map(({person})=>avatarMarkup(person,"message-read-avatar")).join("")+'</div>':"")+'</div></article>';
 }).join("");
 const messageBubbles=$("messageList").querySelectorAll(".message-bubble");
 state.messages.forEach((message,index)=>{
  const bubble=messageBubbles[index];if(!bubble||message.deleted_at)return;
  const replyNode=bubble.querySelector(".message-reply");
  const stickerMatch=String(message.body||"").match(/^\[\[APES_STICKER:([0-9a-f-]{36}|apes-free-(?:001-(?:0[1-9]|1[0-3])|002-(?:0[1-9]|1[0-6])))\]\]$/i);
  if(stickerMatch){renderStickerMessage(stickerMatch[1],bubble,replyNode);return;}
  const attachment=parseAttachmentBody(message.body);if(attachment){renderAttachmentMessage(attachment,bubble,replyNode);return;}
  const richText=window.apesCreateRichText?.(message.body,"apes-messenger-rich-text");
  if(richText)bubble.replaceChildren(...(replyNode?[replyNode]:[]),richText);
 });
 const area=document.querySelector(".chat-message-area");area.scrollTop=area.scrollHeight;
}
function ensureMessagePopups(){
 if(!$("messageContextMenu")){
  document.body.insertAdjacentHTML("beforeend",'<div id="messageContextMenu" class="message-context-menu" role="menu" hidden><button type="button" data-message-action="reply">↩ ตอบกลับ</button><button type="button" data-message-action="copy">▢ คัดลอก</button><button type="button" data-message-action="edit" hidden>✏️ แก้ไข</button><button type="button" data-message-action="delete" class="danger" hidden>⌫ ลบ</button></div><div id="messageReactionPicker" class="message-reaction-picker" role="group" aria-label="เลือกความรู้สึก" hidden>'+["❤️","😂","😮","😢","😡","👍","🎉"].map(emoji=>'<button type="button" data-picker-reaction="'+emoji+'" aria-label="'+emoji+'">'+emoji+'</button>').join("")+'</div>');
 }
}
function placeMessagePopup(popup,anchor){
 popup.hidden=false;
 const a=anchor.getBoundingClientRect(),r=popup.getBoundingClientRect(),gap=8;
 let left=Math.min(Math.max(8,a.left),window.innerWidth-r.width-8);
 let top=a.top-r.height-gap;
 if(top<8)top=Math.min(window.innerHeight-r.height-8,a.bottom+gap);
 popup.style.left=Math.max(8,left)+"px";popup.style.top=Math.max(8,top)+"px";
}
function closeMessagePopups(){
 $("messageContextMenu").hidden=true;$("messageReactionPicker").hidden=true;state.contextMessageId=null;
}
function openMessageContextMenu(messageId,anchor){
 const message=state.messages.find(item=>item.id===messageId);if(!message||message.deleted_at)return;
 ensureMessagePopups();closeMessagePopups();state.contextMessageId=messageId;
 $("messageContextMenu").querySelector('[data-message-action="delete"]').hidden=message.sender_id!==state.user.id;
 const isPlainText=!parseAttachmentBody(message.body)&&!/^\[\[APES_STICKER:/.test(String(message.body||""));
 $("messageContextMenu").querySelector('[data-message-action="edit"]').hidden=message.sender_id!==state.user.id||!isPlainText||!!message.deleted_at;
 placeMessagePopup($("messageContextMenu"),anchor);
}
function openMessageReactionPicker(messageId,anchor){
 if(!state.messages.some(item=>item.id===messageId&&!item.deleted_at))return;
 ensureMessagePopups();closeMessagePopups();state.contextMessageId=messageId;
 placeMessagePopup($("messageReactionPicker"),anchor);
}
async function toggleMessageReaction(messageId,emoji){
 const existing=(state.reactions.get(messageId)||[]).find(row=>row.user_id===state.user.id);
 let result;
 if(existing?.reaction===emoji){
  result=await db.from("apes_message_reactions").delete().eq("message_id",messageId).eq("user_id",state.user.id);
 }else{
  result=await db.from("apes_message_reactions").upsert({message_id:messageId,user_id:state.user.id,reaction:emoji},{onConflict:"message_id,user_id"});
 }
 if(result.error){showError(result.error,"บันทึกความรู้สึกไม่สำเร็จ");return}
 await loadMessageReactions();renderMessages();
}
function initMessageInteractions(){
 ensureMessagePopups();
 const list=$("messageList"),menu=$("messageContextMenu"),picker=$("messageReactionPicker");
 list.addEventListener("contextmenu",event=>{
  const bubble=event.target.closest("[data-message-bubble]");if(!bubble)return;
  event.preventDefault();openMessageContextMenu(bubble.dataset.messageBubble,bubble);
 });
 list.addEventListener("pointerdown",event=>{
  const bubble=event.target.closest("[data-message-bubble]");
  if(!bubble||event.pointerType!=="touch"||event.target.closest("[data-reaction-trigger]"))return;
  state.messagePressPoint={x:event.clientX,y:event.clientY};
  clearTimeout(state.messagePressTimer);
  state.messagePressTimer=setTimeout(()=>{state.longPressOpened=true;openMessageContextMenu(bubble.dataset.messageBubble,bubble);setTimeout(()=>{state.longPressOpened=false},900)},520);
 });
 list.addEventListener("pointermove",event=>{
  if(!state.messagePressPoint)return;
  if(Math.hypot(event.clientX-state.messagePressPoint.x,event.clientY-state.messagePressPoint.y)>10){
   clearTimeout(state.messagePressTimer);state.messagePressPoint=null;
  }
 },{passive:true});
 ["pointerup","pointercancel","pointerleave"].forEach(type=>list.addEventListener(type,()=>{
  clearTimeout(state.messagePressTimer);state.messagePressPoint=null;
 }));
 list.addEventListener("click",event=>{
  const replyTarget=event.target.closest("[data-reply-target]");
  if(replyTarget){event.preventDefault();jumpToMessage(replyTarget.dataset.replyTarget);return}
  const trigger=event.target.closest("[data-reaction-trigger]");
  if(trigger){event.preventDefault();event.stopPropagation();openMessageReactionPicker(trigger.dataset.reactionTrigger,trigger);return}
  const chip=event.target.closest(".message-reaction-chip");
  if(chip){event.preventDefault();event.stopPropagation();toggleMessageReaction(chip.dataset.messageId,chip.dataset.reaction);return}
 });
 list.addEventListener("keydown",event=>{
  const replyTarget=event.target.closest("[data-reply-target]");
  if(replyTarget&&(event.key==="Enter"||event.key===" ")){event.preventDefault();jumpToMessage(replyTarget.dataset.replyTarget)}
 });
 menu.addEventListener("click",async event=>{
  const button=event.target.closest("[data-message-action]");if(!button||!state.contextMessageId)return;
  const id=state.contextMessageId,action=button.dataset.messageAction,message=state.messages.find(item=>item.id===id);
  closeMessagePopups();if(!message)return;
  if(action==="edit"&&message.sender_id===state.user.id&&!message.deleted_at&&!parseAttachmentBody(message.body)&&!/^\[\[APES_STICKER:/.test(String(message.body||""))){
   const next=window.prompt("แก้ไขข้อความแชท",String(message.body||""));
   if(next===null)return;
   const body=next.trim();
   if(!body){toast("ข้อความแชทห้ามว่าง");return}
   if(body.length>4000){toast("ข้อความแชทยาวเกิน 4,000 ตัวอักษร");return}
   const {data,error}=await db.from("apes_messages").update({body}).eq("id",id).eq("sender_id",state.user.id).is("deleted_at",null).select("id").maybeSingle();
   if(error){showError(error,"แก้ไขข้อความไม่สำเร็จ");return}
   if(!data){toast("ไม่สามารถแก้ไขข้อความนี้ได้");return}
   await loadMessages(state.selected.id);await loadConversations();toast("แก้ไขข้อความแล้ว");return;
  }
  if(action==="reply"){setReply(id);return}
  if(action==="copy"){
   try{await navigator.clipboard.writeText(message.body);toast("คัดลอกข้อความแล้ว")}
   catch(error){toast("คัดลอกไม่ได้ กรุณาอนุญาตการเข้าถึงคลิปบอร์ด")}
   return;
  }
  if(action==="delete"&&message.sender_id===state.user.id&&confirm("ต้องการลบข้อความนี้หรือไม่?")){
   const {data,error}=await db.from("apes_messages").update({deleted_at:new Date().toISOString()}).eq("id",id).eq("sender_id",state.user.id).select("id").maybeSingle();
   if(error){showError(error,"ลบข้อความไม่สำเร็จ");return}
   if(!data){toast("ไม่สามารถลบข้อความนี้ได้");return}
   await loadMessages(state.selected.id);toast("ลบข้อความแล้ว");
  }
 });
 picker.addEventListener("click",event=>{
  const button=event.target.closest("[data-picker-reaction]");if(!button||!state.contextMessageId)return;
  const id=state.contextMessageId,emoji=button.dataset.pickerReaction;closeMessagePopups();toggleMessageReaction(id,emoji);
 });
 document.addEventListener("click",event=>{
  if(state.longPressOpened){state.longPressOpened=false;return}
  if(event.target.closest("#messageContextMenu,#messageReactionPicker,[data-reaction-trigger]"))return;
  closeMessagePopups();
 });
 window.addEventListener("resize",closeMessagePopups,{passive:true});
}

const COMPOSER_EMOJIS=["😀","😃","😄","😁","😆","😅","😂","🤣","🥹","😊","😍","🥰","😘","😎","🤔","🙄","😴","😭","😢","😡","🤗","🤩","🥳","😇","🙏","👏","👍","👎","👌","✌️","🤝","💪","❤️","🧡","💛","💚","💙","💜","🖤","🤍","💔","💕","💖","💯","🔥","✨","🎉","🎂","🌹","☀️","🌈","🐵","🐐","🍀","☕"];
function closeComposerPopups(){["emojiPickerPanel","stickerPickerPanel"].forEach(id=>{const p=$(id);if(p)p.hidden=true});state.composerPopup=null;$("composerEmojiButton")?.setAttribute("aria-expanded","false");$("composerStickerButton")?.setAttribute("aria-expanded","false")}
function toggleComposerPopup(id,button){const p=$(id),open=p.hidden;closeComposerPopups();if(open){p.hidden=false;state.composerPopup=id;button.setAttribute("aria-expanded","true");if(id==="stickerPickerPanel")loadComposerStickers()}}
function insertComposerText(value){const input=$("messageInput");if(input.disabled)return;const start=input.selectionStart??input.value.length,end=input.selectionEnd??input.value.length;input.setRangeText(value,start,end,"end");input.focus();input.dispatchEvent(new Event("input",{bubbles:true}))}
function initComposerTools(){
 $("attachmentButton").addEventListener("click",()=>{if(!$("attachmentButton").disabled)$("messageFileInput").click()});
 $("messageFileInput").addEventListener("change",event=>{const file=event.target.files?.[0]||null;if(!file)return;const problem=validateMessengerFile(file);if(problem){toast(problem);event.target.value="";return}state.selectedFile=file;renderAttachmentPreview()});
 $("composerEmojiButton").addEventListener("click",e=>{e.preventDefault();e.stopPropagation();toggleComposerPopup("emojiPickerPanel",$("composerEmojiButton"))});
 $("composerStickerButton").addEventListener("click",e=>{e.preventDefault();e.stopPropagation();toggleComposerPopup("stickerPickerPanel",$("composerStickerButton"))});
 COMPOSER_EMOJIS.forEach(emoji=>{const b=document.createElement("button");b.type="button";b.className="composer-emoji-choice";b.textContent=emoji;b.setAttribute("aria-label","แทรก "+emoji);b.addEventListener("click",()=>{insertComposerText(emoji);closeComposerPopups()});$("composerEmojiGrid").append(b)});
 document.addEventListener("click",e=>{if(e.target.closest("#emojiPickerPanel,#stickerPickerPanel,#composerEmojiButton,#composerStickerButton"))return;closeComposerPopups()});
 document.addEventListener("keydown",e=>{if(e.key==="Escape")closeComposerPopups()});
}
async function loadComposerStickers(){
 const root=$("composerStickerGrid");
 if(!root)return;
 root.replaceChildren();
 const grid=document.createElement("div");grid.className="composer-sticker-grid";
 const preview=document.createElement("div");preview.className="composer-sticker-selected";
 preview.textContent="แตะสติ๊กเกอร์เพื่อเลือก · แตะรูปเดิมซ้ำเพื่อส่ง";
 const cancel=document.createElement("button");cancel.type="button";cancel.className="composer-sticker-cancel";cancel.textContent="ยกเลิก";cancel.hidden=true;
 const actions=document.createElement("div");actions.className="composer-sticker-actions";actions.append(preview,cancel);
 root.replaceChildren(grid,actions);
 let selected=null,sending=false,choiceCount=0;
 const stage=(value,label,src)=>{
  selected={value,label,src};preview.replaceChildren();
  const img=document.createElement("img");img.src=src;img.alt=label;img.style.cssText="width:58px;height:54px;object-fit:contain";
  const name=document.createElement("span");name.className="composer-sticker-selected-label";name.textContent="เลือกแล้ว · แตะรูปนี้ซ้ำเพื่อส่ง: "+label;preview.append(img,name);
  cancel.hidden=false;
 };
 const sendSelected=async()=>{
  if(!selected||sending)return;
  const chosen=selected;
  sending=true;
  const status=preview.querySelector(".composer-sticker-selected-label");
  if(status)status.textContent="กำลังส่งสติ๊กเกอร์…";
  grid.querySelectorAll(".composer-sticker-choice").forEach(button=>{button.disabled=true});
  const sent=await sendSticker(chosen.value);
  sending=false;
  grid.querySelectorAll(".composer-sticker-choice").forEach(button=>{button.disabled=false});
  if(sent){
   selected=null;preview.textContent="ส่งสติ๊กเกอร์แล้ว";
   cancel.hidden=true;
   grid.querySelectorAll(".is-selected").forEach(button=>button.classList.remove("is-selected"));
  }else{
   const retry=preview.querySelector(".composer-sticker-selected-label");
   if(retry)retry.textContent="ส่งไม่สำเร็จ · แตะรูปเดิมซ้ำเพื่อลองอีกครั้ง";
  }
 };
 const addChoice=(value,label,src)=>{
  const b=document.createElement("button");b.type="button";b.className="composer-sticker-choice";b.title=label;
  b.setAttribute("aria-label","เลือกสติ๊กเกอร์ "+label+" และแตะซ้ำเพื่อส่ง");
  const img=document.createElement("img");img.src=src;img.alt=label;img.loading="lazy";img.decoding="async";
  const name=document.createElement("span");name.textContent=label;b.append(img,name);
  b.addEventListener("click",async()=>{
   if(sending)return;
   if(selected?.value===value){await sendSelected();return}
   grid.querySelectorAll(".is-selected").forEach(button=>button.classList.remove("is-selected"));
   b.classList.add("is-selected");
   stage(value,label,src);
  });
  grid.append(b);choiceCount++;
 };
 const loading=document.createElement("p");loading.className="composer-picker-loading";loading.textContent="กำลังโหลดสติกเกอร์ APES…";grid.append(loading);
 let freeLoadError=null,creatorLoadError=null;
 try{
  const local=window.apesStickers?.list?.()||[];
  for(const item of local){
   try{const src=await window.apesStickers.image(item);addChoice(item.value,item.label,src)}
   catch(error){console.warn("Official sticker preview failed:",error)}
  }
 }catch(error){freeLoadError=error;console.error("Could not load APES free stickers:",error)}
 loading.remove();
 const creatorLoading=document.createElement("p");creatorLoading.className="composer-picker-loading";creatorLoading.textContent="กำลังตรวจสอบสติกเกอร์ Creator ที่ซื้อแล้ว…";grid.append(creatorLoading);
 try{
  const {data:packs,error}=await db.from("sticker_packs").select("id,title,source,price_gold,creator_id").eq("status","approved").order("created_at",{ascending:false});
  if(error)throw error;
  const {data:purchases,error:purchaseError}=await db.from("sticker_purchases").select("pack_id").eq("buyer_id",state.user.id).eq("status","paid");
  if(purchaseError)throw purchaseError;
  const owned=new Set((purchases||[]).map(x=>x.pack_id));
  const available=(packs||[]).filter(p=>(p.source==="apes_official"&&Number(p.price_gold)===0)||(p.source==="creator"&&(owned.has(p.id)||p.creator_id===state.user.id)));
  if(available.length){
   const ids=available.map(p=>p.id),{data:items,error:itemError}=await db.from("sticker_pack_items").select("id,pack_id,preview_path,sticker_name,sort_order").in("pack_id",ids).order("sort_order");
   if(itemError)throw itemError;
   const packMap=new Map(available.map(p=>[p.id,p]));
   for(const item of items||[]){
    const pack=packMap.get(item.pack_id);if(!pack||!item.preview_path)continue;
    const {data:u,error:e}=await db.storage.from("apes-sticker-previews").createSignedUrl(item.preview_path,3600);
    if(e||!u?.signedUrl){console.warn("Creator sticker preview unavailable:",e);continue}
    addChoice(item.id,item.sticker_name||pack.title,u.signedUrl);
   }
  }
 }catch(error){creatorLoadError=error;console.warn("Could not load purchased Creator stickers:",error)}
 finally{creatorLoading.remove()}
 if(freeLoadError||creatorLoadError){
  const warning=document.createElement("p");warning.className="composer-picker-warning";
  warning.textContent=creatorLoadError
   ?"โหลดสติกเกอร์ Creator ไม่สำเร็จ แต่ยังเลือกสติกเกอร์ฟรี APES ได้ · "+(creatorLoadError.message||"ตรวจสอบการเชื่อมต่อฐานข้อมูล")
   :"โหลดภาพสติกเกอร์ฟรีบางส่วนไม่สำเร็จ";
  grid.append(warning);
 }
 if(!choiceCount){
  const empty=document.createElement("div");empty.className="composer-picker-empty";empty.textContent="ยังไม่มีสติกเกอร์ที่พร้อมใช้งาน";
  const a=document.createElement("a");a.href="sticker-shop.html";a.textContent="ไปที่ร้านสติกเกอร์";empty.append(a);grid.append(empty);
 }
 cancel.addEventListener("click",()=>{
  selected=null;preview.textContent="แตะสติ๊กเกอร์เพื่อเลือก · แตะรูปเดิมซ้ำเพื่อส่ง";
  cancel.hidden=true;
  grid.querySelectorAll(".is-selected").forEach(button=>button.classList.remove("is-selected"));
 });
}

async function sendSticker(itemId){
 const conversation=state.selected;
 if(!state.user){toast("กรุณาเข้าสู่ระบบก่อนส่งสติกเกอร์");return false}
 if(!conversation||$("messageForm").hidden){toast("กรุณาเปิดบทสนทนาที่ต้องการส่งก่อน");return false}
 if($("messageInput").disabled){toast("คำขอข้อความนี้ยังรอการตอบรับ จึงยังส่งสติกเกอร์ไม่ได้");return false}
 const isFree=/^apes-free-(?:001-(?:0[1-9]|1[0-3])|002-(?:0[1-9]|1[0-6]))$/.test(String(itemId));
 const isCreator=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(itemId));
 if(!isFree&&!isCreator){toast("รหัสสติกเกอร์ไม่ถูกต้อง กรุณาเลือกใหม่");return false}
 const opener=$("composerStickerButton");opener.disabled=true;
 try{
  const payload={conversation_id:conversation.id,sender_id:state.user.id,body:"[[APES_STICKER:"+itemId+"]]",reply_to_id:state.replyTo?.id||null};
  const {data,error}=await db.from("apes_messages").insert(payload).select().single();
  if(error)throw error;
  if(!data)throw new Error("ฐานข้อมูลไม่ได้ส่งรายการข้อความกลับมา");
  if(state.selected?.id===conversation.id){
   clearReply();
   if(!state.messages.some(m=>m.id===data.id)){state.messages.push(data);renderMessages()}
  }
  await markRead(conversation.id);
  await loadConversations();
  renderMessageRequests();
  if(conversation.request_status==="pending"&&state.selected?.id===conversation.id){
   state.requesterHasSent=true;
   $("messageInput").disabled=true;$("sendMessageButton").disabled=true;$("attachmentButton").disabled=true;
   $("messageInput").placeholder="ส่งคำขอแล้ว รอผู้รับตอบรับ";
  }
  toast("ส่งสติกเกอร์แล้ว");
  return true;
 }catch(error){
  console.error("APES Messenger sticker send failed:",error);
  const message=String(error?.message||"");
  if(message.includes("sticker_not_owned"))toast("สติกเกอร์ชุดนี้ยังไม่อยู่ในคลังที่คุณซื้อ");
  else if(message.includes("sticker_not_available"))toast("ชุดสติกเกอร์นี้ยังไม่พร้อมใช้งาน");
  else if(message.includes("sticker_sender_mismatch"))toast("ยืนยันผู้ส่งไม่สำเร็จ กรุณาออกจากระบบแล้วเข้าสู่ระบบใหม่");
  else if(/row-level security|permission denied|42501/i.test(message))toast("ฐานข้อมูลปฏิเสธการส่งสติกเกอร์ กรุณาตรวจสิทธิ์การเขียนข้อความใน Supabase");
  else toast("ส่งสติกเกอร์ไม่สำเร็จ: "+(message||"เกิดข้อผิดพลาด กรุณาลองอีกครั้ง").slice(0,180));
  return false;
 }finally{opener.disabled=false}
}
async function renderStickerMessage(itemId,bubble,replyNode){
 const reply=replyNode?[replyNode]:[];
 if(String(itemId).startsWith("apes-free-")){
  const sticker=window.apesStickers?.parse("[[APES_STICKER:"+itemId+"]]");
  if(!sticker||!window.apesStickers?.image){bubble.replaceChildren(...reply,document.createTextNode("ไม่สามารถแสดงสติกเกอร์ APES นี้ได้"));return}
  try{
   const src=await window.apesStickers.image(sticker);
   const img=document.createElement("img");img.className="apes-sticker-message-image";img.src=src;img.alt=sticker.label||"สติกเกอร์ APES";img.loading="lazy";img.decoding="async";
   bubble.replaceChildren(...reply,img);return;
  }catch(error){
   console.warn("Could not render APES message sticker:",error);
   bubble.replaceChildren(...reply,document.createTextNode("ไม่สามารถแสดงสติกเกอร์ APES นี้ได้"));return;
  }
 }
 const {data:item,error}=await db.from("sticker_pack_items").select("preview_path,sticker_name,pack_id").eq("id",itemId).maybeSingle();
 if(error||!item?.preview_path){bubble.replaceChildren(...reply,document.createTextNode("ไม่สามารถแสดงสติกเกอร์นี้ได้"));return}
 const {data:pack}=await db.from("sticker_packs").select("title,status").eq("id",item.pack_id).maybeSingle();if(!pack||pack.status!=="approved"){bubble.replaceChildren(...reply,document.createTextNode("สติกเกอร์นี้ไม่พร้อมใช้งาน"));return}
 const {data:u,error:e}=await db.storage.from("apes-sticker-previews").createSignedUrl(item.preview_path,3600);if(e||!u?.signedUrl){bubble.replaceChildren(...reply,document.createTextNode("โหลดสติกเกอร์ไม่สำเร็จ"));return}
 const img=document.createElement("img");img.className="apes-sticker-message-image";img.src=u.signedUrl;img.alt=item.sticker_name||pack.title;img.loading="lazy";img.decoding="async";bubble.replaceChildren(...reply,img);
}

function setReply(id){const m=state.messages.find(x=>x.id===id);if(!m||m.deleted_at)return;state.replyTo=m;$("replyPreview").hidden=false;$("replyPreviewText").textContent="ตอบกลับ: "+messagePreviewText(m).slice(0,140);$("messageInput").focus()}
function clearReply(){state.replyTo=null;$("replyPreview").hidden=true;$("replyPreviewText").textContent=""}
async function markRead(id){
 const {error}=await db.from("apes_conversation_members").update({last_read_at:new Date().toISOString()}).eq("conversation_id",id).eq("user_id",state.user.id);
 if(error)console.warn("Could not update read receipt",error);
 const c=state.conversations.find(x=>x.id===id);if(c?.myMember)c.myMember.last_read_at=new Date().toISOString();
}

const MESSENGER_FILE_BUCKET="apes-messenger-media",MESSENGER_FILE_LIMIT=25*1024*1024;
const MESSENGER_FILE_TYPES={"image/jpeg":"image","image/png":"image","image/webp":"image","image/gif":"image","video/mp4":"video","video/webm":"video","application/pdf":"document","text/plain":"document","application/msword":"document","application/vnd.openxmlformats-officedocument.wordprocessingml.document":"document","application/vnd.ms-excel":"document","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":"document","application/vnd.ms-powerpoint":"document","application/vnd.openxmlformats-officedocument.presentationml.presentation":"document","application/zip":"document","application/x-zip-compressed":"document"};
const MESSENGER_FILE_EXTENSIONS=new Set(["jpg","jpeg","png","webp","gif","mp4","webm","pdf","txt","doc","docx","xls","xlsx","ppt","pptx","zip"]);
function safeFileExtension(name){const m=String(name||"").toLowerCase().match(/\.([a-z0-9]{1,10})$/);return m?m[1]:"";}
function encodeAttachmentBody(meta){const bytes=new TextEncoder().encode(JSON.stringify(meta));let binary="";bytes.forEach(b=>binary+=String.fromCharCode(b));return "[[APES_ATTACHMENT:"+btoa(binary)+"]]";}
function parseAttachmentBody(body){const match=String(body||"").match(/^\[\[APES_ATTACHMENT:([A-Za-z0-9+/=]+)\]\]$/);if(!match)return null;try{const binary=atob(match[1]),bytes=Uint8Array.from(binary,c=>c.charCodeAt(0)),meta=JSON.parse(new TextDecoder().decode(bytes));if(!meta||typeof meta.path!=="string"||typeof meta.name!=="string"||!Number.isFinite(Number(meta.size)))return null;return meta}catch{return null}}
function formatFileSize(bytes){const n=Number(bytes)||0;if(n<1024)return n+" B";if(n<1048576)return (n/1024).toFixed(0)+" KB";return (n/1048576).toFixed(1)+" MB";}
function messengerFileMime(file){if(file.type)return file.type;const ext=safeFileExtension(file.name);return ({jpg:"image/jpeg",jpeg:"image/jpeg",png:"image/png",webp:"image/webp",gif:"image/gif",mp4:"video/mp4",webm:"video/webm",pdf:"application/pdf",txt:"text/plain",doc:"application/msword",docx:"application/vnd.openxmlformats-officedocument.wordprocessingml.document",xls:"application/vnd.ms-excel",xlsx:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",ppt:"application/vnd.ms-powerpoint",pptx:"application/vnd.openxmlformats-officedocument.presentationml.presentation",zip:"application/zip"})[ext]||""}
function validateMessengerFile(file){if(!file)return "ไม่พบไฟล์ที่เลือก";if(file.size<=0)return "ไฟล์นี้ว่างเปล่า";if(file.size>MESSENGER_FILE_LIMIT)return "ไฟล์มีขนาดเกิน 25 MB";const ext=safeFileExtension(file.name),mime=messengerFileMime(file);if(!MESSENGER_FILE_EXTENSIONS.has(ext)||!MESSENGER_FILE_TYPES[mime])return "ชนิดไฟล์นี้ยังไม่รองรับ";return ""}
function renderAttachmentPreview(){const root=$("attachmentPreview"),file=state.selectedFile;root.replaceChildren();if(!file){root.hidden=true;return}root.hidden=false;const info=document.createElement("span");info.className="attachment-preview-info";const icon=document.createElement("b");icon.textContent=file.type.startsWith("image/")?"🖼":file.type.startsWith("video/")?"🎬":"📄";const label=document.createElement("span");label.textContent=file.name+" · "+formatFileSize(file.size);const remove=document.createElement("button");remove.type="button";remove.textContent="×";remove.setAttribute("aria-label","ยกเลิกไฟล์แนบ");remove.addEventListener("click",()=>{state.selectedFile=null;$("messageFileInput").value="";renderAttachmentPreview()});info.append(icon,label);root.append(info,remove)}
async function uploadMessengerAttachment(file,caption){const ext=safeFileExtension(file.name)||"bin",objectId=crypto.randomUUID(),path=state.user.id+"/"+state.selected.id+"/"+objectId+"."+ext,contentType=messengerFileMime(file);const {error}=await db.storage.from(MESSENGER_FILE_BUCKET).upload(path,file,{cacheControl:"3600",contentType,upsert:false});if(error)throw error;return {path,name:file.name,mime:contentType,size:file.size,kind:MESSENGER_FILE_TYPES[contentType]||"document",caption}}
async function renderAttachmentMessage(meta,bubble,replyNode){const {data,error}=await db.storage.from(MESSENGER_FILE_BUCKET).createSignedUrl(meta.path,3600);if(error||!data?.signedUrl){const failed=document.createElement("span");failed.className="apes-attachment-error";failed.textContent="ไม่สามารถเปิดไฟล์แนบนี้ได้";bubble.replaceChildren(...(replyNode?[replyNode]:[]),failed);return}const wrap=document.createElement("div");wrap.className="apes-message-attachment";if(meta.kind==="image"){const link=document.createElement("a");link.href=data.signedUrl;link.target="_blank";link.rel="noopener noreferrer";link.className="apes-attachment-image-link";const img=document.createElement("img");img.src=data.signedUrl;img.alt=meta.name;img.loading="lazy";link.append(img);wrap.append(link)}else if(meta.kind==="video"){const video=document.createElement("video");video.src=data.signedUrl;video.controls=true;video.preload="metadata";video.playsInline=true;video.setAttribute("aria-label","วิดีโอ "+meta.name);wrap.append(video)}else{const link=document.createElement("a");link.href=data.signedUrl;link.target="_blank";link.rel="noopener noreferrer";link.className="apes-attachment-document";link.download=meta.name;const icon=document.createElement("b");icon.textContent="📄";const details=document.createElement("span");const title=document.createElement("strong");title.textContent=meta.name;const size=document.createElement("small");size.textContent=formatFileSize(meta.size)+" · แตะเพื่อเปิดหรือดาวน์โหลด";details.append(title,size);link.append(icon,details);wrap.append(link)}if(meta.caption){const caption=document.createElement("p");caption.className="apes-attachment-caption";caption.textContent=meta.caption;wrap.append(caption)}bubble.replaceChildren(...(replyNode?[replyNode]:[]),wrap)}

async function sendMessage(event){
 event.preventDefault();closeComposerPopups();const caption=$("messageInput").value.trim(),file=state.selectedFile;if((!caption&&!file)||!state.selected)return;
 if(file&&caption.length>500){toast("คำบรรยายไฟล์แนบยาวได้ไม่เกิน 500 ตัวอักษร");return}
 const button=$("sendMessageButton"),attachButton=$("attachmentButton");button.disabled=true;attachButton.disabled=true;let uploaded=null;
 try{let body=caption;if(file){uploaded=await uploadMessengerAttachment(file,caption);body=encodeAttachmentBody(uploaded)}
  const payload={conversation_id:state.selected.id,sender_id:state.user.id,body,reply_to_id:state.replyTo?.id||null};
  const {data,error}=await db.from("apes_messages").insert(payload).select().single();if(error)throw error;
  $("messageInput").value="";state.selectedFile=null;$("messageFileInput").value="";renderAttachmentPreview();clearReply();
  if(data&&!state.messages.some(m=>m.id===data.id)){state.messages.push(data);renderMessages()}
  await markRead(state.selected.id);await loadConversations();renderMessageRequests();
  if(state.selected.request_status==="pending"){state.requesterHasSent=true;$("messageInput").disabled=true;button.disabled=true;attachButton.disabled=true;$("messageInput").placeholder="ส่งคำขอแล้ว รอผู้รับตอบรับ";}
 }catch(error){if(uploaded){const {error:cleanupError}=await db.storage.from(MESSENGER_FILE_BUCKET).remove([uploaded.path]);if(cleanupError)console.warn("Attachment cleanup failed:",cleanupError)}showError(error,"ส่งไฟล์หรือข้อความไม่สำเร็จ")}
 finally{button.disabled=!!(state.selected?.request_status==="pending"&&state.requesterHasSent);attachButton.disabled=!!(state.selected?.request_status==="pending"&&state.requesterHasSent)}
}
function subscribeMessages(id){
 if(state.channel){db.removeChannel(state.channel);state.channel=null}
 state.channel=db.channel("apes-messenger-"+id)
  .on("postgres_changes",{event:"*",schema:"public",table:"apes_messages",filter:"conversation_id=eq."+id},async payload=>{
   if(["INSERT","UPDATE","DELETE"].includes(payload.eventType)){await loadMessages(id);if(payload.new?.sender_id!==state.user.id)await markRead(id)}
   await loadConversations();
  })
  .on("postgres_changes",{event:"*",schema:"public",table:"apes_conversation_members",filter:"conversation_id=eq."+id},payload=>{
   const changed=payload.new;
   if(!changed?.user_id)return;
   const mergeMember=members=>{
    if(!members)return;
    const index=members.findIndex(member=>member.user_id===changed.user_id);
    if(index>=0)members[index]={...members[index],...changed};
    else if(payload.eventType==="INSERT")members.push(changed);
   };
   mergeMember(state.selected?.id===id?state.selected.members:null);
   mergeMember(state.members.get(id));
   const conversation=state.conversations.find(item=>item.id===id);
   if(conversation){mergeMember(conversation.members);renderConversations()}
   if(state.selected?.id===id)renderMessages();
  })
  .on("postgres_changes",{event:"*",schema:"public",table:"apes_message_reactions"},async payload=>{
   const messageId=payload.new?.message_id||payload.old?.message_id;
   if(messageId&&state.messages.some(message=>message.id===messageId)){await loadMessageReactions();renderMessages()}
  }).subscribe();
}
function subscribeMemberships(){
 db.channel("apes-messenger-members-"+state.user.id).on("postgres_changes",{event:"*",schema:"public",table:"apes_conversation_members",filter:"user_id=eq."+state.user.id},()=>loadConversations()).subscribe();
}
window.addEventListener("beforeunload",()=>{if(state.channel)db.removeChannel(state.channel)});

/* WebRTC voice/video calls. Signaling is restricted to conversation members via private Realtime topics. */
/* APES incoming-call ringtone uses Web Audio, not an HTML media element.
   This avoids Android presenting the ringtone as music with media transport controls. */
const apesRingtone=(()=>{
 const scriptUrl=document.currentScript?.src||new URL("assets/apes-messenger.js",document.baseURI).href;
 const AUDIO_URL=new URL("./audio/apes-messenger-ringtone.mp3",scriptUrl).href;
 const MAX_ROUNDS=8;
 const ROUND_GAP_MS=250;
 let context=null;
 let bufferPromise=null;
 let source=null;
 let gain=null;
 let repeatTimer=null;
 let roundsPlayed=0;
 let sequence=0;
 let lastError=null;
 function ensureContext(){
  const AudioContextClass=window.AudioContext||window.webkitAudioContext;
  if(!AudioContextClass)throw new Error("เบราว์เซอร์นี้ไม่รองรับ Web Audio");
  if(!context){
   context=new AudioContextClass();
   context.addEventListener?.("statechange",()=>console.info("APES ringtone audio state:",context.state));
  }
  return context;
 }
 async function loadBuffer(){
  if(!bufferPromise){
   bufferPromise=(async()=>{
    const response=await fetch(AUDIO_URL,{cache:"force-cache"});
    if(!response.ok)throw new Error("โหลดเสียงเรียกเข้า APES ไม่สำเร็จ ("+response.status+")");
    const audioData=await response.arrayBuffer();
    if(audioData.byteLength<1024)throw new Error("ไฟล์เสียงเรียกเข้า APES ไม่สมบูรณ์");
    return await ensureContext().decodeAudioData(audioData);
   })().catch(error=>{bufferPromise=null;lastError=error?.message||String(error);throw error});
  }
  return await bufferPromise;
 }
 // Resume the AudioContext directly from real user gestures, then preload the MP3.
 function unlock(){
  try{
   const audioContext=ensureContext();
   if(audioContext.state==="suspended"){
    audioContext.resume().then(()=>{lastError=null}).catch(error=>{
     lastError=error?.message||String(error);
     console.warn("APES ringtone audio resume:",error);
    });
   }
   loadBuffer().catch(error=>console.warn("APES ringtone preload:",error));
  }catch(error){
   lastError=error?.message||String(error);
   console.warn("APES ringtone unlock:",error);
  }
 }
 ["pointerdown","touchstart","keydown"].forEach(type=>
  window.addEventListener(type,unlock,{passive:true})
 );
 async function start(){
  stop();
  const request=sequence;
  try{
   const audioContext=ensureContext();
   if(audioContext.state!=="running")await audioContext.resume();
   const audioBuffer=await loadBuffer();
   if(request!==sequence)return false;
   if(audioContext.state!=="running")await audioContext.resume();
   if(audioContext.state!=="running"){
    lastError="เบราว์เซอร์ยังไม่อนุญาตให้เล่นเสียง ต้องแตะปุ่มเปิดเสียงบนหน้าสายเข้า";
    return false;
   }
   gain=audioContext.createGain();
   gain.gain.value=0.92;
   gain.connect(audioContext.destination);
   roundsPlayed=0;
   const playRound=()=>{
    if(request!==sequence||!gain)return;
    if(roundsPlayed>=MAX_ROUNDS){
     source=null;
     try{gain.disconnect()}catch(error){}
     gain=null;
     return;
    }
    const nextSource=audioContext.createBufferSource();
    source=nextSource;
    nextSource.buffer=audioBuffer;
    nextSource.loop=false;
    nextSource.connect(gain);
    roundsPlayed++;
    nextSource.onended=()=>{
     try{nextSource.disconnect()}catch(error){}
     if(request!==sequence||source!==nextSource)return;
     source=null;
     if(roundsPlayed<MAX_ROUNDS){
      repeatTimer=setTimeout(()=>{repeatTimer=null;playRound()},ROUND_GAP_MS);
     }else{
      try{gain?.disconnect()}catch(error){}
      gain=null;
     }
    };
    nextSource.start(0);
   };
   playRound();
   lastError=null;
   return true;
  }catch(error){
   lastError=error?.message||String(error);
   console.warn("APES ringtone playback was blocked:",error);
   return false;
  }
 }
 function stop(){
  sequence++;
  if(repeatTimer){clearTimeout(repeatTimer);repeatTimer=null;}
  roundsPlayed=0;
  if(source){
   try{source.stop()}catch(error){}
   try{source.disconnect()}catch(error){}
   source=null;
  }
  if(gain){
   try{gain.disconnect()}catch(error){}
   gain=null;
  }
 }
 let ringbackOscillators=[];
 let ringbackGain=null;
 let ringbackTimer=null;
 let ringbackOffTimer=null;
 function stopRingback(){
  if(ringbackTimer){clearInterval(ringbackTimer);ringbackTimer=null;}
  if(ringbackOffTimer){clearTimeout(ringbackOffTimer);ringbackOffTimer=null;}
  ringbackOscillators.forEach(oscillator=>{
   try{oscillator.stop()}catch(error){}
   try{oscillator.disconnect()}catch(error){}
  });
  ringbackOscillators=[];
  try{ringbackGain?.disconnect()}catch(error){}
  ringbackGain=null;
 }
 function startRingback(){
  stopRingback();
  try{
   const audioContext=ensureContext();
   // Reuse the same AudioContext that APES unlocks on pointer/touch/keyboard
   // gestures. This avoids a second, independently locked context in WebView.
   const resumePromise=audioContext.state==="running"?Promise.resolve():audioContext.resume();
   ringbackGain=audioContext.createGain();
   ringbackGain.gain.value=0;
   ringbackGain.connect(audioContext.destination);
   [440,480].forEach(frequency=>{
    const oscillator=audioContext.createOscillator();
    oscillator.type="sine";
    oscillator.frequency.value=frequency;
    oscillator.connect(ringbackGain);
    oscillator.start();
    ringbackOscillators.push(oscillator);
   });
   const setLevel=value=>{
    if(!ringbackGain||audioContext.state==="closed")return;
    ringbackGain.gain.cancelScheduledValues(audioContext.currentTime);
    ringbackGain.gain.setTargetAtTime(value,audioContext.currentTime,0.035);
   };
   setLevel(0.22);
   ringbackOffTimer=setTimeout(()=>{
    ringbackOffTimer=null;
    setLevel(0);
   },2000);
   ringbackTimer=setInterval(()=>{
    setLevel(0.22);
    ringbackOffTimer=setTimeout(()=>{
     ringbackOffTimer=null;
     setLevel(0);
    },2000);
   },6000);
   resumePromise.catch(error=>console.warn("APES ringback AudioContext resume:",error));
   console.info("APES outgoing ringback started; AudioContext:",audioContext.state);
   return true;
  }catch(error){
   console.warn("APES outgoing ringback failed:",error);
   stopRingback();
   return false;
  }
 }
 return {start,stop,unlock,startRingback,stopRingback,getStatus:()=>({audioContextState:context?.state||"not-created",playing:!!source,ringbackPlaying:ringbackOscillators.length>0,roundsPlayed,maxRounds:MAX_ROUNDS,lastError})};
})();
const showCallSystemNotification=async(payload,c)=>{
 if(!("Notification" in window)||Notification.permission!=="granted"||!("serviceWorker" in navigator))return false;
 try{
  await navigator.serviceWorker.register(new URL("./sw.js",document.baseURI),{scope:"./"});
  const registration=await navigator.serviceWorker.ready;
  const target=new URL("messenger.html",document.baseURI);
  target.searchParams.set("conversation",c.id);
  target.searchParams.set("incomingCall",payload.callId);
  await registration.showNotification("สายเรียกเข้า APES",{
   body:payload.kind==="video"?"มีสายวิดีโอเรียกเข้าจากสมาชิก APES":"มีสายเสียงเรียกเข้าจากสมาชิก APES",
   icon:new URL("assets/apes-app-icon.svg",document.baseURI).href,
   badge:new URL("assets/apes-favicon.svg",document.baseURI).href,
   tag:"apes-call-"+payload.callId,
   renotify:false,
   requireInteraction:true,
   vibrate:[300,120,300,120,600],
   actions:[{action:"accept",title:"รับสาย"},{action:"reject",title:"ปฏิเสธ"}],
   silent:false,
   data:{url:target.href,type:"incoming_call"}
  });
  return true;
 }catch(error){
  console.warn("APES system incoming call notification:",error);
  return false;
 }
};
const callState={channel:null,pc:null,local:null,remote:null,callId:null,role:null,kind:null,conversationId:null,otherId:null,pendingIce:[],muted:false,cameraOff:false,accepted:false,timer:null,durationTimer:null,connectedAt:null};
const callSetPeerAvatar=person=>{
 const node=$("apesCallAvatar");
 if(!node)return;
 const name=String(person?.display_name||"สมาชิก APES").trim()||"สมาชิก APES";
 node.hidden=false;
 node.replaceChildren();
 const rawUrl=typeof person?.avatar_url==="string"?person.avatar_url.trim():"";
 let photoUrl="";
 if(rawUrl){
  try{const parsed=new URL(rawUrl,location.href);if(parsed.protocol==="https:")photoUrl=parsed.href}catch(error){}
 }
 if(photoUrl){
  const image=document.createElement("img");
  image.alt="";
  image.decoding="async";
  image.referrerPolicy="no-referrer";
  image.addEventListener("error",()=>{node.replaceChildren(document.createTextNode(initials(name)));node.classList.remove("has-photo")},{once:true});
  image.src=photoUrl;
  node.append(image);
  node.classList.add("has-photo");
 }else{
  node.textContent=initials(name);
  node.classList.remove("has-photo");
 }
 node.setAttribute("role","img");
 node.setAttribute("aria-label","รูปโปรไฟล์ "+name);
};
const stopNativeRingtone=()=>{const id=callState.callId;if(!id||!window.ApesNative?.stopIncomingRingtone)return;try{window.ApesNative.stopIncomingRingtone(id)}catch(error){console.warn("APES native ringtone stop:",error)}};
let callSessionsChannel=null;
let incomingCallRecoveryBusy=false;
const callTopic=id=>"apes-call:"+id;
const callSend=async(event,payload={})=>{
 if(!callState.channel)throw new Error("ช่องสัญญาณการโทรยังไม่พร้อม");
 const result=await callState.channel.send({type:"broadcast",event,payload:{...payload,callId:callState.callId,from:state.user.id}});
 if(result!=="ok")throw new Error("ส่งสัญญาณการโทรไม่สำเร็จ");
};
const callSetMode=mode=>{
 const dialog=$("apesCallDialog");
 dialog.dataset.callState=mode;
 dialog.dataset.callKind=callState.kind==="video"?"video":"audio";
};
const callVisible=()=>{ $("apesCallDialog").hidden=false; };
const callStatus=value=>{$("apesCallStatus").textContent=value;};
const callDurationLabel=()=>{
 const elapsed=Math.max(0,Math.floor((Date.now()-(callState.connectedAt||Date.now()))/1000));
 const hours=Math.floor(elapsed/3600),minutes=Math.floor((elapsed%3600)/60),seconds=elapsed%60;
 return hours>0?[hours,minutes,seconds].map(value=>String(value).padStart(2,"0")).join(":"):[minutes,seconds].map(value=>String(value).padStart(2,"0")).join(":");
};
const callUpdateDuration=()=>{
 if(!callState.connectedAt)return;
 const connected=callState.pc?.connectionState==="connected";
 callStatus((connected?"กำลังสนทนา · ":"สัญญาณขาดหาย · ")+callDurationLabel());
};
const callStartDuration=()=>{
 if(!callState.connectedAt)callState.connectedAt=Date.now();
 callSetMode("connected");callUpdateDuration();
 if(!callState.durationTimer)callState.durationTimer=setInterval(callUpdateDuration,1000);
};
const callSetupMedia=async(kind)=>{
 const constraints=kind==="video"?{audio:true,video:{facingMode:"user",width:{ideal:640},height:{ideal:480}}}:{audio:true,video:false};
 return navigator.mediaDevices.getUserMedia(constraints);
};
const callAttachLocal=stream=>{
 $("apesLocalVideo").srcObject=stream;
 $("apesLocalVideo").style.display=callState.kind==="video"?"block":"none";
 $("apesCallCamera").hidden=callState.kind!=="video";
};
const callBuildPeer=()=>{
 const pc=new RTCPeerConnection({iceServers:[{urls:["stun:stun.l.google.com:19302","stun:stun1.l.google.com:19302"]}]});
 callState.pc=pc;
 callState.remote=new MediaStream();
 $("apesRemoteVideo").srcObject=callState.remote;
 $("apesRemoteVideo").style.display=callState.kind==="video"?"block":"none";
 callSetPeerAvatar(profile(callState.otherId));
 callState.local.getTracks().forEach(track=>pc.addTrack(track,callState.local));
 pc.ontrack=event=>{
  const incoming=event.streams[0]?.getTracks?.()||[event.track].filter(Boolean);
  incoming.forEach(track=>{if(track&&!callState.remote.getTracks().some(t=>t.id===track.id))callState.remote.addTrack(track)});
  if(callState.remote.getVideoTracks().some(track=>track.readyState==="live"))$("apesCallAvatar").hidden=true;
  $("apesRemoteVideo").play?.().catch(()=>{});
 };
 pc.onicecandidate=event=>{if(event.candidate)callSend("ice",{candidate:event.candidate.toJSON()}).catch(showError)};
 pc.onconnectionstatechange=()=>{
  if(pc.connectionState==="connected"){
   callStartDuration();
  }else if(pc.connectionState==="disconnected"){
   callSetMode("reconnecting");
   if(callState.connectedAt)callUpdateDuration();else callStatus("สัญญาณขาดหาย — กำลังเชื่อมต่อใหม่...");
  }else if(pc.connectionState==="failed"){
   callSetMode("reconnecting");callStatus("การเชื่อมต่อขัดข้อง");
   toast("เชื่อมต่อสายไม่ได้ เครือข่ายอาจต้องใช้ TURN server");
  }else if(pc.connectionState==="closed"&&!callState.callId){
   callStatus("สิ้นสุดการโทร");
  }
 };
 return pc;
};
const callFlushIce=async()=>{if(!callState.pc?.remoteDescription)return;for(const candidate of callState.pendingIce.splice(0)){try{await callState.pc.addIceCandidate(candidate)}catch(error){console.warn("ICE candidate:",error)}}};
const callEnd=async(notify=true,finishEvent="end")=>{
 apesRingtone.stop();apesRingtone.stopRingback();stopNativeRingtone();
 callChannelReady=false;
 if(callState.timer)clearTimeout(callState.timer);
 if(callState.durationTimer)clearInterval(callState.durationTimer);
 if(notify&&callState.callId)window.apesCallPush?.finish?.(callState.callId,finishEvent);
 if(notify&&callState.channel&&callState.callId){try{await callSend("end")}catch(error){}}
 if(callState.pc){callState.pc.ontrack=null;callState.pc.close()}
 callState.local?.getTracks().forEach(t=>t.stop());
 if(callState.channel)await db.removeChannel(callState.channel);
 Object.assign(callState,{channel:null,pc:null,local:null,remote:null,callId:null,role:null,kind:null,conversationId:null,otherId:null,pendingIce:[],muted:false,cameraOff:false,accepted:false,timer:null,durationTimer:null,connectedAt:null});
 $("apesRemoteVideo").srcObject=null;$("apesLocalVideo").srcObject=null;
 $("apesCallDialog").hidden=true;delete $("apesCallDialog").dataset.callState;delete $("apesCallDialog").dataset.callKind;
 callStatus("กำลังเชื่อมต่อ...");
 $("apesCallAccept").hidden=true;$("apesCallDecline").hidden=true;$("apesCallSound").hidden=true;$("apesCallHangup").hidden=false;$("apesCallSound").disabled=false;$("apesCallMute").hidden=false;$("apesCallCamera").hidden=false;
 setCallButtonLabel("apesCallMute","ปิดไมค์");setCallButtonLabel("apesCallCamera","ปิดกล้อง");$("apesCallMute").setAttribute("aria-pressed","false");$("apesCallCamera").setAttribute("aria-pressed","false");
 $("voiceCallButton").disabled=false;$("videoCallButton").disabled=false;
 const selected=state.selected;
 if(selected?.conversation_type==="direct"&&selected.request_status==="accepted")setTimeout(()=>callWatchConversation(selected),250);
};
const callJoin=async(conversationId,handler)=>{
 const channel=db.channel(callTopic(conversationId),{config:{private:true,broadcast:{ack:true,self:false}}});
 ["invite","accept","reject","offer","answer","ice","end"].forEach(event=>channel.on("broadcast",{event},({payload})=>handler(event,payload||{})));
 await new Promise((resolve,reject)=>channel.subscribe(status=>{if(status==="SUBSCRIBED")resolve();if(status==="CHANNEL_ERROR"||status==="TIMED_OUT")reject(new Error("เชื่อมต่อระบบโทรไม่สำเร็จ"))}));
 return channel;
};
const callCreateOffer=async()=>{
 const pc=callBuildPeer();const offer=await pc.createOffer();await pc.setLocalDescription(offer);
 await callSend("offer",{description:pc.localDescription.toJSON()});callStatus("กำลังเรียก...");
};
const callStart=async(kind)=>{
 if(callState.callId){toast("มีสายกำลังใช้งานอยู่ กรุณาวางสายก่อน");return}
 const c=state.selected;
 if(!c||c.conversation_type!=="direct"||c.request_status!=="accepted"){toast("การโทรใช้ได้เฉพาะแชทส่วนตัวที่ยอมรับแล้ว");return}
 if(!navigator.mediaDevices?.getUserMedia||!window.RTCPeerConnection){toast("อุปกรณ์หรือเบราว์เซอร์นี้ไม่รองรับการโทร");return}
 const other=c.members.find(m=>m.user_id!==state.user.id);if(!other){toast("ไม่พบสมาชิกปลายทาง");return}
 $("voiceCallButton").disabled=true;$("videoCallButton").disabled=true;
 // Start the audible ringback immediately from the user tap, before async media setup.
 apesRingtone.startRingback();
 try{
  callState.callId=crypto.randomUUID();callState.role="caller";callState.kind=kind;callState.conversationId=c.id;callState.otherId=other.user_id;callState.accepted=false;
  callSetMode("outgoing");
  callState.local=await callSetupMedia(kind);callAttachLocal(callState.local);
  const peer=profile(other.user_id);$("apesCallTitle").textContent=peer.display_name||conversationName(c);callSetPeerAvatar(peer);callVisible();callStatus("กำลังเรียก...");
  if(callState.channel){await db.removeChannel(callState.channel);callState.channel=null;}
  callState.channel=await callJoin(c.id,async(event,p)=>{
   if(p.callId!==callState.callId||p.from===state.user.id)return;
   if(event==="accept"&&callState.role==="caller"){callState.accepted=true;apesRingtone.stopRingback();if(callState.timer)clearTimeout(callState.timer);callSetMode("connecting");callStatus("ปลายทางรับสายแล้ว — กำลังเชื่อมต่อ...");await callCreateOffer()}
   if(event==="reject"||event==="end"){toast(event==="reject"?"อีกฝ่ายปฏิเสธสาย":"การโทรสิ้นสุดแล้ว");await callEnd(false)}
   if(event==="answer"&&callState.role==="caller"&&callState.pc){await callState.pc.setRemoteDescription(p.description);await callFlushIce();callStatus("กำลังเชื่อมต่อ...")}
   if(event==="ice"&&callState.pc&&p.candidate){const candidate=new RTCIceCandidate(p.candidate);if(callState.pc.remoteDescription)await callState.pc.addIceCandidate(candidate);else callState.pendingIce.push(candidate)}
  });
  try{
   const pushResult=await window.apesCallPush?.start?.({conversationId:c.id,callId:callState.callId,kind});
   if(pushResult&&Number.isFinite(Number(pushResult.devices))){
    const webDevices=Number(pushResult.webPushDevices)||0;
    const nativeDevices=Number(pushResult.fcmDevices)||0;
    const totalDevices=webDevices+nativeDevices;
    const totalDelivered=(Number(pushResult.webPushDelivered)||0)+(Number(pushResult.fcmDelivered)||0);
    if(!pushResult.pushConfigured){callStatus("กำลังเรียก — ระบบแจ้งเตือนยังไม่พร้อม");}
    else if(totalDevices===0){callStatus("กำลังเรียก — ปลายทางยังไม่มีอุปกรณ์ลงทะเบียนรับแจ้งเตือน");}
    else if(totalDelivered===0){callStatus("กำลังเรียก — ส่งแจ้งเตือนไปยังอุปกรณ์ไม่สำเร็จ");}
    else if(totalDelivered<totalDevices){callStatus("กำลังเรียก — ส่งคำขอแจ้งเตือนแล้ว "+totalDelivered+"/"+totalDevices+" อุปกรณ์");}
    else{callStatus("กำลังเรียก — ส่งคำขอแจ้งเตือนไปยัง "+totalDelivered+" อุปกรณ์แล้ว");}
   }
  }catch(pushError){console.warn("APES background call notification unavailable:",pushError);callStatus("กำลังเรียก — แจ้งเตือนเบื้องหลังขัดข้อง");}
  await callSend("invite",{kind,displayName:profile(state.user.id).display_name});
  callState.timer=setTimeout(()=>{if(callState.role==="caller"&&!callState.accepted){toast("ไม่มีผู้รับสาย");callEnd(true,"expire")}},90000);
 }catch(error){await callEnd(false);showError(error,"เริ่มโทรไม่สำเร็จ ตรวจสอบสิทธิ์ไมโครโฟน/กล้อง")}
};
const callAccept=async()=>{
 apesRingtone.stop();stopNativeRingtone();
 $("apesCallSound").hidden=true;$("apesCallSound").disabled=false;
 try{
  $("apesCallAccept").disabled=true;callState.local=await callSetupMedia(callState.kind);callAttachLocal(callState.local);
  $("apesCallAccept").hidden=true;$("apesCallDecline").hidden=true;$("apesCallMute").hidden=false;$("apesCallHangup").hidden=false;
  callState.accepted=true;callSetMode("connecting");callStatus("กำลังเชื่อมต่อ...");
  await window.apesCallPush?.finish?.(callState.callId,"accept");
  await callSend("accept");callStatus("กำลังเชื่อมต่อ...");
 }catch(error){showError(error,"ไม่สามารถเปิดไมโครโฟนหรือกล้องได้");await callEnd(true)}
 finally{$("apesCallAccept").disabled=false}
};
const callDecline=async()=>{apesRingtone.stop();stopNativeRingtone();try{await callSend("reject")}catch(error){}await window.apesCallPush?.finish?.(callState.callId,"reject");await callEnd(false)};
$("voiceCallButton").addEventListener("click",()=>callStart("audio"));
$("videoCallButton").addEventListener("click",()=>callStart("video"));
$("apesCallSound").addEventListener("click",async()=>{
 const button=$("apesCallSound");
 button.disabled=true;button.textContent="กำลังเปิดเสียง...";
 try{
  const started=await apesRingtone.start();
  if(started){button.hidden=true;callStatus(callState.kind==="video"?"สายวิดีโอเข้า":"สายเสียงเข้า");}
  else{button.hidden=false;button.textContent="🔊 เปิดเสียงเมโลดี APES";callStatus("ยังเปิดเสียงไม่ได้ กรุณาตรวจระดับเสียงหรือโหมดเงียบ");}
 }finally{button.disabled=false}
});
$("apesCallAccept").addEventListener("click",callAccept);
$("apesCallDecline").addEventListener("click",callDecline);
$("apesCallHangup").addEventListener("click",()=>callEnd(true));
$("apesCallClose").addEventListener("click",()=>callEnd(true));
$("apesCallMute").addEventListener("click",()=>{
 callState.muted=!callState.muted;callState.local?.getAudioTracks().forEach(t=>t.enabled=!callState.muted);
 setCallButtonLabel("apesCallMute",callState.muted?"เปิดไมค์":"ปิดไมค์");$("apesCallMute").setAttribute("aria-pressed",String(callState.muted));
});
$("apesCallCamera").addEventListener("click",()=>{
 callState.cameraOff=!callState.cameraOff;callState.local?.getVideoTracks().forEach(t=>t.enabled=!callState.cameraOff);
 setCallButtonLabel("apesCallCamera",callState.cameraOff?"เปิดกล้อง":"ปิดกล้อง");$("apesCallCamera").setAttribute("aria-pressed",String(callState.cameraOff));
});
let callWatchPromise=null;
let callChannelReady=false;
let callActionConsumed=false;
const consumeCallAction=()=>{
 if(callActionConsumed||!callChannelReady||callState.role!=="callee"||!callState.callId)return;
 const params=new URLSearchParams(location.search);
 const action=params.get("callAction");
 if(action!=="accept"&&action!=="reject")return;
 callActionConsumed=true;
 const cleanUrl=new URL(location.href);
 cleanUrl.searchParams.delete("callAction");
 history.replaceState(history.state,"",cleanUrl.href);
 Promise.resolve().then(()=>{
  if(!callState.callId)return;
  return action==="accept"?callAccept():callDecline();
 }).catch(error=>console.warn("APES notification call action:",error));
};
const callShowIncoming=async(payload,c)=>{
 if(!payload?.callId)return false;
 if(callState.callId&&callState.callId!==payload.callId)return false;
 if(!callState.callId){
  callState.callId=payload.callId;callState.role="callee";callState.kind=payload.kind==="video"?"video":"audio";callState.conversationId=c.id;callState.otherId=payload.from;callState.accepted=false;
  callActionConsumed=false;
 }
 const peer=profile(callState.otherId);$("apesCallTitle").textContent=peer.display_name||conversationName(c);callSetPeerAvatar(peer);
 $("apesCallAccept").disabled=!callChannelReady;$("apesCallAccept").hidden=false;
 $("apesCallDecline").disabled=false;$("apesCallDecline").hidden=false;
 $("apesCallHangup").hidden=true;$("apesCallMute").hidden=true;$("apesCallCamera").hidden=true;
 callSetMode("incoming");callVisible();callStatus(callState.kind==="video"?"สายวิดีโอเข้า":"สายเสียงเข้า");

 // Always expose a direct user-gesture fallback. Previously this button stayed hidden
 // when the page was backgrounded at the instant the incoming call was recovered.
 const action=new URLSearchParams(location.search).get("callAction");
 const soundButton=$("apesCallSound");
 if(action==="accept"||action==="reject"){
  soundButton.hidden=true;
 }else{
  soundButton.hidden=false;
  soundButton.disabled=false;
  soundButton.textContent="🔊 เปิดเสียงเมโลดี APES";
  if(document.visibilityState==="visible"){
   retryIncomingRingtone().catch(error=>console.warn("APES ringtone retry:",error));
  }else{
   callStatus("มีสายเข้า — เปิดหน้า APES เพื่อให้เล่นเสียงเรียกเข้า");
  }
 }
 return true;
};
let incomingRingtonePromise=null;
const retryIncomingRingtone=async()=>{
 const callId=callState.callId;
 if(!callId||callState.role!=="callee"||callState.accepted)return false;
 if(incomingRingtonePromise)return incomingRingtonePromise;
 const button=$("apesCallSound");
 button.hidden=false;
 if(document.visibilityState!=="visible"){
  button.disabled=false;button.textContent="🔊 เปิดเสียงเมโลดี APES";
  return false;
 }
 button.disabled=true;button.textContent="กำลังเปิดเสียง...";
 const run=(async()=>{
  const started=await apesRingtone.start();
  if(callState.callId!==callId||callState.accepted)return started;
  button.disabled=false;
  if(started){
   button.hidden=true;
   callStatus(callState.kind==="video"?"สายวิดีโอเข้า":"สายเสียงเข้า");
  }else{
   button.hidden=false;
   button.textContent="🔊 เปิดเสียงเมโลดี APES";
   callStatus("มีสายเข้า — แตะปุ่มเปิดเสียงเมโลดี APES");
  }
  return started;
 })();
 incomingRingtonePromise=run;
 try{return await run}
 finally{if(incomingRingtonePromise===run)incomingRingtonePromise=null}
};
document.addEventListener("visibilitychange",()=>{
 if(document.visibilityState==="visible"&&callState.role==="callee"&&callState.callId&&!callState.accepted){
  retryIncomingRingtone().catch(error=>console.warn("APES ringtone visibility retry:",error));
 }
});
window.addEventListener("pageshow",()=>{
 if(callState.role==="callee"&&callState.callId&&!callState.accepted){
  retryIncomingRingtone().catch(error=>console.warn("APES ringtone pageshow retry:",error));
 }
});
const callWatchConversation=async(c,recoveredCall=null)=>{
 if(callWatchPromise)return callWatchPromise;
 const run=(async()=>{
  if(!c||c.conversation_type!=="direct"||c.request_status!=="accepted")return;
  try{
   // Recover the exact push call and show the dialog before waiting for Realtime.
   const incomingCallHint=new URLSearchParams(location.search).get("incomingCall");
   const pendingCall=recoveredCall||await window.apesCallPush?.incoming?.(c.id,incomingCallHint||undefined);
   if(pendingCall&&(!callState.callId||callState.callId===pendingCall.callId)){
    await callShowIncoming(pendingCall,c);
   }else if(incomingCallHint&&!callState.callId){
    callStatus("ไม่พบสายนี้แล้ว — สายอาจหมดเวลาหรือผู้โทรยกเลิก");
    $("apesCallAccept").hidden=true;$("apesCallDecline").hidden=true;
   }
   if(pendingCall&&incomingCallHint===pendingCall.callId){
    const cleanUrl=new URL(location.href);
    cleanUrl.searchParams.delete("incomingCall");
    history.replaceState(history.state,"",cleanUrl.href);
   }

   const old=callState.channel;
   callChannelReady=false;
   if(old)await db.removeChannel(old);
   callState.channel=await callJoin(c.id,async(event,p)=>{
    if(p.from===state.user.id)return;
    if(event==="invite"&&!callState.callId){
     await callShowIncoming(p,c);
    }else if(p.callId===callState.callId){
     if(event==="offer"&&callState.role==="callee"){
      callState.pc=callBuildPeer();await callState.pc.setRemoteDescription(p.description);await callFlushIce();
      const answer=await callState.pc.createAnswer();await callState.pc.setLocalDescription(answer);await callSend("answer",{description:callState.pc.localDescription.toJSON()});
     }
     if(event==="ice"&&callState.pc&&p.candidate){const candidate=new RTCIceCandidate(p.candidate);if(callState.pc.remoteDescription)await callState.pc.addIceCandidate(candidate);else callState.pendingIce.push(candidate)}
     if(event==="reject"||event==="end"){toast("การโทรสิ้นสุดแล้ว");await callEnd(false)}
    }
   });
   callChannelReady=true;
   if(callState.role==="callee"&&callState.callId){
    $("apesCallAccept").disabled=false;
    $("apesCallDecline").disabled=false;
    callStatus(callState.kind==="video"?"สายวิดีโอเข้า":"สายเสียงเข้า");
    consumeCallAction();
   }
  }catch(error){
   console.warn("Call listener unavailable:",error);
   if(callState.role==="callee"&&callState.callId){
    $("apesCallAccept").disabled=true;
    $("apesCallDecline").disabled=false;
    callStatus("มีสายเข้า แต่เชื่อมช่องรับสายไม่ได้ — กดปฏิเสธหรือรอให้ผู้โทรลองใหม่");
   }
  }
 })();
 callWatchPromise=run;
 try{return await run}
 finally{if(callWatchPromise===run)callWatchPromise=null}
};
const previousOpenConversation=openConversation;
openConversation=async id=>{
 await previousOpenConversation(id);
 const c=state.selected;
 if(!c)return;
 // Never replace a live call's signaling channel when the user switches chats.
 if(callState.callId){
  $("voiceCallButton").disabled=true;$("videoCallButton").disabled=true;
  return;
 }
 if(c.conversation_type==="direct"&&c.request_status==="accepted"){
  $("voiceCallButton").disabled=false;$("videoCallButton").disabled=false;
  await callWatchConversation(c);
 }else{
  $("voiceCallButton").disabled=true;$("videoCallButton").disabled=true;
 }
};

const recoverIncomingCallSession=async()=>{
 if(incomingCallRecoveryBusy||callState.callId||!state.user)return;
 incomingCallRecoveryBusy=true;
 try{
  const pending=await window.apesCallPush?.incoming?.();
  if(!pending||callState.callId)return;
  const c=state.conversations.find(item=>item.id===pending.conversationId&&item.conversation_type==="direct"&&item.request_status==="accepted");
  if(c)await callWatchConversation(c,pending);
 }catch(error){console.warn("APES incoming call recovery:",error)}
 finally{incomingCallRecoveryBusy=false}
};

const watchIncomingCallSessions=()=>{
 if(!state.user||callSessionsChannel)return;
 callSessionsChannel=db.channel("apes-incoming-calls:"+state.user.id)
  .on("postgres_changes",{
   event:"INSERT",schema:"public",table:"apes_call_sessions",
   filter:"callee_id=eq."+state.user.id
  },async payload=>{
   const row=payload.new||{};
   if(row.status!=="ringing"||!row.call_id||callState.callId||incomingCallRecoveryBusy)return;
   if(row.expires_at&&new Date(row.expires_at).getTime()<=Date.now())return;
   const c=state.conversations.find(item=>item.id===row.conversation_id&&item.conversation_type==="direct"&&item.request_status==="accepted");
   if(!c)return;
   incomingCallRecoveryBusy=true;
   try{await callWatchConversation(c)}catch(error){console.warn("APES live incoming call:",error)}
   finally{incomingCallRecoveryBusy=false}
  })
  .subscribe(status=>{
   if(status==="CHANNEL_ERROR"||status==="TIMED_OUT")console.warn("APES incoming-call realtime status:",status);
   if(status==="SUBSCRIBED")recoverIncomingCallSession();
  });
};

const previousLoadConversations=loadConversations;
loadConversations=async()=>{
 await previousLoadConversations();
 if(state.user)watchIncomingCallSessions();
};

boot().catch(error=>showError(error,"เริ่มต้น APES Messenger ไม่สำเร็จ"));
})();