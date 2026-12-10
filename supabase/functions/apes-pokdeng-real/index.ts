import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json; charset=utf-8",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: cors });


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

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "method_not_allowed" }, 405);
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    if (!token) return reply({ error: "authentication_required" }, 401);
    const authClient = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: authData, error: authError } = await authClient.auth.getUser(token);
    if (authError || !authData.user) return reply({ error: "invalid_session" }, 401);
    const user = authData.user;
    const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const ageCheck = await checkPlayerAge35(admin, user.id);
    if (!ageCheck.allowed) return reply({ error: ageCheck.reason, minimum_age: 35 }, 403);
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "");

    // Invite redemption is the only action available before membership is allowlisted.
    if (action === "redeem") {
      const inviteCode = String(body.invite_code || "").trim().toUpperCase();
      const { data, error } = await admin.rpc("pokdeng_real_redeem_access", {
        p_user_id: user.id,
        p_code: inviteCode,
      });
      if (error) {
        const msg = String(error.message || "");
        if (msg.includes("invalid_invite_code")) {
          return reply({ error: "invalid_invite_code" }, 400);
        }
        throw error;
      }
      return reply({ ok: true, access: data });
    }

    // Only members who redeemed an invitation may view or enter any real Gold room.
    const { data: accessRow, error: accessError } = await admin
      .from("pokdeng_real_access_users")
      .select("user_id")
      .eq("user_id", user.id)
      .maybeSingle();
    if (accessError) throw accessError;
    if (!accessRow) return reply({ error: "invite_required" }, 403);

    if (action === "lobby") {
      const { error: expiryError } = await admin.rpc("pokdeng_real_expire_waiting");
      if (expiryError) throw expiryError;
      const [{ data: rooms, error: roomError }, { data: matches, error: matchError },
        { data: wallet, error: walletError }, { data: settings, error: settingsError }] = await Promise.all([
        admin.from("pokdeng_real_rooms").select("room_key,title,fixed_stake,max_players").eq("is_active", true).order("room_key"),
        admin.from("pokdeng_real_matches").select("id,room_key,stake,status,player_count,waiting_expires_at,created_at")
          .in("status", ["waiting", "active"]).order("created_at", { ascending: false }).limit(30),
        admin.from("wallets").select("paid_balance").eq("user_id", user.id).maybeSingle(),
        admin.from("pokdeng_real_settings").select("wagering_enabled,status_message").eq("id", 1).single(),
      ]);
      if (roomError || matchError || walletError || settingsError) throw roomError || matchError || walletError || settingsError;
      return reply({ ok: true, rooms: rooms || [], matches: matches || [], gold_balance: wallet?.paid_balance ?? 0,
        wagering_enabled: settings.wagering_enabled, status_message: settings.status_message });
    }

    if (action === "join") {
      const { data: settings, error: settingsError } = await admin.from("pokdeng_real_settings").select("wagering_enabled,status_message").eq("id", 1).single();
      if (settingsError) throw settingsError;
      if (!settings.wagering_enabled) return reply({ error: "real_wagering_paused", message: settings.status_message }, 503);
      const roomKey = String(body.room_key || "");
      const stake = body.custom_stake == null ? null : Number(body.custom_stake);
      if (!["custom", "gold10", "gold50", "gold100"].includes(roomKey)) return reply({ error: "invalid_room_request" }, 400);
      if (roomKey === "custom" && (!Number.isFinite(stake) || stake < 10 || stake > 100000 || Math.round(stake * 100) !== stake * 100)) {
        return reply({ error: "invalid_stake" }, 400);
      }
      const { data, error } = await admin.rpc("pokdeng_real_join", { p_user_id: user.id, p_room_key: roomKey, p_custom_stake: stake });
      if (error) {
        const msg = String(error.message || "");
        const known = ["invalid_room_request","room_unavailable","invalid_stake","player_already_in_real_room","wallet_not_found","insufficient_gold","room_full_or_started","real_wagering_paused","pok_hand_cannot_draw"];
        const code = known.find((x) => msg.includes(x));
        if (code) return reply({ error: code }, code === "insufficient_gold" ? 422 : 409);
        throw error;
      }
      return reply({ ok: true, result: data });
    }

    if (action === "play") {
      const matchId = String(body.match_id || "");
      const gameAction = String(body.game_action || "");
      if (!/^[0-9a-f-]{36}$/i.test(matchId) || !["draw","stand"].includes(gameAction)) return reply({ error: "invalid_game_action" }, 400);
      const { data, error } = await admin.rpc("pokdeng_real_action", { p_user_id: user.id, p_match_id: matchId, p_action: gameAction });
      if (error) {
        const msg = String(error.message || "");
        const known = ["invalid_game_action","match_not_active","player_not_in_match","not_your_turn","player_already_stood","hand_already_full","deck_empty"];
        const code = known.find((x) => msg.includes(x));
        if (code) return reply({ error: code }, 409);
        throw error;
      }
      return reply({ ok: true, result: data });
    }

    if (action === "state") {
      const matchId = String(body.match_id || "");
      if (!/^[0-9a-f-]{36}$/i.test(matchId)) return reply({ error: "invalid_match_id" }, 400);
      const { data: match, error: matchError } = await admin.from("pokdeng_real_matches")
        .select("id,room_key,stake,status,player_count,current_turn,gross_pool,fee_gold,net_pool,result,created_at,started_at,finished_at")
        .eq("id", matchId).maybeSingle();
      if (matchError) throw matchError;
      if (!match) return reply({ error: "match_not_found" }, 404);
      const { data: players, error: playersError } = await admin.from("pokdeng_real_players")
        .select("user_id,seat_no,hand,stood,payout_gold,place_no,hand_info").eq("match_id", matchId).order("seat_no");
      if (playersError) throw playersError;
      if (!(players || []).some((p) => p.user_id === user.id)) return reply({ error: "player_not_in_match" }, 403);
      const ids = (players || []).map((p) => p.user_id);
      const { data: profiles, error: profileError } = await admin.from("profiles").select("id,display_name,username").in("id", ids);
      if (profileError) throw profileError;
      const names = new Map((profiles || []).map((p) => [p.id, p.display_name || p.username || "สมาชิก"]));
      const safePlayers = (players || []).map((p) => ({
        user_id: p.user_id, display_name: names.get(p.user_id) || "สมาชิก", seat_no: p.seat_no,
        hand: match.status === "completed" || p.user_id === user.id ? p.hand : null,
        card_count: Array.isArray(p.hand) ? p.hand.length : 0, stood: p.stood,
        payout_gold: match.status === "completed" ? p.payout_gold : null,
        place_no: match.status === "completed" ? p.place_no : null,
        hand_info: match.status === "completed" || p.user_id === user.id ? p.hand_info : null,
        is_me: p.user_id === user.id,
      }));
      return reply({ ok: true, match, players: safePlayers });
    }
    return reply({ error: "unknown_action" }, 400);
  } catch (error) {
    console.error("apes-pokdeng-real:", error instanceof Error ? error.message : "unknown");
    return reply({ error: "server_error" }, 500);
  }
});