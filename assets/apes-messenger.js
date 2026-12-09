(() => {
"use strict";
const SUPABASE_URL="https://kjnhcsyknsmaxvhylzup.supabase.co";
const SUPABASE_KEY="sb_publishable_ivNMNX9_Sl-wrBONFbvE_Q_linepRyq";
const db=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
const $=id=>document.getElementById(id);
const state={user:null,friends:[],conversations:[],selected:null,messages:[],profiles:new Map(),members:new Map(),channel:null,replyTo:null,toastTimer:null};
const toast=message=>{const n=$("messengerToast");n.textContent=message;n.classList.add("show");clearTimeout(state.toastTimer);state.toastTimer=setTimeout(()=>n.classList.remove("show"),2600)};
const initials=name=>(String(name||"A").trim().split(/\s+/).slice(0,2).map(x=>x[0]).join("")||"A").toUpperCase();
const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const timeLabel=value=>{const d=new Date(value);if(!Number.isFinite(d.getTime()))return"";return d.toLocaleTimeString("th-TH",{hour:"2-digit",minute:"2-digit"})};
const shortTime=value=>{const d=new Date(value),now=new Date();if(d.toDateString()===now.toDateString())return timeLabel(value);return d.toLocaleDateString("th-TH",{day:"numeric",month:"short"})};
const profile=id=>state.profiles.get(id)||{id,display_name:"สมาชิก APES",avatar_url:null};
function notifyParentActiveChat(conversation,p){
 try{
  if(window.parent&&window.parent!==window)window.parent.postMessage({
   type:"apes-messenger-active-chat",conversationId:conversation.id,
   displayName:p?.display_name||conversation.title||"กลุ่ม APES",
   avatarUrl:conversation.conversation_type==="direct"?(p?.avatar_url||null):null,
   isGroup:conversation.conversation_type==="group"
  },location.origin);
 }catch(error){console.warn("Could not notify APES dock",error)}
}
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
 const {data,error}=await db.auth.getUser();
 if(error||!data.user){location.href="login.html?next=messenger.html";return}
 state.user=data.user;
 const {error:syncError}=await db.rpc("apes_sync_friend_message_requests");
 if(syncError)console.warn("Friend message request sync:",syncError);
 await loadFriends();
 renderFriendDirectory();
 await loadConversations();
 subscribeMemberships();
 const requestedConversation=new URLSearchParams(location.search).get("conversation");
 if(requestedConversation){await openConversation(requestedConversation);history.replaceState(null,"","messenger.html");}
 const acceptButton=$("acceptMessageRequest"),declineButton=$("declineMessageRequest");
 acceptButton.addEventListener("click",acceptMessageRequest);
 declineButton.addEventListener("click",declineMessageRequest);
 $("newChatToggle").addEventListener("click",()=>togglePanel("newChatPanel"));
 $("newGroupToggle").addEventListener("click",()=>togglePanel("newGroupPanel"));
 $("emptyNewChat").addEventListener("click",()=>togglePanel("newChatPanel"));
 $("friendSearch").addEventListener("input",e=>renderFriendSearch(e.target.value,false));
 $("groupFriendSearch").addEventListener("input",e=>renderFriendSearch(e.target.value,true));
 $("conversationSearch").addEventListener("input",renderConversations);
 $("friendDirectorySearch").addEventListener("input",renderFriendDirectory);
 $("createGroupButton").addEventListener("click",createGroup);
 $("messageForm").addEventListener("submit",sendMessage);
 $("mobileBack").addEventListener("click",()=>{$("messengerLayout")?.classList.remove("chat-open");document.querySelector(".messenger-layout").classList.remove("chat-open")});
 $("cancelReply").addEventListener("click",clearReply);
}
async function loadFriends(){
 const {data:rows,error}=await db.from("profile_friendships").select("user_low,user_high").eq("status","accepted").or("user_low.eq."+state.user.id+",user_high.eq."+state.user.id);
 if(error){showError(error,"โหลดรายชื่อเพื่อนไม่สำเร็จ");return}
 const ids=[...new Set((rows||[]).map(r=>r.user_low===state.user.id?r.user_high:r.user_low))];
 if(!ids.length){state.friends=[];return}
 const {data:people,error:profileError}=await db.from("profiles").select("id,display_name,username,avatar_url").in("id",ids).order("display_name");
 if(profileError){showError(profileError);return}
 state.friends=people||[];state.friends.forEach(p=>state.profiles.set(p.id,p));
}
async function loadConversations(){
 $("conversationList").innerHTML='<div class="messenger-loading">กำลังโหลดบทสนทนา...</div>';
 const {data:myRows,error}=await db.from("apes_conversation_members").select("conversation_id,user_id,last_read_at,is_pinned,is_muted,member_role").eq("user_id",state.user.id);
 if(error){showError(error,"ไม่สามารถโหลดข้อความได้");$("conversationList").innerHTML='<div class="messenger-loading">โหลดไม่สำเร็จ กรุณารีเฟรช</div>';return}
 const ids=(myRows||[]).map(x=>x.conversation_id);
 if(!ids.length){state.conversations=[];state.members.clear();renderConversations();return}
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
 renderConversations();
 renderMessageRequests();
}
function renderFriendDirectory(){
 const q=$("friendDirectorySearch").value.trim().toLowerCase();
 const rows=state.friends.filter(p=>(p.display_name||"").toLowerCase().includes(q)||(p.username||"").toLowerCase().includes(q));
 $("friendDirectoryCount").textContent=String(state.friends.length);
 const box=$("friendDirectory");
 if(!rows.length){box.innerHTML='<div class="messenger-loading">'+(state.friends.length?"ไม่พบเพื่อนที่ค้นหา":"เมื่อคุณยืนยันเป็นเพื่อนกับสมาชิก รายชื่อจะแสดงที่นี่อัตโนมัติ")+'</div>';return}
 box.innerHTML=rows.slice(0,60).map(p=>'<button type="button" class="conversation-item friend-directory-item" data-directory-friend="'+p.id+'">'+avatarMarkup(p,"conversation-avatar")+'<span class="conversation-info"><span class="conversation-info-top"><b>'+esc(p.display_name||"สมาชิก APES")+'</b></span><span class="conversation-preview">@'+esc(p.username||"member")+'</span></span><span class="friend-directory-arrow">›</span></button>').join("");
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
  return '<button type="button" class="conversation-item '+(state.selected?.id===c.id?"active":"")+'" data-conversation="'+c.id+'">'+conversationAvatar(c)+'<span class="conversation-info"><span class="conversation-info-top"><b>'+esc(conversationName(c))+'</b><time>'+shortTime(last?.created_at||c.created_at)+'</time></span><span class="conversation-preview"><span>'+esc(preview)+'</span>'+(unread?'<i class="unread-badge">ใหม่</i>':"")+'</span></span></button>'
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
 box.innerHTML=rows.map(c=>{const other=c.members.find(m=>m.user_id!==state.user.id);const p=other?profile(other.user_id):profile(state.user.id);const last=c.lastMessage;return '<button type="button" class="conversation-item request-item" data-request-conversation="'+c.id+'">'+avatarMarkup(p,"conversation-avatar")+'<span class="conversation-info"><span class="conversation-info-top"><b>'+esc(p.display_name||"สมาชิก APES")+'</b><time>'+shortTime(last?.created_at||c.created_at)+'</time></span><span class="conversation-preview">'+esc(last?.body||"ส่งคำขอข้อความ")+'</span></span></button>'}).join("");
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
 box.innerHTML=list.map(p=>'<button type="button" class="friend-result" data-friend="'+p.id+'">'+avatarMarkup(p)+'<span><b>'+esc(p.display_name||"สมาชิก APES")+'</b><small>@'+esc(p.username||"member")+'</small></span><span class="friend-add">'+(forGroup?(selectedGroup.has(p.id)?"✓":"＋"):"›")+'</span></button>').join("");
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
async function openConversation(id){
 let c=state.conversations.find(x=>x.id===id);if(!c)return;
 // If this pending DM is now between accepted friends, promote it in the database
 // before rendering request controls. This also repairs conversations created earlier.
 if(c.conversation_type==="direct"&&c.request_status==="pending"){
  const otherMember=(c.members||[]).find(m=>m.user_id!==state.user.id);
  if(otherMember&&state.friends.some(p=>p.id===otherMember.user_id)){
   const {error:syncError}=await db.rpc("apes_sync_friend_message_requests");
   if(syncError)console.warn("Friend conversation promotion:",syncError);
   await loadConversations();
   c=state.conversations.find(x=>x.id===id)||c;
  }
 }
 state.selected=c;state.requesterHasSent=false;document.querySelector(".messenger-layout").classList.add("chat-open");
 $("chatEmpty").hidden=true;$("chatActive").hidden=false;
 $("chatTitle").textContent=conversationName(c);
 const other=c.members.filter(m=>m.user_id!==state.user.id);
 const otherUserId=other[0]?.user_id;
 const isFriend=c.conversation_type==="direct"&&!!otherUserId&&state.friends.some(p=>p.id===otherUserId);
 const isPending=c.conversation_type==="direct"&&c.request_status==="pending"&&!isFriend;
 const isIncoming=isPending&&c.requester_id!==state.user.id;
 $("chatSubtitle").textContent=c.conversation_type==="group"?(c.members.length+" สมาชิก"):isIncoming?"คำขอข้อความจากสมาชิกที่ยังไม่ใช่เพื่อน":isPending?"ส่งคำขอแล้ว · รอการตอบรับ":"แชทส่วนตัว";
 $("messageRequestBanner").hidden=!isPending;
 $("messageRequestActions").hidden=!isIncoming;
 $("messageRequestBanner").textContent=isIncoming?"บุคคลนี้ยังไม่ใช่เพื่อนของคุณ หากยอมรับคำขอ คุณจะสามารถสนทนากันได้ตามปกติ":isPending?"คำขอข้อความของคุณกำลังรอการตอบรับ":"";
 $("messageRequestBanner").classList.toggle("incoming",isIncoming);
 $("messageForm").hidden=isIncoming||(c.request_status==="declined");
 $("messageForm").classList.toggle("composer-request-waiting",isPending&&!isIncoming);
 $("messageInput").disabled=isIncoming||(isPending&&state.requesterHasSent);
 $("sendMessageButton").disabled=isIncoming||(isPending&&state.requesterHasSent);
 if(isIncoming){$("messageInput").placeholder="ยอมรับคำขอก่อนจึงจะตอบกลับได้";}
 else if(isPending){$("messageInput").placeholder="ส่งข้อความแรกเพื่อเริ่มคำขอ";}
 else{$("messageInput").placeholder="พิมพ์ข้อความ...";}
 if(c.conversation_type==="group"){$("chatAvatar").textContent="♧";$("chatAvatar").classList.add("group");notifyParentActiveChat(c,{display_name:c.title||"กลุ่ม APES",avatar_url:null})}
 else{const p=other[0]?profile(other[0].user_id):profile(state.user.id);$("chatAvatar").classList.remove("group");if(p.avatar_url)$("chatAvatar").innerHTML='<img src="'+esc(p.avatar_url)+'" alt="">';else $("chatAvatar").textContent=initials(p.display_name);notifyParentActiveChat(c,p)}
 clearReply();await loadMessages(id);
 state.requesterHasSent=state.messages.some(m=>m.sender_id===state.user.id);
 if(isPending&&state.requesterHasSent){$("messageInput").disabled=true;$("sendMessageButton").disabled=true;$("messageInput").placeholder="ส่งคำขอแล้ว รอผู้รับตอบรับ";}
 if(!isIncoming&&c.request_status!=="declined"){
   $("messageForm").hidden=false;
   $("messageInput").disabled=isPending&&state.requesterHasSent;
   $("sendMessageButton").disabled=isPending&&state.requesterHasSent;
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
 renderMessages();
}
function renderMessages(){
 if(!state.messages.length){$("messageList").innerHTML='<div class="messenger-loading">ส่งข้อความแรกเพื่อเริ่มต้นบทสนทนา ✨</div>';return}
 const lastMine=[...state.messages].reverse().find(m=>m.sender_id===state.user.id);
 const otherMembers=(state.selected?.members||[]).filter(m=>m.user_id!==state.user.id);
 const readByOthers=lastMine&&otherMembers.length&&otherMembers.every(m=>new Date(m.last_read_at)>=new Date(lastMine.created_at));
 $("messageList").innerHTML=state.messages.map(m=>{
  const mine=m.sender_id===state.user.id,p=profile(m.sender_id),reply=state.messages.find(x=>x.id===m.reply_to_id);
  return '<article class="message-row '+(mine?"mine":"")+'">'+(mine?"":avatarMarkup(p,"message-avatar"))+'<div class="message-content">'+(mine?"":'<div class="message-sender">'+esc(p.display_name)+'</div>')+'<div class="message-bubble">'+(reply?'<div class="message-reply">↳ '+esc(reply.body.slice(0,110))+'</div>':"")+esc(m.body)+'</div><div class="message-meta"><time>'+timeLabel(m.created_at)+'</time>'+(mine&&m.id===lastMine?.id&&readByOthers?" · อ่านแล้ว":"")+' <button type="button" class="reply-action" data-reply="'+m.id+'">ตอบกลับ</button></div></div></article>'
 }).join("");
 $("messageList").querySelectorAll("[data-reply]").forEach(btn=>btn.addEventListener("click",()=>setReply(btn.dataset.reply)));
 const area=document.querySelector(".chat-message-area");area.scrollTop=area.scrollHeight;
}
function setReply(id){const m=state.messages.find(x=>x.id===id);if(!m)return;state.replyTo=m;$("replyPreview").hidden=false;$("replyPreviewText").textContent="ตอบกลับ: "+m.body.slice(0,140);$("messageInput").focus()}
function clearReply(){state.replyTo=null;$("replyPreview").hidden=true;$("replyPreviewText").textContent=""}
async function markRead(id){
 const {error}=await db.from("apes_conversation_members").update({last_read_at:new Date().toISOString()}).eq("conversation_id",id).eq("user_id",state.user.id);
 if(error)console.warn("Could not update read receipt",error);
 const c=state.conversations.find(x=>x.id===id);if(c?.myMember)c.myMember.last_read_at=new Date().toISOString();
}
async function sendMessage(event){
 event.preventDefault();const body=$("messageInput").value.trim();if(!body||!state.selected)return;
 const button=$("sendMessageButton");button.disabled=true;
 const payload={conversation_id:state.selected.id,sender_id:state.user.id,body,reply_to_id:state.replyTo?.id||null};
 const {data,error}=await db.from("apes_messages").insert(payload).select().single();
 button.disabled=false;
 if(error){showError(error,"ส่งข้อความไม่สำเร็จ");return}
 $("messageInput").value="";clearReply();
 if(data&&!state.messages.some(m=>m.id===data.id)){state.messages.push(data);renderMessages()}
 await markRead(state.selected.id);await loadConversations();renderMessageRequests();
 if(state.selected.request_status==="pending"){state.requesterHasSent=true;$("messageInput").disabled=true;$("sendMessageButton").disabled=true;$("messageInput").placeholder="ส่งคำขอแล้ว รอผู้รับตอบรับ";}
}
function subscribeMessages(id){
 if(state.channel){db.removeChannel(state.channel);state.channel=null}
 state.channel=db.channel("apes-messenger-"+id).on("postgres_changes",{event:"*",schema:"public",table:"apes_messages",filter:"conversation_id=eq."+id},async payload=>{
  if(payload.eventType==="INSERT"&&!state.messages.some(m=>m.id===payload.new.id)){state.messages.push(payload.new);await loadMessages(id);if(payload.new.sender_id!==state.user.id)await markRead(id)}
  await loadConversations();
 }).subscribe();
}
function subscribeMemberships(){
 db.channel("apes-messenger-members-"+state.user.id).on("postgres_changes",{event:"*",schema:"public",table:"apes_conversation_members",filter:"user_id=eq."+state.user.id},()=>loadConversations()).subscribe();
}
window.addEventListener("beforeunload",()=>{if(state.channel)db.removeChannel(state.channel)});
boot().catch(error=>showError(error,"เริ่มต้น APES Messenger ไม่สำเร็จ"));
})();