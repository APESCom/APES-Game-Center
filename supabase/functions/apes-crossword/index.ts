import { createClient } from "npm:@supabase/supabase-js@2";
import { WORDS } from "./dictionary.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "https://apescom.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-api-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};
const BOARD_SIZE=15;
const RACK_SIZE=7;
const TILE_POINTS:Record<string,number>={
  A:1,B:3,C:3,D:2,E:1,F:4,G:2,H:4,I:1,J:8,K:5,L:1,M:3,
  N:1,O:1,P:3,Q:10,R:1,S:1,T:1,U:1,V:4,W:4,X:8,Y:4,Z:10
};
const TILE_COUNTS:Record<string,number>={
  A:9,B:2,C:2,D:4,E:12,F:2,G:3,H:2,I:9,J:1,K:1,L:4,M:2,
  N:6,O:8,P:2,Q:1,R:6,S:4,T:6,U:4,V:2,W:2,X:1,Y:2,Z:1
};
const BONUS=new Map<string,string>();
function addBonus(type:string,coords:number[][]){for(const [r,c] of coords)BONUS.set(r+","+c,type)}
addBonus("tw",[[0,0],[0,7],[0,14],[7,0],[7,14],[14,0],[14,7],[14,14]]);
addBonus("dw",[[1,1],[2,2],[3,3],[4,4],[7,7],[10,10],[11,11],[12,12],[13,13],[1,13],[2,12],[3,11],[4,10],[10,4],[11,3],[12,2],[13,1]]);
addBonus("tl",[[1,5],[1,9],[5,1],[5,5],[5,9],[5,13],[9,1],[9,5],[9,9],[9,13],[13,5],[13,9]]);
addBonus("dl",[[0,3],[0,11],[2,6],[2,8],[3,0],[3,7],[3,14],[6,2],[6,6],[6,8],[6,12],[7,3],[7,11],[8,2],[8,6],[8,8],[8,12],[11,0],[11,7],[11,14],[12,6],[12,8],[14,3],[14,11]]);
BONUS.set("7,7","center");

function json(body:unknown,status=200){
  return new Response(JSON.stringify(body),{status,headers:{...corsHeaders,"Content-Type":"application/json"}});
}
function getDefaultKey(name:string):string{
  const raw=Deno.env.get(name);
  if(!raw)throw new Error("Missing API key configuration");
  const parsed=JSON.parse(raw);
  if(typeof parsed?.default!=="string"||!parsed.default)throw new Error("Missing default API key");
  return parsed.default;
}
function isUuid(value:unknown):value is string{
  return typeof value==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
function text(value:unknown,max:number){return typeof value==="string"?value.trim().slice(0,max):""}
function slug(title:string){return title.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,40)||"apes-crossword" + "-" + crypto.randomUUID().slice(0,8)}
function shuffle<T>(items:T[]):T[]{
  const copy=[...items];
  for(let i=copy.length-1;i>0;i--){const j=crypto.getRandomValues(new Uint32Array(1))[0]%(i+1);[copy[i],copy[j]]=[copy[j],copy[i]]}
  return copy;
}
function makeBag(){const bag:string[]=[];for(const [letter,count] of Object.entries(TILE_COUNTS))for(let i=0;i<count;i++)bag.push(letter);return shuffle(bag)}
function emptyBoard(){return Array.from({length:BOARD_SIZE},()=>Array(BOARD_SIZE).fill(null))}
function key(r:number,c:number){return r+","+c}
function inBounds(r:number,c:number){return r>=0&&r<BOARD_SIZE&&c>=0&&c<BOARD_SIZE}
function readWord(board:(string|null)[][],overlay:Map<string,string>,r:number,c:number,dr:number,dc:number){
  let sr=r,sc=c;
  while(inBounds(sr-dr,sc-dc)&&(overlay.has(key(sr-dr,sc-dc))||board[sr-dr][sc-dc]!==null)){sr-=dr;sc-=dc}
  const letters:string[]=[],cells:number[][]=[];
  let rr=sr,cc=sc;
  while(inBounds(rr,cc)){
    const value=overlay.get(key(rr,cc))??board[rr][cc];
    if(value===null)break;
    letters.push(value);cells.push([rr,cc]);rr+=dr;cc+=dc;
  }
  return {word:letters.join(""),cells,start:[sr,sc]};
}
function scoreWord(word:{cells:number[][]},board:(string|null)[][],overlay:Map<string,string>){
  let base=0,wordMultiplier=1;
  for(const [r,c] of word.cells){
    const value=overlay.get(key(r,c))??board[r][c];
    if(!value)continue;
    let letterMultiplier=1;
    if(overlay.has(key(r,c))){
      const bonus=BONUS.get(key(r,c));
      if(bonus==="dl")letterMultiplier=2;
      if(bonus==="tl")letterMultiplier=3;
      if(bonus==="dw"||bonus==="center")wordMultiplier*=2;
      if(bonus==="tw")wordMultiplier*=3;
    }
    base+=(TILE_POINTS[value]||0)*letterMultiplier;
  }
  return base*wordMultiplier;
}
function validateMove(board:unknown,rack:unknown,raw:unknown){
  const fail=(error:string,word?:string)=>({valid:false,error,word});
  if(!Array.isArray(board)||board.length!==BOARD_SIZE||board.some((row:any)=>!Array.isArray(row)||row.length!==BOARD_SIZE))return fail("invalid_board");
  if(!Array.isArray(rack)||!Array.isArray(raw)||raw.length<1||raw.length>RACK_SIZE)return fail("invalid_placement");
  const current=board as (string|null)[][];
  const available=new Map<string,number>();
  for(const letter of rack){if(typeof letter!=="string"||!TILE_POINTS[letter])return fail("invalid_rack");available.set(letter,(available.get(letter)||0)+1)}
  const overlay=new Map<string,string>();
  const placements:{row:number;col:number;letter:string}[]=[];
  for(const p of raw as any[]){
    if(!p||!Number.isInteger(p.row)||!Number.isInteger(p.col)||!inBounds(p.row,p.col)||typeof p.letter!=="string"||!TILE_POINTS[p.letter])return fail("invalid_tile");
    const k=key(p.row,p.col);
    if(overlay.has(k)||current[p.row][p.col]!==null)return fail("occupied_cell");
    const count=available.get(p.letter)||0;
    if(count<1)return fail("tile_not_in_rack");
    available.set(p.letter,count-1);overlay.set(k,p.letter);placements.push({row:p.row,col:p.col,letter:p.letter});
  }
  const sameRow=placements.every(p=>p.row===placements[0].row);
  const sameCol=placements.every(p=>p.col===placements[0].col);
  if(placements.length>1&&!sameRow&&!sameCol)return fail("tiles_must_be_in_one_line");
  const horizontal=placements.length===1||sameRow;
  const ordered=[...placements].sort((a,b)=>horizontal?a.col-b.col:a.row-b.row);
  const axisKey=horizontal?"col":"row";
  for(let i=ordered[0][axisKey];i<=ordered[ordered.length-1][axisKey];i++){
    const r=horizontal?ordered[0].row:i,c=horizontal?i:ordered[0].col;
    if(!overlay.has(key(r,c))&&current[r][c]===null)return fail("placement_has_gap");
  }
  const occupied=current.some(row=>row.some(cell=>cell!==null));
  if(!occupied){
    if(!placements.some(p=>p.row===7&&p.col===7))return fail("opening_move_must_cover_center");
  }else{
    let connected=false;
    for(const p of placements)for(const [dr,dc] of [[-1,0],[1,0],[0,-1],[0,1]]){
      const r=p.row+dr,c=p.col+dc;
      if(inBounds(r,c)&&current[r][c]!==null)connected=true;
    }
    if(!connected)return fail("move_must_connect_to_board");
  }
  const newBoard=current.map(row=>[...row]);
  for(const [k,letter] of overlay){const [r,c]=k.split(",").map(Number);newBoard[r][c]=letter}
  const formed=new Map<string,{word:string;cells:number[][];start:number[]}>();
  for(const p of placements)for(const [dr,dc] of [[0,1],[1,0]]){
    const word=readWord(current,overlay,p.row,p.col,dr,dc);
    if(word.word.length>1)formed.set(dr+":"+dc+":"+word.start.join(","),word);
  }
  if(formed.size===0)return fail("move_must_form_word");
  for(const word of formed.values())if(!WORDS.has(word.word))return fail("word_not_in_dictionary",word.word);
  let score=0;for(const word of formed.values())score+=scoreWord(word,current,overlay);
  if(placements.length===RACK_SIZE)score+=50;
  return {valid:true,board:newBoard,words:[...formed.values()].map(w=>w.word),score,placements};
}
function rackPoints(rack:string[]){return rack.reduce((sum,letter)=>sum+(TILE_POINTS[letter]||0),0)}
function profileName(profile:any){return profile?.display_name||profile?.username||"ผู้เล่น"}
async function matchPayload(admin:any,match:any,userId:string){
  if(match.player1_user_id!==userId&&match.player2_user_id!==userId)throw new Error("match_access_denied");
  const first=match.player1_user_id===userId;
  const ids=[match.player1_user_id,match.player2_user_id];
  const {data:profiles,error}=await admin.from("profiles").select("id,display_name,username").in("id",ids);
  if(error)throw error;
  const map=new Map((profiles||[]).map((p:any)=>[p.id,profileName(p)]));
  const opponent=first?match.player2_user_id:match.player1_user_id;
  const state=match.game_state||{};
  return {
    id:match.id,tournament_id:match.tournament_id,status:match.status,version:match.version,
    player1_user_id:match.player1_user_id,player2_user_id:match.player2_user_id,
    current_turn_user_id:match.current_turn_user_id,your_turn:match.status==="active"&&match.current_turn_user_id===userId,
    you_are_player1:first,your_name:map.get(userId)||"คุณ",opponent_user_id:opponent,opponent_name:map.get(opponent)||"คู่แข่ง",
    board:state.board,own_rack:first?(state.player1_rack||[]):(state.player2_rack||[]),
    opponent_rack_count:(first?state.player2_rack:state.player1_rack)?.length||0,
    bag_count:(state.bag||[]).length,consecutive_passes:state.consecutive_passes||0,
    history:(state.history||[]).slice(-30),
    your_score:first?match.player1_score:match.player2_score,
    opponent_score:first?match.player2_score:match.player1_score,
    winner_user_id:match.winner_user_id,finished_at:match.finished_at,last_move_at:match.last_move_at,
    currency_type:match.currency_type || "silver",
    stake_amount:Number(match.stake_amount ?? (match.currency_type==="gold"?0.05:5))
  };
}
async function getMatch(admin:any,matchId:string,userId:string){
  const {data,error}=await admin.from("crossword_matches").select("*").eq("id",matchId).maybeSingle();
  if(error)throw error;if(!data)throw new Error("match_not_found");
  return matchPayload(admin,data,userId);
}
async function getTournamentStandings(admin:any,tournamentId:string){
  const [{data:entries,error:entryError},{data:matches,error:matchError}] = await Promise.all([
    admin.from("crossword_tournament_entries").select("id,user_id,display_name,status").eq("tournament_id",tournamentId).eq("status","registered"),
    admin.from("crossword_matches").select("player1_user_id,player2_user_id,player1_score,player2_score,winner_user_id,status")
      .eq("tournament_id",tournamentId).eq("status","completed")
  ]);
  if(entryError||matchError)throw entryError||matchError;
  const rows=new Map<string,any>();
  for(const entry of entries||[])rows.set(entry.user_id,{user_id:entry.user_id,entry_id:entry.id,display_name:entry.display_name,matches_played:0,wins:0,draws:0,losses:0,score_for:0,score_against:0});
  for(const match of matches||[]){
    for(const [uid,forScore,against] of [
      [match.player1_user_id,match.player1_score,match.player2_score],
      [match.player2_user_id,match.player2_score,match.player1_score]
    ] as any[]){
      const row=rows.get(uid);if(!row)continue;
      row.matches_played++;row.score_for+=forScore;row.score_against+=against;
      if(match.winner_user_id===null)row.draws++;
      else if(match.winner_user_id===uid)row.wins++;
      else row.losses++;
    }
  }
  const sorted=[...rows.values()].map(r=>({...r,ranking_points:r.wins*3+r.draws,score_difference:r.score_for-r.score_against}))
    .filter(r=>r.matches_played>0).sort((a,b)=>b.ranking_points-a.ranking_points||b.wins-a.wins||b.score_difference-a.score_difference||b.score_for-a.score_for||a.user_id.localeCompare(b.user_id));
  return sorted.map((r,i)=>({...r,placement:i+1}));
}
async function audit(admin:any,tournamentId:string|null,actor:string,action:string,details:Record<string,unknown>={}){
  const {error}=await admin.from("crossword_tournament_audit").insert({tournament_id:tournamentId,actor_user_id:actor,action,details});
  if(error)throw error;
}
function prizeList(value:unknown){
  if(!Array.isArray(value)||value.length>10)return null;
  const seen=new Set<number>();let total=0;
  const out:any[]=[];
  for(const item of value as any[]){
    if(!item||!Number.isInteger(item.place)||item.place<1||item.place>10||!Number.isSafeInteger(item.silver)||item.silver<1||item.silver>100000||seen.has(item.place))return null;
    seen.add(item.place);total+=item.silver;out.push({place:item.place,silver:item.silver});
  }
  if(total>100000)return null;
  return out.sort((a,b)=>a.place-b.place);
}
async function requireOwner(admin:any,userId:string){
  const {data,error}=await admin.from("coin_admins").select("admin_role").eq("user_id",userId).maybeSingle();
  if(error)throw error;
  if(data?.admin_role!=="owner")throw new Error("owner_access_required");
}
async function ensureSponsorBudget(admin:any,userId:string,amount:number){
  if(amount<=0)return;
  const {data,error}=await admin.from("wallets").select("earned_balance").eq("user_id",userId).maybeSingle();
  if(error)throw error;
  if(!data)throw new Error("sponsor_wallet_not_found");
  if(Number(data.earned_balance||0)<amount)throw new Error("insufficient_sponsor_silver");
}
async function leaderboard(admin:any){
  const {data,error}=await admin.rpc("crossword_get_leaderboard");
  if(error)throw error;
  const ids=(data||[]).map((x:any)=>x.user_id);
  const profiles=ids.length?await admin.from("profiles").select("id,display_name,username").in("id",ids):{data:[],error:null};
  if(profiles.error)throw profiles.error;
  const names=new Map((profiles.data||[]).map((p:any)=>[p.id,profileName(p)]));
  return (data||[]).map((row:any)=>({...row,display_name:names.get(row.user_id)||"ผู้เล่น"}))
    .map((row:any,i:number)=>({...row,rank:i+1}));
}

Deno.serve(async (req:Request)=>{
  if(req.method==="OPTIONS")return new Response("ok",{headers:corsHeaders});
  if(req.method!=="POST")return json({error:"method_not_allowed"},405);
  const origin=req.headers.get("origin");
  if(origin&&origin!=="https://apescom.github.io")return json({error:"origin_not_allowed"},403);
  try{
    const supabaseUrl=Deno.env.get("SUPABASE_URL");
    const authHeader=req.headers.get("Authorization");
    if(!supabaseUrl||!authHeader?.startsWith("Bearer "))return json({error:"authentication_required"},401);
    const token=authHeader.slice(7);
    const userClient=createClient(supabaseUrl,getDefaultKey("SUPABASE_PUBLISHABLE_KEYS"),{
      auth:{persistSession:false,autoRefreshToken:false},global:{headers:{Authorization:authHeader}}
    });
    const {data:authData,error:authError}=await userClient.auth.getUser(token);
    const user=authData?.user;
    if(authError||!user)return json({error:"invalid_session"},401);
    const admin=createClient(supabaseUrl,getDefaultKey("SUPABASE_SECRET_KEYS"),{auth:{persistSession:false,autoRefreshToken:false}});
    const body=await req.json().catch(()=>null);
    if(!body||typeof body.action!=="string")return json({error:"invalid_request"},400);

    const ownerActions=new Set(["admin_dashboard","create_tournament","update_tournament","open_registration","start_tournament","cancel_tournament","finalize_tournament","pay_tournament_prizes"]);
    if(ownerActions.has(body.action)){
      try{await requireOwner(admin,user.id)}catch(e){return json({error:(e as Error).message==="owner_access_required"?"owner_access_required":"admin_check_failed"},403)}
    }

    if(body.action==="quick_match"||body.action==="tournament_join_queue"){
      const tournamentId=body.action==="quick_match"?null:body.tournament_id;
      if(tournamentId!==null&&!isUuid(tournamentId))return json({error:"invalid_tournament_id"},400);
      const currencyType=tournamentId===null?(body.currency_type==="gold"?"gold":"silver"):"silver";
      const {data,error}=await admin.rpc("crossword_join_queue",{p_user_id:user.id,p_tournament_id:tournamentId,p_currency_type:currencyType});
      if(error){
        const m=String(error.message||"");
        const known=["invalid_player","invalid_player_profile","already_in_match","tournament_not_running","tournament_registration_required","already_waiting_in_other_queue"];
        const reason=known.find(x=>m.includes(x));
        if(reason)return json({error:reason},409);
        throw error;
      }
      if(data?.status==="matched"&&isUuid(data.match_id)){
        const {data:match,error:matchError}=await admin.from("crossword_matches").select("*").eq("id",data.match_id).maybeSingle();
        if(matchError)throw matchError;if(!match)throw new Error("match_not_found");
        return json({ok:true,queue:{status:"matched"},match:await matchPayload(admin,match,user.id)});
      }
      return json({ok:true,queue:{status:"waiting"}});
    }

    if(body.action==="queue_status"){
      const {data:queue,error}=await admin.from("crossword_queue").select("status,match_id,tournament_id,queued_at,currency_type").eq("user_id",user.id).maybeSingle();
      if(error)throw error;
      if(queue?.status==="matched"&&queue.match_id){
        const {data:match,error:matchError}=await admin.from("crossword_matches").select("*").eq("id",queue.match_id).maybeSingle();
        if(matchError)throw matchError;
        if(match)return json({ok:true,queue:{status:"matched",tournament_id:queue.tournament_id},match:await matchPayload(admin,match,user.id)});
      }
      return json({ok:true,queue:{status:queue?.status||"idle",tournament_id:queue?.tournament_id||null,queued_at:queue?.queued_at||null,currency_type:queue?.currency_type||null}});
    }

    if(body.action==="leave_queue"){
      const {data,error}=await admin.from("crossword_queue").update({status:"cancelled",match_id:null,updated_at:new Date().toISOString()})
        .eq("user_id",user.id).eq("status","waiting").select("user_id").maybeSingle();
      if(error)throw error;
      return json({ok:true,cancelled:Boolean(data)});
    }

    if(body.action==="match_state"){
      if(!isUuid(body.match_id))return json({error:"invalid_match_id"},400);
      return json({ok:true,match:await getMatch(admin,body.match_id,user.id)});
    }

    if(["move","pass","resign"].includes(body.action)){
      if(!isUuid(body.match_id))return json({error:"invalid_match_id"},400);
      const {data:match,error}=await admin.from("crossword_matches").select("*").eq("id",body.match_id).maybeSingle();
      if(error)throw error;if(!match)return json({error:"match_not_found"},404);
      if(![match.player1_user_id,match.player2_user_id].includes(user.id))return json({error:"match_access_denied"},403);
      if(match.status!=="active")return json({error:"match_already_finished"},409);
      const first=match.player1_user_id===user.id;
      const opponent=first?match.player2_user_id:match.player1_user_id;
      const nextState={...(match.game_state||{})};
      const myRackKey=first?"player1_rack":"player2_rack";
      const otherRackKey=first?"player2_rack":"player1_rack";
      const now=new Date().toISOString();
      let score1=Number(match.player1_score||0),score2=Number(match.player2_score||0);
      let nextTurn:string|null=opponent;
      let status="active",winner:string|null=null,finishedAt:string|null=null;

      if(body.action==="resign"){
        status="completed";winner=opponent;finishedAt=now;nextTurn=null;
        nextState.history=[...(nextState.history||[]),{player_user_id:user.id,kind:"resign",score:0,created_at:now}].slice(-60);
      }else{
        if(match.current_turn_user_id!==user.id)return json({error:"not_your_turn"},409);
        if(body.action==="pass"){
          nextState.consecutive_passes=Number(nextState.consecutive_passes||0)+1;
          nextState.history=[...(nextState.history||[]),{player_user_id:user.id,kind:"pass",score:0,created_at:now}].slice(-60);
          if(nextState.consecutive_passes>=6){
            const rack1=Array.isArray(nextState.player1_rack)?nextState.player1_rack:[];
            const rack2=Array.isArray(nextState.player2_rack)?nextState.player2_rack:[];
            score1-=rackPoints(rack1);score2-=rackPoints(rack2);
            status="completed";finishedAt=now;nextTurn=null;
            winner=score1===score2?null:score1>score2?match.player1_user_id:match.player2_user_id;
          }
        }else{
          const rack=Array.isArray(nextState[myRackKey])?[...nextState[myRackKey]]:[];
          const checked=validateMove(nextState.board,rack,body.placements);
          if(!checked.valid)return json({error:checked.error,word:checked.word||null},422);
          const remaining=[...rack];
          for(const p of checked.placements){const i=remaining.indexOf(p.letter);if(i<0)return json({error:"tile_not_in_rack"},422);remaining.splice(i,1)}
          const bag=Array.isArray(nextState.bag)?[...nextState.bag]:[];
          const drawn=bag.splice(0,Math.min(checked.placements.length,bag.length));
          remaining.push(...drawn);
          nextState.board=checked.board;nextState[myRackKey]=remaining;nextState.bag=bag;
          nextState.consecutive_passes=0;
          nextState.history=[...(nextState.history||[]),{player_user_id:user.id,kind:"move",words:checked.words,score:checked.score,created_at:now}].slice(-60);
          if(first)score1+=checked.score;else score2+=checked.score;
          if(bag.length===0&&remaining.length===0){
            const otherRack=Array.isArray(nextState[otherRackKey])?nextState[otherRackKey]:[];
            const left=rackPoints(otherRack);
            if(first){score1+=left;score2-=left}else{score2+=left;score1-=left}
            status="completed";finishedAt=now;nextTurn=null;
            winner=score1===score2?null:score1>score2?match.player1_user_id:match.player2_user_id;
          }
        }
      }
      const changes={status,current_turn_user_id:nextTurn,game_state:nextState,player1_score:score1,player2_score:score2,winner_user_id:winner,
        version:Number(match.version||1)+1,last_move_at:now,finished_at:finishedAt};
      const {data:updated,error:updateError}=await admin.from("crossword_matches").update(changes)
        .eq("id",match.id).eq("version",match.version).eq("status","active").select("*").maybeSingle();
      if(updateError)throw updateError;
      if(!updated)return json({error:"match_state_conflict",message:"สถานะเกมเปลี่ยนแล้ว กำลังโหลดกระดานใหม่"},409);
      if(status==="completed"){
        const {error:statsError}=await admin.rpc("crossword_record_match_result",{p_match_id:match.id});
        if(statsError)console.error("crossword stats recording failed",statsError.message);
        if(!updated.tournament_id){
          const {error:settleError}=await admin.rpc("crossword_settle_online_duel",{p_match_id:updated.id});
          if(settleError)throw settleError;
        }
        const {error:queueError}=await admin.from("crossword_queue").update({status:"cancelled",match_id:null,updated_at:now}).eq("match_id",match.id);
        if(queueError)console.error("crossword queue cleanup failed",queueError.message);
        // Release the room lock last: settlement/result recording must succeed first.
        const {error:lockError}=await admin.from("crossword_player_locks").delete().eq("match_id",updated.id);
        if(lockError)throw lockError;
      }
      return json({ok:true,match:await matchPayload(admin,updated,user.id)});
    }

    if(body.action==="leaderboard"){
      return json({ok:true,leaderboard:await leaderboard(admin)});
    }

    if(body.action==="public_tournaments"){
      const {data:events,error}=await admin.from("crossword_tournaments")
        .select("id,slug,title,description,status,capacity,registration_opens_at,registration_closes_at,starts_at,prize_distribution,prize_pool_silver,finalized_at")
        .in("status",["open","in_progress","completed"]).order("starts_at",{ascending:true}).limit(30);
      if(error)throw error;
      const ids=(events||[]).map((e:any)=>e.id);
      const {data:entries,error:entriesError}=ids.length?await admin.from("crossword_tournament_entries")
        .select("tournament_id,user_id,status").in("tournament_id",ids).eq("status","registered"):{data:[],error:null};
      if(entriesError)throw entriesError;
      const countMap=new Map<string,number>();
      for(const e of entries||[])countMap.set(e.tournament_id,(countMap.get(e.tournament_id)||0)+1);
      return json({ok:true,tournaments:(events||[]).map((e:any)=>({...e,registered_count:countMap.get(e.id)||0}))});
    }

    if(body.action==="tournament_standings"){
      if(!isUuid(body.tournament_id))return json({error:"invalid_tournament_id"},400);
      const {data:event,error}=await admin.from("crossword_tournaments").select("id,title,status,prize_distribution,prize_pool_silver").eq("id",body.tournament_id).maybeSingle();
      if(error)throw error;if(!event)return json({error:"tournament_not_found"},404);
      if(event.status==="completed"){
        const {data:rows,error:rowsError}=await admin.from("crossword_tournament_results").select("*")
          .eq("tournament_id",event.id).order("placement").limit(10);
        if(rowsError)throw rowsError;
        const ids=(rows||[]).map((r:any)=>r.user_id);
        const {data:profiles,error:profileError}=ids.length?await admin.from("profiles").select("id,display_name,username").in("id",ids):{data:[],error:null};
        if(profileError)throw profileError;
        const names=new Map((profiles||[]).map((p:any)=>[p.id,profileName(p)]));
        return json({ok:true,event,standings:(rows||[]).map((r:any)=>({...r,display_name:names.get(r.user_id)||"ผู้เล่น"}))});
      }
      const standings=await getTournamentStandings(admin,event.id);
      return json({ok:true,event,standings:standings.slice(0,10)});
    }

    if(body.action==="register_tournament"){
      if(!isUuid(body.tournament_id))return json({error:"invalid_tournament_id"},400);
      const {data,error}=await admin.rpc("crossword_register_tournament",{p_tournament_id:body.tournament_id,p_user_id:user.id});
      if(error){
        const m=String(error.message||"");
        const known=["tournament_not_found","tournament_not_open","registration_not_started","registration_closed","player_profile_not_found","registration_already_used","tournament_full"];
        const reason=known.find(x=>m.includes(x));
        if(reason)return json({error:reason},reason==="tournament_not_found"?404:409);
        throw error;
      }
      return json({ok:true,registration:data});
    }

    if(body.action==="my_entries"){
      const {data,error}=await admin.from("crossword_tournament_entries").select("id,tournament_id,display_name,status,registered_at")
        .eq("user_id",user.id).order("registered_at",{ascending:false}).limit(30);
      if(error)throw error;
      const ids=(data||[]).map((e:any)=>e.tournament_id);
      const {data:events,error:eventError}=ids.length?await admin.from("crossword_tournaments")
        .select("id,title,status,starts_at,prize_distribution").in("id",ids):{data:[],error:null};
      if(eventError)throw eventError;
      const map=new Map((events||[]).map((e:any)=>[e.id,e]));
      return json({ok:true,entries:(data||[]).map((e:any)=>({...e,tournament:map.get(e.tournament_id)||null}))});
    }

    if(body.action==="admin_dashboard"){
      const [events,auditRows]=await Promise.all([
        admin.from("crossword_tournaments").select("*").order("created_at",{ascending:false}).limit(50),
        admin.from("crossword_tournament_audit").select("*").order("created_at",{ascending:false}).limit(60)
      ]);
      if(events.error||auditRows.error)throw events.error||auditRows.error;
      const ids=(events.data||[]).map((e:any)=>e.id);
      const [entries,matches,payouts]=ids.length?await Promise.all([
        admin.from("crossword_tournament_entries").select("*").in("tournament_id",ids).order("registered_at").limit(2000),
        admin.from("crossword_matches").select("id,tournament_id,player1_user_id,player2_user_id,status,player1_score,player2_score,winner_user_id,created_at,finished_at").in("tournament_id",ids).limit(2000),
        admin.from("crossword_tournament_payouts").select("*").in("tournament_id",ids).order("placement").limit(1000)
      ]):[{data:[],error:null},{data:[],error:null},{data:[],error:null}];
      if(entries.error||matches.error||payouts.error)throw entries.error||matches.error||payouts.error;
      return json({ok:true,role:"owner",tournaments:events.data||[],entries:entries.data||[],matches:matches.data||[],payouts:payouts.data||[],audit:auditRows.data||[]});
    }

    if(body.action==="create_tournament"||body.action==="update_tournament"){
      const id=body.action==="update_tournament"?body.tournament_id:null;
      if(id!==null&&!isUuid(id))return json({error:"invalid_tournament_id"},400);
      const title=text(body.title,120),description=text(body.description,2000);
      const capacity=body.capacity;
      const opens=new Date(body.registration_opens_at),closes=new Date(body.registration_closes_at),starts=new Date(body.starts_at);
      const prizes=prizeList(body.prize_distribution);
      if(title.length<3||![8,16,32,64].includes(capacity)||Number.isNaN(opens.getTime())||Number.isNaN(closes.getTime())||Number.isNaN(starts.getTime())||
         closes<=opens||starts<closes||!prizes)return json({error:"invalid_tournament_settings"},400);
      const prizePool=prizes.reduce((sum:any,p:any)=>sum+p.silver,0);
      try{await ensureSponsorBudget(admin,user.id,prizePool)}catch(e){return json({error:(e as Error).message},409)}
      const values={title,description,capacity,registration_opens_at:opens.toISOString(),registration_closes_at:closes.toISOString(),
        starts_at:starts.toISOString(),prize_distribution:prizes,prize_pool_silver:prizePool,updated_at:new Date().toISOString()};
      if(id){
        const {data,error}=await admin.from("crossword_tournaments").update(values).eq("id",id).eq("status","draft").select("*").maybeSingle();
        if(error)throw error;if(!data)return json({error:"tournament_not_editable"},409);
        await audit(admin,id,user.id,"tournament_updated",{title,capacity,prize_pool_silver:prizePool});
        return json({ok:true,tournament:data});
      }
      const {data,error}=await admin.from("crossword_tournaments").insert({...values,slug:slug(title),status:"draft",owner_user_id:user.id}).select("*").single();
      if(error)throw error;
      await audit(admin,data.id,user.id,"tournament_draft_created",{title,capacity,prize_pool_silver:prizePool});
      return json({ok:true,tournament:data});
    }

    if(body.action==="open_registration"){
      if(!isUuid(body.tournament_id))return json({error:"invalid_tournament_id"},400);
      const {data:current,error:readError}=await admin.from("crossword_tournaments").select("id,status,prize_pool_silver")
        .eq("id",body.tournament_id).maybeSingle();
      if(readError)throw readError;if(!current)return json({error:"tournament_not_found"},404);
      if(current.status!=="draft")return json({error:"tournament_not_draft"},409);
      try{await ensureSponsorBudget(admin,user.id,Number(current.prize_pool_silver||0))}catch(e){return json({error:(e as Error).message},409)}
      const {data,error}=await admin.from("crossword_tournaments").update({status:"open",updated_at:new Date().toISOString()})
        .eq("id",body.tournament_id).eq("status","draft").select("*").maybeSingle();
      if(error)throw error;if(!data)return json({error:"tournament_not_draft"},409);
      await audit(admin,data.id,user.id,"registration_opened",{});
      return json({ok:true,tournament:data});
    }

    if(body.action==="start_tournament"){
      if(!isUuid(body.tournament_id))return json({error:"invalid_tournament_id"},400);
      const {data:current,error:currentError}=await admin.from("crossword_tournaments").select("prize_pool_silver,status")
        .eq("id",body.tournament_id).maybeSingle();
      if(currentError)throw currentError;if(!current)return json({error:"tournament_not_found"},404);
      try{await ensureSponsorBudget(admin,user.id,Number(current.prize_pool_silver||0))}catch(e){return json({error:(e as Error).message},409)}
      const {count,error:countError}=await admin.from("crossword_tournament_entries").select("id",{count:"exact",head:true})
        .eq("tournament_id",body.tournament_id).eq("status","registered");
      if(countError)throw countError;if((count||0)<2)return json({error:"not_enough_players"},409);
      const {data,error}=await admin.from("crossword_tournaments").update({status:"in_progress",registration_closes_at:new Date().toISOString(),updated_at:new Date().toISOString()})
        .eq("id",body.tournament_id).eq("status","open").select("*").maybeSingle();
      if(error)throw error;if(!data)return json({error:"tournament_not_open"},409);
      await audit(admin,data.id,user.id,"tournament_started",{registered_count:count});
      return json({ok:true,tournament:data});
    }

    if(body.action==="cancel_tournament"){
      if(!isUuid(body.tournament_id))return json({error:"invalid_tournament_id"},400);
      const {count:activeCount,error:activeError}=await admin.from("crossword_matches").select("id",{count:"exact",head:true})
        .eq("tournament_id",body.tournament_id).eq("status","active");
      if(activeError)throw activeError;
      if((activeCount||0)>0)return json({error:"active_matches_remaining",message:"ยังมีแมตช์ที่กำลังแข่งขัน ต้องให้จบก่อนยกเลิกทัวร์นาเมนต์"},409);
      const {data,error}=await admin.from("crossword_tournaments").update({status:"cancelled",cancelled_at:new Date().toISOString(),updated_at:new Date().toISOString()})
        .eq("id",body.tournament_id).in("status",["draft","open","in_progress"]).select("*").maybeSingle();
      if(error)throw error;if(!data)return json({error:"tournament_not_cancellable"},409);
      const {error:queueError}=await admin.from("crossword_queue").update({status:"cancelled",match_id:null,updated_at:new Date().toISOString()})
        .eq("tournament_id",body.tournament_id).in("status",["waiting","matched"]);
      if(queueError)throw queueError;
      await audit(admin,data.id,user.id,"tournament_cancelled",{});
      return json({ok:true,tournament:data});
    }

    if(body.action==="finalize_tournament"){
      if(!isUuid(body.tournament_id))return json({error:"invalid_tournament_id"},400);
      const {data,error}=await admin.rpc("crossword_finalize_tournament",{p_tournament_id:body.tournament_id});
      if(error){
        const m=String(error.message||"");
        const known=["tournament_not_found","tournament_not_running","active_matches_remaining","not_enough_players","not_enough_played_players"];
        const reason=known.find(x=>m.includes(x));if(reason)return json({error:reason},409);
        throw error;
      }
      await audit(admin,body.tournament_id,user.id,"tournament_finalized",{payouts:data?.payouts||0});
      return json({ok:true,result:data});
    }

    if(body.action==="pay_tournament_prizes"){
      if(!isUuid(body.tournament_id))return json({error:"invalid_tournament_id"},400);
      const {data,error}=await admin.rpc("crossword_pay_tournament_prizes",{p_tournament_id:body.tournament_id});
      if(error){
        const m=String(error.message||"");
        if(m.includes("tournament_not_finalized"))return json({error:"tournament_not_finalized",message:"ต้องสรุปผลการแข่งขันก่อนจ่ายรางวัล"},409);
        if(m.includes("insufficient_sponsor_silver"))return json({error:"insufficient_sponsor_silver",message:"ยอด Silver ของ Owner ไม่เพียงพอสำหรับจ่ายเงินรางวัล"},409);
        if(m.includes("sponsor_wallet_not_found"))return json({error:"sponsor_wallet_not_found",message:"ไม่พบกระเป๋า Silver ของ Owner ผู้สนับสนุน"},409);
        throw error;
      }
      await audit(admin,body.tournament_id,user.id,"tournament_prizes_paid",data||{});
      return json({ok:true,payout:data});
    }

    return json({error:"unknown_action"},400);
  }catch(error){
    const message=error instanceof Error?error.message:"unknown_error";
    const known=["match_not_found","match_access_denied","match_already_finished","not_your_turn","owner_access_required","tournament_not_found","sponsor_wallet_not_found","insufficient_sponsor_silver","not_enough_played_players","active_matches_remaining"];
    if(known.includes(message))return json({error:message},message==="owner_access_required"?403:409);
    console.error("apes-crossword error:",message);
    return json({error:"server_error"},500);
  }
});
