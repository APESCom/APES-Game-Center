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
