import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { checkPlayerAge35 } from "../_shared/age_scan.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json; charset=utf-8",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: cors });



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
    const { data: adminRole, error: adminRoleError } = await admin.from("coin_admins")
      .select("admin_role").eq("user_id", user.id).maybeSingle();
    if (adminRoleError) throw adminRoleError;
    const passExempt = ["owner", "finance", "moderator"].includes(adminRole?.admin_role || "");
    if (!passExempt) {
      const [{ data: realmPass, error: realmPassError }, { data: realmAdmin, error: realmAdminError }] = await Promise.all([
        admin.from("hidden_realm_passes").select("id").eq("user_id", user.id).eq("is_active", true).maybeSingle(),
        admin.from("hidden_realm_admins").select("user_id").eq("user_id", user.id).eq("is_active", true).maybeSingle(),
      ]);
      if (realmPassError || realmAdminError) throw realmPassError || realmAdminError;
      if (!realmPass && !realmAdmin) return reply({ error: "hidden_realm_pass_required", minimum_age: 35 }, 403);
    }
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "");

    if (action === "presence_heartbeat") {
      const now = new Date().toISOString();
      const { error } = await admin.from("othello_presence").upsert(
        { user_id: user.id, last_seen: now },
        { onConflict: "user_id" }
      );
      if (error) throw error;
      return reply({ ok: true, last_seen: now });
    }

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
      const nowIso = new Date().toISOString();
      const { data: incomingRows, error: incomingError } = await admin.from("pokdeng_real_room_invites")
        .select("id,match_id,inviter_id,expires_at")
        .eq("invitee_id", user.id).eq("status", "pending").gt("expires_at", nowIso)
        .order("created_at", { ascending: false });
      if (incomingError) throw incomingError;
      const inviterIds = [...new Set((incomingRows || []).map((x) => x.inviter_id))];
      const matchIds = [...new Set((incomingRows || []).map((x) => x.match_id))];
      const [{ data: inviterProfiles, error: inviterProfileError }, { data: inviteMatches, error: inviteMatchError }] =
        await Promise.all([
          inviterIds.length ? admin.from("profiles").select("id,display_name,username,avatar_url").in("id", inviterIds) : Promise.resolve({ data: [], error: null }),
          matchIds.length ? admin.from("pokdeng_real_matches").select("id,stake").in("id", matchIds) : Promise.resolve({ data: [], error: null }),
        ]);
      if (inviterProfileError || inviteMatchError) throw inviterProfileError || inviteMatchError;
      const inviterById = new Map((inviterProfiles || []).map((p) => [p.id, p]));
      const stakeByMatch = new Map((inviteMatches || []).map((m) => [m.id, m.stake]));
      const incoming_friend_invites = (incomingRows || []).map((x) => {
        const profile = inviterById.get(x.inviter_id);
        return {
          id: x.id, match_id: x.match_id, expires_at: x.expires_at,
          inviter_name: profile?.display_name || profile?.username || "เพื่อน",
          inviter_avatar: profile?.avatar_url || null,
          stake: stakeByMatch.get(x.match_id) || 0,
        };
      });
      return reply({ ok: true, has_real_access: true, rooms: rooms || [], matches: matches || [],
        incoming_friend_invites, gold_balance: wallet?.paid_balance ?? 0,
        wagering_enabled: settings.wagering_enabled, status_message: settings.status_message });
    }

    if (action === "create_friend_room") {
      const stake = Number(body.stake);
      if (!Number.isFinite(stake) || stake < 10 || stake > 100000 || Math.round(stake * 100) !== stake * 100) {
        return reply({ error: "invalid_stake" }, 400);
      }
      const { data: settings, error: settingsError } = await admin.from("pokdeng_real_settings")
        .select("wagering_enabled,status_message").eq("id", 1).single();
      if (settingsError) throw settingsError;
      if (!settings.wagering_enabled) return reply({ error: "real_wagering_paused", message: settings.status_message }, 503);
      const { data, error } = await admin.rpc("pokdeng_real_create_friend_room", {
        p_user_id: user.id, p_stake: stake,
      });
      if (error) {
        const msg = String(error.message || "");
        const known = ["invalid_stake","room_unavailable","player_already_in_real_room","wallet_not_found",
          "insufficient_gold","real_wagering_paused","friend_code_generation_failed"];
        const code = known.find((x) => msg.includes(x));
        if (code) return reply({ error: code }, code === "insufficient_gold" ? 422 : 409);
        throw error;
      }
      return reply({ ok: true, result: data });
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

    if (action === "friend_candidates") {
      const matchId = String(body.match_id || "");
      if (!/^[0-9a-f-]{36}$/i.test(matchId)) return reply({ error: "invalid_match_id" }, 400);
      const { data: match, error: matchError } = await admin.from("pokdeng_real_matches")
        .select("id,room_key,stake,status,player_count,waiting_expires_at")
        .eq("id", matchId).maybeSingle();
      if (matchError) throw matchError;
      if (!match || match.room_key !== "friends" || match.status !== "waiting" ||
          new Date(match.waiting_expires_at).getTime() <= Date.now()) {
        return reply({ error: "friend_room_not_waiting" }, 409);
      }
      const { data: ownerSeat, error: ownerError } = await admin.from("pokdeng_real_players")
        .select("user_id,seat_no").eq("match_id", matchId).eq("user_id", user.id).eq("seat_no", 1).maybeSingle();
      if (ownerError) throw ownerError;
      if (!ownerSeat) return reply({ error: "not_friend_room_owner" }, 403);

      const nowIso = new Date().toISOString();
      const onlineCutoff = new Date(Date.now() - 45000).toISOString();
      const [{ data: friendships, error: friendshipsError }, { data: pendingRows, error: pendingError },
        { data: room, error: roomError }] = await Promise.all([
        admin.from("profile_friendships").select("user_low,user_high").eq("status", "accepted")
          .or("user_low.eq." + user.id + ",user_high.eq." + user.id),
        admin.from("pokdeng_real_room_invites").select("id,invitee_id,expires_at")
          .eq("match_id", matchId).eq("status", "pending").gt("expires_at", nowIso),
        admin.from("pokdeng_real_rooms").select("max_players").eq("room_key", "friends").single(),
      ]);
      if (friendshipsError || pendingError || roomError) throw friendshipsError || pendingError || roomError;
      const friendIds = [...new Set((friendships || []).map((f) =>
        f.user_low === user.id ? f.user_high : f.user_low
      ))];
      const pendingIds = [...new Set((pendingRows || []).map((x) => x.invitee_id))];
      const [{ data: profiles, error: profilesError }, { data: passes, error: passesError },
        { data: realmAdmins, error: realmAdminsError }, { data: presence, error: presenceError },
        { data: locks, error: locksError }] = await Promise.all([
        friendIds.length ? admin.from("profiles").select("id,display_name,username,avatar_url").in("id", friendIds) : Promise.resolve({ data: [], error: null }),
        friendIds.length ? admin.from("hidden_realm_passes").select("user_id").in("user_id", friendIds).eq("is_active", true) : Promise.resolve({ data: [], error: null }),
        friendIds.length ? admin.from("hidden_realm_admins").select("user_id").in("user_id", friendIds).eq("is_active", true) : Promise.resolve({ data: [], error: null }),
        friendIds.length ? admin.from("othello_presence").select("user_id").in("user_id", friendIds).gt("last_seen", onlineCutoff) : Promise.resolve({ data: [], error: null }),
        friendIds.length ? admin.from("pokdeng_real_player_locks").select("user_id").in("user_id", friendIds) : Promise.resolve({ data: [], error: null }),
      ]);
      if (profilesError || passesError || realmAdminsError || presenceError || locksError) {
        throw profilesError || passesError || realmAdminsError || presenceError || locksError;
      }
      const memberSet = new Set([...(passes || []).map((x) => x.user_id), ...(realmAdmins || []).map((x) => x.user_id)]);
      const onlineSet = new Set((presence || []).map((x) => x.user_id));
      const busySet = new Set((locks || []).map((x) => x.user_id));
      const pendingSet = new Set(pendingIds);
      const candidates = (profiles || [])
        .filter((p) => memberSet.has(p.id) && onlineSet.has(p.id) && !busySet.has(p.id) && !pendingSet.has(p.id))
        .map((p) => ({ user_id: p.id, display_name: p.display_name || p.username || "สมาชิก", avatar_url: p.avatar_url || null }));
      const pendingProfiles = pendingIds.filter((id) => !friendIds.includes(id));
      let extraProfiles = [];
      if (pendingProfiles.length) {
        const { data, error } = await admin.from("profiles").select("id,display_name,username").in("id", pendingProfiles);
        if (error) throw error;
        extraProfiles = data || [];
      }
      const profileMap = new Map([...(profiles || []), ...extraProfiles].map((p) => [p.id, p]));
      const pending_invites = (pendingRows || []).map((x) => {
        const p = profileMap.get(x.invitee_id);
        return { invite_id: x.id, display_name: p?.display_name || p?.username || "สมาชิก", expires_at: x.expires_at };
      });
      const available_seats = Math.max(0, Number(room.max_players || 6) - Number(match.player_count || 0) - pending_invites.length);
      return reply({ ok: true, candidates, pending_invites, available_seats });
    }

    if (action === "send_friend_invites") {
      const matchId = String(body.match_id || "");
      const inviteeIds = Array.isArray(body.invitee_ids) ? body.invitee_ids : [];
      if (!/^[0-9a-f-]{36}$/i.test(matchId)) return reply({ error: "invalid_match_id" }, 400);
      const { data, error } = await admin.rpc("pokdeng_real_send_friend_invites", {
        p_user_id: user.id, p_match_id: matchId, p_invitee_ids: inviteeIds,
      });
      if (error) {
        const msg = String(error.message || "");
        const known = ["invalid_friend_invites","friend_room_not_waiting","not_friend_room_owner",
          "room_unavailable","duplicate_friend_invite_target","friend_room_not_enough_seats",
          "invalid_friend_invite_target","friendship_required","hidden_realm_member_required",
          "friend_not_online","friend_busy","friend_already_invited"];
        const code = known.find((x) => msg.includes(x));
        if (code) return reply({ error: code }, 409);
        throw error;
      }
      return reply({ ok: true, result: data });
    }

    if (action === "respond_friend_invite") {
      const inviteId = String(body.invite_id || "");
      if (!/^[0-9a-f-]{36}$/i.test(inviteId)) return reply({ error: "invalid_friend_invite_response" }, 400);
      const accept = body.accept === true;
      const { data, error } = await admin.rpc("pokdeng_real_respond_friend_invite", {
        p_user_id: user.id, p_invite_id: inviteId, p_accept: accept,
      });
      if (error) {
        const msg = String(error.message || "");
        const known = ["invalid_friend_invite_response","friend_invite_unavailable","friend_invite_expired",
          "friend_room_not_waiting","friendship_required","hidden_realm_member_required",
          "player_already_in_real_room","wallet_not_found","insufficient_gold","room_full_or_started"];
        const code = known.find((x) => msg.includes(x));
        if (code) return reply({ error: code }, 409);
        throw error;
      }
      return reply({ ok: true, result: data });
    }

    if (action === "cancel_friend_invite") {
      const inviteId = String(body.invite_id || "");
      if (!/^[0-9a-f-]{36}$/i.test(inviteId)) return reply({ error: "invalid_friend_invite_cancel" }, 400);
      const { data, error } = await admin.rpc("pokdeng_real_cancel_friend_invite", {
        p_user_id: user.id, p_invite_id: inviteId,
      });
      if (error) {
        const msg = String(error.message || "");
        const known = ["invalid_friend_invite_cancel","friend_invite_unavailable"];
        const code = known.find((x) => msg.includes(x));
        if (code) return reply({ error: code }, 409);
        throw error;
      }
      return reply({ ok: true, result: data });
    }

    if (action === "leave") {
      const matchId = String(body.match_id || "");
      if (!/^[0-9a-f-]{36}$/i.test(matchId)) return reply({ error: "invalid_match_id" }, 400);
      const { data, error } = await admin.rpc("pokdeng_real_leave", { p_user_id: user.id, p_match_id: matchId });
      if (error) {
        const msg = String(error.message || "");
        const known = ["invalid_match_id","match_not_found","room_already_started","player_not_in_match"];
        const code = known.find((x) => msg.includes(x));
        if (code) return reply({ error: code }, 409);
        throw error;
      }
      return reply({ ok: true, result: data });
    }

    if (action === "start") {
      const matchId = String(body.match_id || "");
      if (!/^[0-9a-f-]{36}$/i.test(matchId)) return reply({ error: "invalid_match_id" }, 400);
      const { data, error } = await admin.rpc("pokdeng_real_start", {
        p_user_id: user.id,
        p_match_id: matchId,
      });
      if (error) {
        const msg = String(error.message || "");
        const known = ["room_not_waiting", "player_not_in_match", "minimum_two_players_required", "room_capacity_exceeded"];
        const code = known.find((x) => msg.includes(x));
        if (code) return reply({ error: code }, 409);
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

    if (action === "chat_history") {
      const matchId = String(body.match_id || "");
      if (!/^[0-9a-f-]{36}$/i.test(matchId)) return reply({ error: "invalid_match_id" }, 400);
      const { data: member, error: memberError } = await admin.from("pokdeng_real_players")
        .select("user_id").eq("match_id", matchId).eq("user_id", user.id).maybeSingle();
      if (memberError) throw memberError;
      if (!member) return reply({ error: "player_not_in_match" }, 403);
      const { data: rows, error: chatError } = await admin.from("pokdeng_real_chat_messages")
        .select("id,user_id,message,created_at").eq("match_id", matchId)
        .order("created_at", { ascending: false }).limit(80);
      if (chatError) throw chatError;
      const ids = [...new Set((rows || []).map((x) => x.user_id))];
      const { data: profiles, error: profileError } = ids.length
        ? await admin.from("profiles").select("id,display_name,username").in("id", ids)
        : { data: [], error: null };
      if (profileError) throw profileError;
      const profileById = new Map((profiles || []).map((p) => [p.id, p]));
      const messages = (rows || []).reverse().map((x) => ({
        id: x.id, user_id: x.user_id, message: x.message, created_at: x.created_at,
        display_name: profileById.get(x.user_id)?.display_name || profileById.get(x.user_id)?.username || "สมาชิก",
        is_me: x.user_id === user.id,
      }));
      return reply({ ok: true, messages });
    }

    if (action === "chat_send") {
      const matchId = String(body.match_id || "");
      const message = String(body.message || "").trim();
      if (!/^[0-9a-f-]{36}$/i.test(matchId)) return reply({ error: "invalid_match_id" }, 400);
      if (!message || message.length > 400) return reply({ error: "invalid_chat_message" }, 400);
      const { data, error } = await admin.rpc("pokdeng_real_chat_send", {
        p_user_id: user.id, p_match_id: matchId, p_message: message,
      });
      if (error) {
        const msg = String(error.message || "");
        const known = ["invalid_chat_request","invalid_chat_message","match_not_found",
          "room_chat_closed","player_not_in_match","chat_rate_limited"];
        const code = known.find((x) => msg.includes(x));
        if (code) return reply({ error: code }, code === "chat_rate_limited" ? 429 : 409);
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
      const { data: profiles, error: profileError } = await admin.from("profiles").select("id,display_name,username,avatar_url").in("id", ids);
      if (profileError) throw profileError;
      const profileById = new Map((profiles || []).map((p) => [p.id, p]));
      const safePlayers = (players || []).map((p) => ({
        user_id: p.user_id,
        display_name: profileById.get(p.user_id)?.display_name || profileById.get(p.user_id)?.username || "สมาชิก",
        avatar_url: profileById.get(p.user_id)?.avatar_url || null,
        seat_no: p.seat_no,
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