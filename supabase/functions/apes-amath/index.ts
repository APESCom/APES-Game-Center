import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "https://apescom.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-api-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};

// Keep both release gates false until the server-authoritative A-Math match engine
// and its end-to-end tests are deployed. Draft tournament management remains available.
const AMATH_ONLINE_RELEASE_ENABLED = true;
const AMATH_TOURNAMENT_REGISTRATION_ENABLED = true;
const MAX_TOURNAMENT_PRIZE_POOL = 1_000_000;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
function getDefaultKey(secretName: string): string {
  const raw = Deno.env.get(secretName);
  if (!raw) throw new Error("Missing platform key configuration");
  const parsed = JSON.parse(raw);
  const key = parsed?.default;
  if (typeof key !== "string" || !key) throw new Error("Missing default API key");
  return key;
}
function str(value: unknown, max: number) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}
function uuid(value: unknown): value is string {
  return typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
function dateValue(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}
function prizes(value: unknown): { place: number; silver: number }[] | null {
  if (!Array.isArray(value) || value.length > 10) return null;
  const result: { place: number; silver: number }[] = [];
  const seen = new Set<number>();
  for (const item of value) {
    if (!item || !Number.isSafeInteger(item.place) || item.place < 1 || item.place > 100 ||
        !Number.isSafeInteger(item.silver) || item.silver < 1 || item.silver > MAX_TOURNAMENT_PRIZE_POOL ||
        seen.has(item.place)) return null;
    seen.add(item.place);
    result.push({ place: item.place, silver: item.silver });
  }
  result.sort((a, b) => a.place - b.place);
  const total = result.reduce((sum, item) => sum + item.silver, 0);
  if (total > MAX_TOURNAMENT_PRIZE_POOL) return null;
  return result;
}
function makeSlug(title: string) {
  const base = title.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 35) || "apes-amath";
  return base + "-" + crypto.randomUUID().slice(0, 8);
}
function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const random = new Uint32Array(1);
    crypto.getRandomValues(random);
    const j = random[0] % (i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}


const ONLINE_TILE_POINTS: Record<string, number> = {
  "0":1,"1":1,"2":1,"3":1,"4":1,"5":1,"6":1,"7":1,"8":1,"9":1,
  "+":2,"-":2,"×":3,"÷":3,"=":2,
};
const ONLINE_TILES = new Set(Object.keys(ONLINE_TILE_POINTS));

function evaluateOnlineSide(side: string): { ok: boolean; value?: number; error?: string } {
  if (!side) return { ok:false, error:"incomplete_equation" };
  const numbers: number[] = [];
  const operators: string[] = [];
  let i = 0;
  while (i < side.length) {
    const start = i;
    while (i < side.length && side[i] >= "0" && side[i] <= "9") i++;
    if (start === i) return { ok:false, error:"number_expected" };
    const raw = side.slice(start, i);
    if (raw.length > 1 && raw[0] === "0") return { ok:false, error:"leading_zero" };
    const value = Number(raw);
    if (!Number.isSafeInteger(value) || value > 1_000_000_000) return { ok:false, error:"number_out_of_range" };
    numbers.push(value);
    if (i < side.length) {
      const op = side[i];
      if (!["+","-","×","÷"].includes(op)) return { ok:false, error:"operator_expected" };
      operators.push(op);
      i++;
      if (i >= side.length) return { ok:false, error:"incomplete_expression" };
    }
  }
  if (numbers.length !== operators.length + 1) return { ok:false, error:"incomplete_expression" };
  const values: number[] = [numbers[0]];
  const lowOps: string[] = [];
  for (let index = 0; index < operators.length; index++) {
    const op = operators[index];
    const next = numbers[index + 1];
    if (op === "×" || op === "÷") {
      const previous = values.pop() as number;
      if (op === "÷" && next === 0) return { ok:false, error:"division_by_zero" };
      const result = op === "×" ? previous * next : previous / next;
      if (!Number.isSafeInteger(result)) return { ok:false, error:"non_integer_result" };
      if (Math.abs(result) > 1_000_000_000) return { ok:false, error:"result_out_of_range" };
      values.push(result);
    } else {
      lowOps.push(op);
      values.push(next);
    }
  }
  let result = values[0];
  for (let index = 0; index < lowOps.length; index++) {
    result = lowOps[index] === "+" ? result + values[index + 1] : result - values[index + 1];
    if (!Number.isSafeInteger(result) || Math.abs(result) > 1_000_000_000) return { ok:false, error:"result_out_of_range" };
  }
  return { ok:true, value:result };
}

function validateOnlineEquation(source: string): { valid:boolean; normalized:string; error:string|null } {
  const compact = source.replace(/\\s+/g,"");
  if (!compact || !/^[0-9+\\-×÷=]+$/.test(compact)) {
    return {valid:false,normalized:compact,error:"invalid_characters"};
  }
  if ((compact.match(/=/g) || []).length !== 1) {
    return {valid:false,normalized:compact,error:"exactly_one_equals_required"};
  }
  const parts = compact.split("=");
  if (parts.length !== 2) return {valid:false,normalized:compact,error:"incomplete_equation"};
  const left = evaluateOnlineSide(parts[0]);
  if (!left.ok) return {valid:false,normalized:compact,error:left.error || "invalid_equation"};
  const right = evaluateOnlineSide(parts[1]);
  if (!right.ok) return {valid:false,normalized:compact,error:right.error || "invalid_equation"};
  return {valid:left.value === right.value,normalized:compact,error:left.value === right.value ? null : "equation_not_equal"};
}

const ONLINE_BONUS = new Map<string,string>();
function markOnlineBonus(type:string, positions:number[][]) {
  for (const [row,col] of positions) ONLINE_BONUS.set(row + ":" + col,type);
}
markOnlineBonus("te",[[0,0],[0,7],[0,14],[7,0],[7,14],[14,0],[14,7],[14,14],[3,3],[3,11],[11,3],[11,11]]);
markOnlineBonus("de",[[1,1],[1,13],[2,2],[2,12],[4,4],[4,10],[7,7],[10,4],[10,10],[12,2],[12,12],[13,1],[13,13]]);
markOnlineBonus("tp",[[0,3],[0,11],[3,0],[3,14],[5,5],[5,9],[9,5],[9,9],[11,0],[11,14],[14,3],[14,11],[2,6],[2,8],[6,2],[6,12],[8,2],[8,12],[12,6],[12,8]]);
markOnlineBonus("dp",[[0,5],[0,9],[1,6],[1,8],[2,4],[2,10],[3,6],[3,8],[4,2],[4,12],[5,0],[5,14],[6,1],[6,13],[8,1],[8,13],[9,0],[9,14],[10,2],[10,12],[11,6],[11,8],[12,4],[12,10],[13,6],[13,8],[14,5],[14,9]]);

function validateOnlinePlacement(board: any, rack: any, placements: any): any {
  if (!Array.isArray(board) || board.length !== 15 || board.some((row:any) => !Array.isArray(row) || row.length !== 15)) {
    return {valid:false,error:"invalid_board"};
  }
  if (!Array.isArray(rack) || !Array.isArray(placements) || placements.length < 1 || placements.length > 8) {
    return {valid:false,error:"invalid_placement"};
  }
  const counts = new Map<string,number>();
  for (const tile of rack) {
    if (typeof tile !== "string" || !ONLINE_TILES.has(tile)) return {valid:false,error:"invalid_rack"};
    counts.set(tile,(counts.get(tile) || 0) + 1);
  }
  const rows = new Set<number>();
  const cols = new Set<number>();
  const seen = new Set<string>();
  for (const placement of placements) {
    if (!placement || !Number.isInteger(placement.row) || !Number.isInteger(placement.col) ||
        placement.row < 0 || placement.row > 14 || placement.col < 0 || placement.col > 14 ||
        typeof placement.value !== "string" || !ONLINE_TILES.has(placement.value)) {
      return {valid:false,error:"invalid_tile"};
    }
    const key = placement.row + ":" + placement.col;
    if (seen.has(key)) return {valid:false,error:"duplicate_position"};
    seen.add(key);
    if (board[placement.row][placement.col] !== null) return {valid:false,error:"occupied_cell"};
    const available = counts.get(placement.value) || 0;
    if (available < 1) return {valid:false,error:"tile_not_in_rack"};
    counts.set(placement.value,available - 1);
    rows.add(placement.row);
    cols.add(placement.col);
  }
  if (rows.size !== 1 && cols.size !== 1) return {valid:false,error:"tiles_must_be_in_one_line"};
  const horizontal = rows.size === 1;
  const ordered = [...placements].sort((a,b) => horizontal ? a.col-b.col : a.row-b.row);
  const primary = ordered.map(item => horizontal ? item.col : item.row);
  for (let index=1;index<primary.length;index++) {
    for (let n=primary[index-1]+1;n<primary[index];n++) {
      const row = horizontal ? ordered[0].row : n;
      const col = horizontal ? n : ordered[0].col;
      if (board[row][col] === null) return {valid:false,error:"placement_has_gap"};
    }
  }
  const next = board.map((row:any[]) => [...row]);
  for (const placement of placements) next[placement.row][placement.col] = placement.value;
  const occupiedBefore = board.some((row:any[]) => row.some(cell => cell !== null));
  if (!occupiedBefore) {
    if (!placements.some((item:any) => item.row === 7 && item.col === 7)) {
      return {valid:false,error:"opening_move_must_cover_center"};
    }
  } else {
    let connected = false;
    for (const item of placements) {
      for (const [dr,dc] of [[-1,0],[1,0],[0,-1],[0,1]]) {
        const row=item.row+dr, col=item.col+dc;
        if (row>=0 && row<15 && col>=0 && col<15 && board[row][col] !== null) connected=true;
      }
    }
    if (!connected) return {valid:false,error:"move_must_connect_to_board"};
  }
  const equations = new Map<string,{equation:string,cells:{row:number,col:number,value:string}[]}>();
  for (const item of placements) {
    for (const [dr,dc] of [[0,1],[1,0]]) {
      let row=item.row,col=item.col;
      while (row-dr>=0 && row-dr<15 && col-dc>=0 && col-dc<15 && next[row-dr][col-dc] !== null) {
        row-=dr; col-=dc;
      }
      const startRow=row,startCol=col;
      let equation="";
      const cells:{row:number,col:number,value:string}[]=[];
      while (row>=0 && row<15 && col>=0 && col<15 && next[row][col] !== null) {
        const value=next[row][col] as string;
        equation+=value;
        cells.push({row,col,value});
        row+=dr; col+=dc;
      }
      if (cells.length>1 && equation.includes("=")) equations.set(dr+":"+dc+":"+startRow+":"+startCol,{equation,cells});
    }
  }
  if (equations.size===0) return {valid:false,error:"move_must_form_equation"};
  const checked:string[]=[];
  for (const item of equations.values()) {
    const result=validateOnlineEquation(item.equation);
    if (!result.valid) return {valid:false,error:result.error,equation:item.equation};
    checked.push(result.normalized);
  }
  const newlyPlaced=new Set(placements.map((item:any)=>item.row+":"+item.col));
  const score=[...equations.values()].reduce((total,item)=>{
    let subtotal=0,wordMultiplier=1;
    for(const cell of item.cells){
      let points=ONLINE_TILE_POINTS[cell.value] || 0;
      const key=cell.row+":"+cell.col;
      if(newlyPlaced.has(key)){
        const premium=ONLINE_BONUS.get(key);
        if(premium==="dp")points*=2;
        else if(premium==="tp")points*=3;
        else if(premium==="de")wordMultiplier*=2;
        else if(premium==="te")wordMultiplier*=3;
      }
      subtotal+=points;
    }
    return total+subtotal*wordMultiplier;
  },0);
  return {valid:true,board:next,equations:checked,score};
}

async function onlineMatchPayload(admin:any, match:any, userId:string) {
  const isPlayer1 = match.player1_user_id === userId;
  const myRackKey = isPlayer1 ? "player1_rack" : "player2_rack";
  const opponentRackKey = isPlayer1 ? "player2_rack" : "player1_rack";
  const state = match.game_state || {};
  const ids = [match.player1_user_id,match.player2_user_id];
  const {data:profiles,error} = await admin.from("profiles")
    .select("id,display_name,username").in("id",ids);
  if (error) throw error;
  const profileMap = new Map((profiles || []).map((profile:any) => [
    profile.id, profile.display_name || profile.username || "ผู้เล่น"
  ]));
  const meName = profileMap.get(userId) || "คุณ";
  const opponentId = isPlayer1 ? match.player2_user_id : match.player1_user_id;
  return {
    id:match.id,status:match.status,version:match.version,
    player1_user_id:match.player1_user_id,player2_user_id:match.player2_user_id,
    current_turn_user_id:match.current_turn_user_id,
    your_turn:match.status === "active" && match.current_turn_user_id === userId,
    you_are_player1:isPlayer1,
    your_name:meName,
    opponent_user_id:opponentId,
    opponent_name:profileMap.get(opponentId) || "คู่แข่ง",
    board:state.board,
    own_rack:Array.isArray(state[myRackKey]) ? state[myRackKey] : [],
    opponent_rack_count:Array.isArray(state[opponentRackKey]) ? state[opponentRackKey].length : 0,
    bag_count:Array.isArray(state.bag) ? state.bag.length : 0,
    consecutive_passes:Number(state.consecutive_passes || 0),
    history:Array.isArray(state.history) ? state.history.slice(-30) : [],
    your_score:isPlayer1 ? match.player1_score : match.player2_score,
    opponent_score:isPlayer1 ? match.player2_score : match.player1_score,
    winner_user_id:match.winner_user_id,
    finished_at:match.finished_at,
    last_move_at:match.last_move_at,
    tournament_id:match.tournament_id || null,
    tournament_match_id:match.tournament_match_id || null,
    currency_type:match.currency_type || "silver",
    stake_amount:Number(match.stake_amount ?? (match.currency_type==="gold"?0.05:5))
  };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const origin = req.headers.get("origin");
  if (origin && origin !== "https://apescom.github.io") return json({ error: "origin_not_allowed" }, 403);

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const authHeader = req.headers.get("Authorization");
    if (!supabaseUrl || !authHeader?.startsWith("Bearer ")) return json({ error: "authentication_required" }, 401);
    const token = authHeader.slice(7);
    const userClient = createClient(supabaseUrl, getDefaultKey("SUPABASE_PUBLISHABLE_KEYS"), {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: authHeader } },
    });
    const { data: authData, error: authError } = await userClient.auth.getUser(token);
    const user = authData?.user;
    if (authError || !user) return json({ error: "invalid_session" }, 401);

    const admin = createClient(supabaseUrl, getDefaultKey("SUPABASE_SECRET_KEYS"), {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object" || typeof body.action !== "string") return json({ error: "invalid_request" }, 400);

    const adminActions = new Set([
      "admin_dashboard", "create_tournament", "update_tournament", "cancel_tournament",
      "open_registration", "close_registration", "generate_bracket", "start_tournament", "pay_tournament_prizes",
    ]);
    let adminRole: string | null = null;
    if (adminActions.has(body.action)) {
      const { data: roleRow, error: roleError } = await admin.from("coin_admins")
        .select("admin_role").eq("user_id", user.id).maybeSingle();
      if (roleError) throw roleError;
      adminRole = roleRow?.admin_role || null;
      if (adminRole !== "owner") return json({ error: "owner_access_required" }, 403);
    }

    async function audit(tournamentId: string | null, action: string, details: Record<string, unknown> = {}) {
      const { error } = await admin.from("amath_tournament_audit").insert({
        tournament_id: tournamentId, actor_user_id: user.id, action, details,
      });
      if (error) throw error;
    }


    if (body.action === "send_duel_invite") {
      const opponentUsername=String(body.opponent_username||"").trim().replace(/^@/,"").toLowerCase();
      if(!/^[a-z0-9_]{3,20}$/.test(opponentUsername))return json({error:"invalid_invite_request"},400);
      const currencyType=body.currency_type==="gold"?"gold":"silver";
      const {data,error}=await admin.rpc("amath_send_duel_invite",{
        p_challenger_id:user.id,p_opponent_username:opponentUsername,p_currency_type:currencyType
      });
      if(error){
        const message=String(error.message||"");
        const known=["opponent_not_found","self_invite_not_allowed","invite_already_pending","player_already_in_match","insufficient_currency","wallet_not_found","opponent_wallet_not_found"];
        const code=known.find(item=>message.includes(item));
        if(code)return json({error:code},code==="opponent_not_found"?404:code==="insufficient_currency"?422:409);
        throw error;
      }
      return json({ok:true,invite:data,currency_type:currencyType});
    }

    if (body.action === "pending_duel_invites") {
      const now=new Date().toISOString();
      const {error:expireError}=await admin.from("amath_online_duel_invites")
        .update({status:"expired",responded_at:now}).eq("status","pending").lt("expires_at",now);
      if(expireError)throw expireError;
      const {data:rows,error}=await admin.from("amath_online_duel_invites")
        .select("id,challenger_id,challenged_id,status,expires_at,created_at,match_id,currency_type,stake_amount")
        .or("challenged_id.eq."+user.id+",challenger_id.eq."+user.id)
        .in("status",["pending","accepted","declined","expired","cancelled"])
        .order("created_at",{ascending:false}).limit(40);
      if(error)throw error;
      const profileIds=[...new Set((rows||[]).flatMap(row=>[row.challenger_id,row.challenged_id]))];
      const {data:profiles,error:profileError}=profileIds.length
        ?await admin.from("profiles").select("id,display_name,username").in("id",profileIds)
        :{data:[],error:null};
      if(profileError)throw profileError;
      const profileMap=new Map((profiles||[]).map(profile=>[profile.id,profile]));
      const invites=(rows||[]).filter(row=>row.challenged_id===user.id&&row.status==="pending").map(row=>{
        const challenger=profileMap.get(row.challenger_id);
        return {...row,challenger_name:challenger?.display_name||challenger?.username||"สมาชิก",
          challenger_username:challenger?.username||null};
      });
      const sent=(rows||[]).filter(row=>row.challenger_id===user.id).map(row=>{
        const opponent=profileMap.get(row.challenged_id);
        return {...row,opponent_name:opponent?.display_name||opponent?.username||"สมาชิก",
          opponent_username:opponent?.username||null};
      });
      return json({ok:true,invites,sent});
    }

    if (body.action === "respond_duel_invite") {
      if(!uuid(body.invite_id)||typeof body.accept!=="boolean")return json({error:"invalid_invite_request"},400);
      const {data,error}=await admin.rpc("amath_respond_duel_invite",{
        p_invite_id:body.invite_id,p_user_id:user.id,p_accept:body.accept
      });
      if(error){
        const message=String(error.message||"");
        const known=["invite_not_found","invite_access_denied","invite_not_pending","invite_expired","player_already_in_match","insufficient_currency","invalid_duel_players","wallet_not_found"];
        const code=known.find(item=>message.includes(item));
        if(code)return json({error:code},code==="invite_not_found"?404:code==="invite_access_denied"?403:code==="insufficient_currency"?422:409);
        throw error;
      }
      if(data?.match_id&&uuid(data.match_id)){
        const {data:match,error:matchError}=await admin.from("amath_online_matches").select("*").eq("id",data.match_id).maybeSingle();
        if(matchError)throw matchError;
        if(!match)return json({error:"match_not_found"},404);
        return json({ok:true,result:data,match:await onlineMatchPayload(admin,match,user.id)});
      }
      return json({ok:true,result:data});
    }

    if (body.action === "online_join_queue") {
      if (!AMATH_ONLINE_RELEASE_ENABLED) return json({error:"online_match_not_released"},423);
      const currencyType=body.currency_type==="gold"?"gold":"silver";
      const {data,error} = await admin.rpc("amath_join_online_queue",{p_user_id:user.id,p_currency_type:currencyType});
      if (error) {
        const message=String(error.message || "");
        if (message.includes("invalid_player")) return json({error:"player_profile_not_ready"},409);
        throw error;
      }
      if (data?.status === "matched" && uuid(data.match_id)) {
        const {data:match,error:matchError}=await admin.from("amath_online_matches")
          .select("*").eq("id",data.match_id).maybeSingle();
        if (matchError) throw matchError;
        if (!match) return json({error:"match_not_found"},404);
        return json({ok:true,queue:{status:"matched"},match:await onlineMatchPayload(admin,match,user.id)});
      }
      return json({ok:true,queue:{status:"waiting"}});
    }

    if (body.action === "online_queue_status") {
      if (!AMATH_ONLINE_RELEASE_ENABLED) return json({error:"online_match_not_released"},423);
      const {data:queue,error}=await admin.from("amath_online_queue")
        .select("status,match_id,queued_at,currency_type").eq("user_id",user.id).maybeSingle();
      if (error) throw error;
      if (queue?.status === "matched" && queue.match_id) {
        const {data:match,error:matchError}=await admin.from("amath_online_matches")
          .select("*").eq("id",queue.match_id).maybeSingle();
        if (matchError) throw matchError;
        if (match) return json({ok:true,queue:{status:"matched"},match:await onlineMatchPayload(admin,match,user.id)});
      }
      return json({ok:true,queue:{status:queue?.status || "idle",queued_at:queue?.queued_at || null,currency_type:queue?.currency_type || null}});
    }

    if (body.action === "online_leave_queue") {
      const {data,error}=await admin.from("amath_online_queue").update({
        status:"cancelled",updated_at:new Date().toISOString(),
      }).eq("user_id",user.id).eq("status","waiting").select("id").maybeSingle();
      if (error) throw error;
      return json({ok:true,cancelled:Boolean(data)});
    }

    if (body.action === "start_tournament_match") {
      if (!AMATH_ONLINE_RELEASE_ENABLED || !AMATH_TOURNAMENT_REGISTRATION_ENABLED) return json({error:"tournament_not_released"},423);
      if (!uuid(body.tournament_match_id)) return json({error:"invalid_tournament_match_id"},400);
      const {data:started,error:startError}=await admin.rpc("amath_start_tournament_match",{
        p_tournament_match_id:body.tournament_match_id,p_user_id:user.id,
      });
      if(startError){
        const message=String(startError.message || "");
        const known=["tournament_match_not_found","tournament_not_in_progress","tournament_match_players_missing","tournament_match_access_denied","tournament_match_not_startable","tournament_player_already_in_match"];
        const code=known.find(item=>message.includes(item));
        if(code)return json({error:code},code==="tournament_match_not_found"?404:409);
        throw startError;
      }
      const {data:match,error:matchError}=await admin.from("amath_online_matches").select("*").eq("id",started.match_id).maybeSingle();
      if(matchError)throw matchError;
      if(!match)return json({error:"match_not_found"},404);
      return json({ok:true,match:await onlineMatchPayload(admin,match,user.id),tournament_match_id:body.tournament_match_id});
    }

    if (body.action === "online_match_state") {
      if (!AMATH_ONLINE_RELEASE_ENABLED) return json({error:"online_match_not_released"},423);
      if (!uuid(body.match_id)) return json({error:"invalid_match_id"},400);
      const {data:match,error}=await admin.from("amath_online_matches")
        .select("*").eq("id",body.match_id).maybeSingle();
      if (error) throw error;
      if (!match) return json({error:"match_not_found"},404);
      if (![match.player1_user_id,match.player2_user_id].includes(user.id)) return json({error:"match_access_denied"},403);
      return json({ok:true,match:await onlineMatchPayload(admin,match,user.id)});
    }

    if (body.action === "online_move" || body.action === "online_pass" || body.action === "online_resign") {
      if (!AMATH_ONLINE_RELEASE_ENABLED) return json({error:"online_match_not_released"},423);
      if (!uuid(body.match_id)) return json({error:"invalid_match_id"},400);
      const {data:match,error}=await admin.from("amath_online_matches")
        .select("*").eq("id",body.match_id).maybeSingle();
      if (error) throw error;
      if (!match) return json({error:"match_not_found"},404);
      if (![match.player1_user_id,match.player2_user_id].includes(user.id)) return json({error:"match_access_denied"},403);
      if (match.status !== "active") return json({error:"match_already_finished"},409);
      const isPlayer1=match.player1_user_id === user.id;
      const opponentId=isPlayer1 ? match.player2_user_id : match.player1_user_id;
      const now=new Date().toISOString();
      const nextState={...(match.game_state || {})};
      let nextTurn=opponentId;
      let nextStatus="active";
      let winnerId:string|null=null;
      let finishedAt:string|null=null;
      let score1=Number(match.player1_score || 0);
      let score2=Number(match.player2_score || 0);

      if (body.action === "online_resign") {
        nextStatus="completed";
        winnerId=opponentId;
        finishedAt=now;
        nextState.history=[...(Array.isArray(nextState.history)?nextState.history:[]),{
          player_user_id:user.id,kind:"resign",score:0,created_at:now
        }].slice(-60);
      } else if (match.current_turn_user_id !== user.id) {
        return json({error:"not_your_turn"},409);
      } else if (body.action === "online_pass") {
        nextState.consecutive_passes=Number(nextState.consecutive_passes || 0)+1;
        nextState.history=[...(Array.isArray(nextState.history)?nextState.history:[]),{
          player_user_id:user.id,kind:"pass",score:0,created_at:now
        }].slice(-60);
        if (nextState.consecutive_passes >= 6) {
          nextStatus="completed"; finishedAt=now;
          winnerId=score1===score2 ? null : (score1>score2 ? match.player1_user_id : match.player2_user_id);
          nextTurn=null;
        }
      } else {
        const rackKey=isPlayer1 ? "player1_rack" : "player2_rack";
        const opponentRackKey=isPlayer1 ? "player2_rack" : "player1_rack";
        const rack=Array.isArray(nextState[rackKey]) ? [...nextState[rackKey]] : [];
        const result=validateOnlinePlacement(nextState.board,rack,body.placements);
        if (!result.valid) return json({error:result.error || "invalid_move",equation:result.equation || null},422);
        const remaining=[...rack];
        for (const placement of body.placements) {
          const index=remaining.indexOf(placement.value);
          if (index<0) return json({error:"tile_not_in_rack"},422);
          remaining.splice(index,1);
        }
        const bag=Array.isArray(nextState.bag) ? [...nextState.bag] : [];
        const drawn=bag.splice(0,Math.min(body.placements.length,bag.length));
        remaining.push(...drawn);
        nextState.board=result.board;
        nextState[rackKey]=remaining;
        nextState.bag=bag;
        nextState.consecutive_passes=0;
        nextState.history=[...(Array.isArray(nextState.history)?nextState.history:[]),{
          player_user_id:user.id,kind:"move",equations:result.equations,score:result.score,created_at:now
        }].slice(-60);
        if (isPlayer1) score1+=result.score; else score2+=result.score;
        if (bag.length===0 && remaining.length===0) {
          nextStatus="completed"; finishedAt=now;
          winnerId=score1===score2 ? null : (score1>score2 ? match.player1_user_id : match.player2_user_id);
          nextTurn=null;
        }
      }

      const changes={
        status:nextStatus,current_turn_user_id:nextTurn,game_state:nextState,
        player1_score:score1,player2_score:score2,winner_user_id:winnerId,
        version:Number(match.version || 1)+1,last_move_at:now,finished_at:finishedAt
      };
      const {data:updated,error:updateError}=await admin.from("amath_online_matches")
        .update(changes).eq("id",match.id).eq("version",match.version).eq("status","active")
        .select("*").maybeSingle();
      if (updateError) throw updateError;
      if (!updated) return json({error:"match_state_conflict",message:"สถานะเกมเปลี่ยนไปแล้ว กรุณาโหลดกระดานอีกครั้ง"},409);
      let tournamentResult:any=null;
      if (nextStatus !== "active") {
        if(updated.tournament_match_id){
          const {data:finishData,error:finishError}=await admin.rpc("amath_finish_tournament_match",{p_online_match_id:updated.id});
          if(finishError)throw finishError;
          tournamentResult=finishData;
          if(finishData?.tournament_status==="completed"){
            const {data:paid,error:payError}=await admin.rpc("amath_pay_tournament_prizes",{p_tournament_id:updated.tournament_id});
            if(payError){
              const message=String(payError.message || "");
              if(!message.includes("owner_silver_insufficient"))throw payError;
              tournamentResult={...tournamentResult,prizes_pending:true,payout_error:"owner_silver_insufficient"};
            } else {
              tournamentResult={...tournamentResult,payout:paid};
            }
          }
        } else {
          const {error:settleError}=await admin.rpc("amath_settle_online_duel",{p_online_match_id:updated.id});
          if(settleError)throw settleError;
        }
        // Unlock only after the result is recorded and the applicable settlement succeeds.
        const {error:lockError}=await admin.from("amath_online_player_locks").delete().eq("match_id",updated.id);
        if(lockError)throw lockError;
      }
      const {data:latest,error:latestError}=await admin.from("amath_online_matches").select("*").eq("id",updated.id).single();
      if(latestError)throw latestError;
      return json({ok:true,match:await onlineMatchPayload(admin,latest,user.id),tournament:tournamentResult});
    }

    if (body.action === "public_tournaments") {
      const { data, error } = await admin.from("amath_tournaments")
        .select("id,slug,title,description,status,capacity,registration_opens_at,registration_closes_at,starts_at,no_show_grace_minutes,prize_distribution,prize_pool_silver,created_at")
        .in("status", ["open", "registration_closed", "bracket_ready", "in_progress", "completed"])
        .order("starts_at", { ascending: true }).limit(25);
      if (error) throw error;
      const ids=(data||[]).map((item)=>item.id);
      const [entries,matches,payouts]=ids.length?await Promise.all([
        admin.from("amath_tournament_entries").select("id,tournament_id,display_name,status,seed").in("tournament_id",ids).eq("status","registered").order("registered_at"),
        admin.from("amath_tournament_matches").select("id,tournament_id,round_number,match_number,player1_entry_id,player2_entry_id,winner_entry_id,status,player1_score,player2_score,source_match_id,starts_at,finished_at").in("tournament_id",ids).order("round_number").order("match_number"),
        admin.from("amath_tournament_payouts").select("id,tournament_id,entry_id,placement,amount_silver,status,paid_at").in("tournament_id",ids).order("placement")
      ]):[{data:[],error:null},{data:[],error:null},{data:[],error:null}];
      if(entries.error||matches.error||payouts.error)throw entries.error||matches.error||payouts.error;
      const counts=new Map<string,number>();
      for(const row of entries.data||[])counts.set(row.tournament_id,(counts.get(row.tournament_id)||0)+1);
      return json({
        ok:true,online_ready:AMATH_ONLINE_RELEASE_ENABLED,registration_ready:AMATH_TOURNAMENT_REGISTRATION_ENABLED,
        tournaments:(data||[]).map(item=>({...item,registered_count:counts.get(item.id)||0})),
        entries:entries.data||[],matches:matches.data||[],payouts:payouts.data||[]
      });
    }

    if (body.action === "my_entries") {
      const { data, error } = await admin.from("amath_tournament_entries")
        .select("id,tournament_id,display_name,status,seed,registered_at,amath_tournaments(id,title,status,starts_at,prize_distribution)")
        .eq("user_id", user.id).order("registered_at", { ascending: false }).limit(20);
      if (error) throw error;
      return json({ ok: true, entries: data || [] });
    }

    if (body.action === "register") {
      if (!AMATH_ONLINE_RELEASE_ENABLED || !AMATH_TOURNAMENT_REGISTRATION_ENABLED) {
        return json({ error: "registration_not_released", message: "ระบบแข่งขันออนไลน์ A-Math ยังไม่ผ่านการทดสอบ จึงยังไม่เปิดรับสมัคร" }, 423);
      }
      if (!uuid(body.tournament_id)) return json({ error: "invalid_tournament_id" }, 400);
      const { data, error } = await admin.rpc("amath_register_tournament", {
        p_tournament_id: body.tournament_id, p_user_id: user.id,
      });
      if (error) {
        const known = ["tournament_not_found","tournament_not_open","registration_not_started","registration_closed","tournament_full","registration_already_used","player_profile_not_found","invalid_registration_request"];
        const message = String(error.message || "");
        const code = known.find((item) => message.includes(item));
        if (code) return json({ error: code }, code === "tournament_not_found" ? 404 : 409);
        throw error;
      }
      return json({ ok: true, registration: data });
    }

    if (body.action === "admin_dashboard") {
      const [tournaments, auditRows] = await Promise.all([
        admin.from("amath_tournaments").select("*").order("created_at", { ascending: false }).limit(50),
        admin.from("amath_tournament_audit").select("id,tournament_id,action,details,created_at")
          .order("created_at", { ascending: false }).limit(50),
      ]);
      if (tournaments.error || auditRows.error) throw tournaments.error || auditRows.error;
      const ids = (tournaments.data || []).map((item) => item.id);
      const [entries, matches, payouts] = ids.length ? await Promise.all([
        admin.from("amath_tournament_entries").select("*").in("tournament_id", ids).order("registered_at", { ascending: true }).limit(1000),
        admin.from("amath_tournament_matches").select("*").in("tournament_id", ids).order("round_number").order("match_number").limit(1000),
        admin.from("amath_tournament_payouts").select("*").in("tournament_id", ids).order("placement").limit(500),
      ]) : [{ data: [], error: null }, { data: [], error: null }, { data: [], error: null }];
      if (entries.error || matches.error || payouts.error) throw entries.error || matches.error || payouts.error;
      return json({
        ok: true, role: adminRole,
        feature_status: { online_match_engine: AMATH_ONLINE_RELEASE_ENABLED, registration: AMATH_TOURNAMENT_REGISTRATION_ENABLED, prize_payout: true },
        tournaments: tournaments.data || [], entries: entries.data || [], matches: matches.data || [],
        payouts: payouts.data || [], audit: auditRows.data || [],
      });
    }

    if (body.action === "create_tournament" || body.action === "update_tournament") {
      const id = body.action === "update_tournament" ? body.tournament_id : null;
      if (id !== null && !uuid(id)) return json({ error: "invalid_tournament_id" }, 400);
      const title = str(body.title, 120);
      const description = str(body.description, 2000);
      const capacity = body.capacity;
      const opens = dateValue(body.registration_opens_at);
      const closes = dateValue(body.registration_closes_at);
      const starts = dateValue(body.starts_at);
      const grace = body.no_show_grace_minutes ?? 10;
      const distribution = prizes(body.prize_distribution);
      if (title.length < 3 || ![8,16,32].includes(capacity) || !opens || !closes || !starts ||
          new Date(closes) <= new Date(opens) || new Date(starts) < new Date(closes) ||
          !Number.isInteger(grace) || grace < 5 || grace > 60 || !distribution) {
        return json({ error: "invalid_tournament_settings" }, 400);
      }
      const prizePool = distribution.reduce((sum, item) => sum + item.silver, 0);
      const values = {
        title, description, capacity, registration_opens_at: opens, registration_closes_at: closes,
        starts_at: starts, no_show_grace_minutes: grace,
        prize_distribution: distribution, prize_pool_silver: prizePool, updated_at: new Date().toISOString(),
      };
      if (id) {
        const { data, error } = await admin.from("amath_tournaments").update(values)
          .eq("id", id).eq("status", "draft").select("*").maybeSingle();
        if (error) throw error;
        if (!data) return json({ error: "tournament_not_editable" }, 409);
        await audit(id, "tournament_updated", { title, capacity, prize_pool_silver: prizePool });
        return json({ ok: true, tournament: data });
      }
      const { data, error } = await admin.from("amath_tournaments").insert({
        ...values, slug: makeSlug(title), status: "draft", owner_user_id: user.id,
      }).select("*").single();
      if (error) throw error;
      await audit(data.id, "tournament_draft_created", { title, capacity, prize_pool_silver: prizePool });
      return json({ ok: true, tournament: data });
    }

    if (body.action === "cancel_tournament") {
      if (!uuid(body.tournament_id)) return json({ error: "invalid_tournament_id" }, 400);
      const { data, error } = await admin.from("amath_tournaments").update({
        status: "cancelled", cancelled_at: new Date().toISOString(), updated_at: new Date().toISOString(),
      }).eq("id", body.tournament_id).not("status", "in", "(completed,cancelled)")
        .select("id,title,status").maybeSingle();
      if (error) throw error;
      if (!data) return json({ error: "tournament_not_cancellable" }, 409);
      await audit(data.id, "tournament_cancelled", {});
      return json({ ok: true, tournament: data });
    }

    if (body.action === "open_registration") {
      if (!AMATH_ONLINE_RELEASE_ENABLED || !AMATH_TOURNAMENT_REGISTRATION_ENABLED) return json({error:"registration_not_released"},423);
      if (!uuid(body.tournament_id)) return json({error:"invalid_tournament_id"},400);
      const {data:tournament,error:tError}=await admin.from("amath_tournaments").select("*").eq("id",body.tournament_id).eq("status","draft").maybeSingle();
      if(tError)throw tError;
      if(!tournament)return json({error:"tournament_not_draft"},409);
      const now=new Date();
      if(new Date(tournament.registration_closes_at)<=now||new Date(tournament.registration_opens_at)>=new Date(tournament.registration_closes_at)||new Date(tournament.starts_at)<new Date(tournament.registration_closes_at))
        return json({error:"invalid_registration_window"},409);
      const {data:wallet,error:walletError}=await admin.from("wallets").select("earned_balance").eq("user_id",tournament.owner_user_id).maybeSingle();
      if(walletError)throw walletError;
      if(Number(wallet?.earned_balance||0)<Number(tournament.prize_pool_silver||0))return json({error:"owner_silver_insufficient"},409);
      const {data,error}=await admin.from("amath_tournaments").update({status:"open",updated_at:now.toISOString()}).eq("id",tournament.id).eq("status","draft").select("*").maybeSingle();
      if(error)throw error;
      if(!data)return json({error:"tournament_not_draft"},409);
      await audit(data.id,"registration_opened",{capacity:data.capacity,prize_pool_silver:data.prize_pool_silver});
      return json({ok:true,tournament:data});
    }

    if (body.action === "close_registration") {
      if (!uuid(body.tournament_id)) return json({ error: "invalid_tournament_id" }, 400);
      const {data:tournament,error:tError}=await admin.from("amath_tournaments").select("id,title,capacity,status").eq("id",body.tournament_id).maybeSingle();
      if(tError)throw tError;
      if(!tournament||tournament.status!=="open")return json({error:"tournament_not_open"},409);
      const {count,error:countError}=await admin.from("amath_tournament_entries").select("id",{count:"exact",head:true}).eq("tournament_id",tournament.id).eq("status","registered");
      if(countError)throw countError;
      if(count!==tournament.capacity)return json({error:"tournament_requires_full_capacity",message:"ต้องมีผู้สมัครครบ "+tournament.capacity+" คนก่อนปิดรับสมัคร"},409);
      const {data,error}=await admin.from("amath_tournaments").update({status:"registration_closed",updated_at:new Date().toISOString()})
        .eq("id",tournament.id).eq("status","open").select("id,title,status").maybeSingle();
      if(error)throw error;
      if(!data)return json({error:"tournament_not_open"},409);
      await audit(data.id,"registration_closed",{registered_count:count});
      return json({ok:true,tournament:data});
    }

    if (body.action === "start_tournament") {
      if(!uuid(body.tournament_id))return json({error:"invalid_tournament_id"},400);
      const {data:tournament,error:tError}=await admin.from("amath_tournaments").select("*").eq("id",body.tournament_id).maybeSingle();
      if(tError)throw tError;
      if(!tournament||tournament.status!=="bracket_ready")return json({error:"tournament_bracket_not_ready"},409);
      if(new Date(tournament.starts_at)>new Date())return json({error:"tournament_start_time_not_reached"},409);
      const {data:wallet,error:walletError}=await admin.from("wallets").select("earned_balance").eq("user_id",tournament.owner_user_id).maybeSingle();
      if(walletError)throw walletError;
      if(Number(wallet?.earned_balance||0)<Number(tournament.prize_pool_silver||0))return json({error:"owner_silver_insufficient"},409);
      const {data,error}=await admin.from("amath_tournaments").update({status:"in_progress",updated_at:new Date().toISOString()})
        .eq("id",tournament.id).eq("status","bracket_ready").select("*").maybeSingle();
      if(error)throw error;
      if(!data)return json({error:"tournament_bracket_not_ready"},409);
      await audit(data.id,"tournament_started",{capacity:data.capacity});
      return json({ok:true,tournament:data});
    }

    if (body.action === "pay_tournament_prizes") {
      if(!uuid(body.tournament_id))return json({error:"invalid_tournament_id"},400);
      const {data,error}=await admin.rpc("amath_pay_tournament_prizes",{p_tournament_id:body.tournament_id});
      if(error){
        const message=String(error.message||"");
        if(message.includes("owner_silver_insufficient"))return json({error:"owner_silver_insufficient",message:"ยอด Silver ที่ใช้ได้ของ Owner ไม่เพียงพอสำหรับจ่ายรางวัล"},409);
        if(message.includes("tournament_not_completed"))return json({error:"tournament_not_completed"},409);
        throw error;
      }
      await audit(body.tournament_id,"tournament_prizes_paid",data||{});
      return json({ok:true,payout:data});
    }

    if (body.action === "generate_bracket") {
      if (!uuid(body.tournament_id)) return json({ error: "invalid_tournament_id" }, 400);
      const { data: tournament, error: tError } = await admin.from("amath_tournaments")
        .select("id,capacity,status").eq("id", body.tournament_id).maybeSingle();
      if (tError) throw tError;
      if (!tournament) return json({ error: "tournament_not_found" }, 404);
      if (tournament.status !== "registration_closed") return json({ error: "registration_not_closed" }, 409);
      const { data: entries, error: eError } = await admin.from("amath_tournament_entries")
        .select("id").eq("tournament_id", tournament.id).eq("status", "registered");
      if (eError) throw eError;
      if ((entries || []).length !== tournament.capacity) return json({ error: "tournament_requires_full_bracket" }, 409);
      const entryIds = shuffle((entries || []).map((entry) => entry.id));
      const { data, error } = await admin.rpc("amath_generate_bracket", {
        p_tournament_id: tournament.id, p_entry_ids: entryIds,
      });
      if (error) throw error;
      await audit(tournament.id, "bracket_generated", { capacity: tournament.capacity, rounds: data?.rounds, third_place_match: true });
      return json({ ok: true, bracket: data });
    }

    return json({ error: "unknown_action" }, 400);
  } catch (error) {
    console.error("apes-amath error:", error instanceof Error ? error.message : "unknown");
    return json({ error: "server_error" }, 500);
  }
});
