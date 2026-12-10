import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "https://apescom.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-api-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};
function json(body: unknown, status=200) {
  return new Response(JSON.stringify(body), {status, headers:{...corsHeaders,"Content-Type":"application/json"}});
}
function getKey(name:string):string {
  const raw=Deno.env.get(name);
  if(!raw) throw new Error("missing_key_config");
  const value=JSON.parse(raw).default;
  if(typeof value!=="string"||!value) throw new Error("missing_default_key");
  return value;
}
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const suits=[{s:"♠",red:false},{s:"♥",red:true},{s:"♦",red:true},{s:"♣",red:false}];
const ranks=["A","2","3","4","5","6","7","8","9","10","J","Q","K"];
function randomIndex(max:number):number {
  const range=0x100000000,limit=Math.floor(range/max)*max;
  const a=new Uint32Array(1);
  do { crypto.getRandomValues(a); } while(a[0]>=limit);
  return a[0]%max;
}
function shuffledDeck() {
  const deck=suits.flatMap(s=>ranks.map(rank=>({rank,suit:s.s,red:s.red})));
  for(let i=deck.length-1;i>0;i--){const j=randomIndex(i+1);[deck[i],deck[j]]=[deck[j],deck[i]];}
  return deck;
}
async function ensureDealt(admin:any,userId:string,match:any) {
  if(match.status!=="active" || (Array.isArray(match.deck)&&match.deck.length>0)) return;
  const d=shuffledDeck();
  const result=await admin.rpc("pokdeng_test_set_deal",{
    p_user_id:userId,p_match_id:match.id,p_deck:d.slice(4),p_hand1:d.slice(0,2),p_hand2:d.slice(2,4)
  });
  if(result.error && !String(result.error.message).includes("already_dealt")) throw result.error;
}
function errorStatus(message:string) {
  if(message.includes("insufficient_green_test_coins")) return [422,"เหรียญทดลองสีเขียวไม่พอ"];
  if(message.includes("player_already_in_test_match")) return [409,"คุณอยู่ในห้องแข่งขันอื่นแล้ว"];
  if(message.includes("not_your_test_turn")) return [409,"ยังไม่ใช่ตาของคุณ"];
  if(message.includes("test_match_not_active")) return [409,"ห้องนี้ไม่ได้อยู่ระหว่างแข่งขัน"];
  if(message.includes("test_player_already_stood")) return [409,"คุณกดพอไปแล้ว"];
  if(message.includes("third_card_already_drawn")) return [409,"คุณจั่วไพ่ใบที่สามไปแล้ว"];
  return [400,message];
}

function getBangkokToday() {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(new Date());
  const value = (type: string) => Number(parts.find((part) => part.type === type)?.value || 0);
  return { year: value("year"), month: value("month"), day: value("day") };
}
function ageAtLeast35(birthDate: unknown): { allowed: boolean; reason: string } {
  if (typeof birthDate !== "string") return { allowed: false, reason: "birth_date_required" };
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthDate);
  if (!match) return { allowed: false, reason: "invalid_birth_date" };
  const year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (year < 1900 || parsed.getUTCFullYear() !== year || parsed.getUTCMonth() !== month - 1 || parsed.getUTCDate() !== day) {
    return { allowed: false, reason: "invalid_birth_date" };
  }
  const today = getBangkokToday();
  if (year > today.year || (year === today.year && (month > today.month || (month === today.month && day > today.day)))) {
    return { allowed: false, reason: "invalid_birth_date" };
  }
  let age = today.year - year;
  if (today.month < month || (today.month === month && today.day < day)) age--;
  return age >= 35 ? { allowed: true, reason: "eligible" } : { allowed: false, reason: "minimum_age_35_required" };
}
async function checkPlayerAge35(admin: any, userId: string) {
  const { data, error } = await admin.from("member_private_details")
    .select("birth_date").eq("user_id", userId).maybeSingle();
  if (error) throw error;
  return ageAtLeast35(data?.birth_date);
}

Deno.serve(async(req:Request)=>{
  if(req.method==="OPTIONS") return new Response("ok",{headers:corsHeaders});
  if(req.method!=="POST") return json({error:"method_not_allowed"},405);
  const origin=req.headers.get("origin");
  if(origin && origin!=="https://apescom.github.io") return json({error:"origin_not_allowed"},403);
  try {
    const url=Deno.env.get("SUPABASE_URL");
    const auth=req.headers.get("Authorization");
    if(!url||!auth?.startsWith("Bearer ")) return json({error:"authentication_required"},401);
    const token=auth.slice(7);
    const userClient=createClient(url,getKey("SUPABASE_PUBLISHABLE_KEYS"),{
      auth:{persistSession:false,autoRefreshToken:false},global:{headers:{Authorization:auth}}
    });
    const {data:userData,error:userError}=await userClient.auth.getUser(token);
    const user=userData?.user;
    if(userError||!user) return json({error:"invalid_session"},401);
    const admin=createClient(url,getKey("SUPABASE_SECRET_KEYS"),{auth:{persistSession:false,autoRefreshToken:false}});
    const ageCheck=await checkPlayerAge35(admin,user.id);
    if(!ageCheck.allowed) return json({error:ageCheck.reason,minimum_age:35},403);
    const body=await req.json().catch(()=>null);
    if(!body||typeof body.action!=="string") return json({error:"invalid_request"},400);

    if(body.action==="lobby") {
      const cutoff=new Date(Date.now()-180000).toISOString();
      const {data:expired,error:expiredError}=await admin.from("pokdeng_test_matches").update({status:"cancelled",updated_at:new Date().toISOString()})
        .eq("status","waiting").lt("created_at",cutoff).select("id");
      if(expiredError) throw expiredError;
      if(expired?.length) await admin.from("pokdeng_test_player_locks").delete().in("match_id",expired.map((m:any)=>m.id));
      const [wallet,own,waiting]=await Promise.all([
        admin.from("green_test_wallets").select("balance").eq("user_id",user.id).maybeSingle(),
        admin.from("pokdeng_test_matches").select("*").in("status",["waiting","active","completed"])
          .or("player1_id.eq."+user.id+",player2_id.eq."+user.id).order("created_at",{ascending:false}).limit(1),
        admin.from("pokdeng_test_matches").select("id,room_tier,entry_fee,player1_id,created_at")
          .eq("status","waiting").neq("player1_id",user.id).order("created_at",{ascending:true}).limit(25)
      ]);
      if(wallet.error||own.error||waiting.error) throw wallet.error||own.error||waiting.error;
      const my=own.data?.[0]||null;
      if(my?.status==="active") await ensureDealt(admin,user.id,my);
      const ids=[...new Set([...(waiting.data||[]).map((m:any)=>m.player1_id),...(my?[my.player1_id,my.player2_id].filter(Boolean):[])])];
      const {data:profiles,error:pe}=ids.length?await admin.from("profiles").select("id,display_name,username").in("id",ids):{data:[],error:null};
      if(pe) throw pe;
      const pm=new Map((profiles||[]).map((p:any)=>[p.id,p.display_name||p.username||"สมาชิก"]));
      const ownMatch=my?{id:my.id,status:my.status,room_tier:my.room_tier,entry_fee:my.entry_fee,
        player1_id:my.player1_id,player2_id:my.player2_id,
        player1_name:pm.get(my.player1_id)||"ผู้เล่น 1",
        player2_name:my.player2_id?(pm.get(my.player2_id)||"ผู้เล่น 2"):null}:null;
      return json({ok:true,green_balance:wallet.data?.balance??0,my_match:ownMatch,
        waiting_rooms:(waiting.data||[]).map((m:any)=>({...m,player1_name:pm.get(m.player1_id)||"สมาชิก"}))});
    }

    if(body.action==="join_room") {
      if(!["bronze","silver","gold"].includes(body.tier)) return json({error:"invalid_room_tier"},400);
      const {data,error}=await admin.rpc("pokdeng_test_join_room",{p_user_id:user.id,p_tier:body.tier});
      if(error){const [status,message]=errorStatus(String(error.message||""));return json({error:message},status as number);}
      if(data?.status==="active") {
        const {data:match,error:me}=await admin.from("pokdeng_test_matches").select("*").eq("id",data.match_id).single();
        if(me) throw me;
        await ensureDealt(admin,user.id,match);
      }
      return json({ok:true,result:data});
    }

    if(body.action==="state") {
      if(typeof body.match_id!=="string"||!UUID.test(body.match_id)) return json({error:"invalid_match_id"},400);
      let {data:match,error}=await admin.from("pokdeng_test_matches").select("*").eq("id",body.match_id).maybeSingle();
      if(error) throw error;
      if(!match) return json({error:"match_not_found"},404);
      if(match.player1_id!==user.id&&match.player2_id!==user.id) return json({error:"not_a_player"},403);
      await ensureDealt(admin,user.id,match);
      const fresh=await admin.from("pokdeng_test_matches").select("*").eq("id",body.match_id).single();
      if(fresh.error) throw fresh.error;
      match=fresh.data;
      const opponentId=match.player1_id===user.id?match.player2_id:match.player1_id;
      const {data:profile}=await admin.from("profiles").select("display_name,username").eq("id",opponentId).maybeSingle();
      const mine=match.player1_id===user.id?match.player1_hand:match.player2_hand;
      const theirs=match.player1_id===user.id?match.player2_hand:match.player1_hand;
      const stood=match.player1_id===user.id?match.player1_stood:match.player2_stood;
      const opponentStood=match.player1_id===user.id?match.player2_stood:match.player1_stood;
      return json({ok:true,match:{id:match.id,status:match.status,room_tier:match.room_tier,entry_fee:match.entry_fee,
        opponent_name:profile?.display_name||profile?.username||"คู่แข่ง",
        your_hand:mine,opponent_hand:match.status==="completed"?theirs:null,
        deck_remaining:Array.isArray(match.deck)?match.deck.length:0,
        current_turn_user_id:match.current_turn_user_id,you_stood:stood,opponent_stood:opponentStood,
        winner_user_id:match.winner_user_id,result:match.result}});
    }

    if(body.action==="act") {
      if(typeof body.match_id!=="string"||!UUID.test(body.match_id)||!["draw","stand"].includes(body.move))
        return json({error:"invalid_action"},400);
      const {data,error}=await admin.rpc("pokdeng_test_act",{p_user_id:user.id,p_match_id:body.match_id,p_action:body.move});
      if(error){const [status,message]=errorStatus(String(error.message||""));return json({error:message},status as number);}
      return json({ok:true,result:data});
    }
    return json({error:"unknown_action"},400);
  } catch(error) {
    console.error("pokdeng-test error",error);
    return json({error:"server_error"},500);
  }
});