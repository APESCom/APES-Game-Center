import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "https://apescom.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-api-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function getDefaultKey(secretName: string): string {
  const raw = Deno.env.get(secretName);
  if (!raw) throw new Error("Missing platform key configuration");
  const keys = JSON.parse(raw);
  const key = keys.default;
  if (typeof key !== "string" || !key) throw new Error("Missing default API key");
  return key;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function mapError(message: string): { error: string; status: number } | null {
  const known: Record<string, { error: string; status: number }> = {
    insufficient_silver: { error: "insufficient_silver", status: 422 },
    insufficient_currency: { error: "insufficient_currency", status: 422 },
    room_currency_mismatch: { error: "room_currency_mismatch", status: 409 },
    wallet_not_found: { error: "wallet_not_found", status: 404 },
    othello_existing_match: { error: "existing_match", status: 409 },
    othello_match_not_found: { error: "match_not_found", status: 404 },
    othello_match_not_waiting: { error: "match_not_waiting", status: 409 },
    othello_match_expired: { error: "match_expired", status: 410 },
    othello_self_join: { error: "self_join_not_allowed", status: 400 },
    othello_not_match_owner: { error: "not_match_owner", status: 403 },
    othello_match_not_active: { error: "match_not_active", status: 409 },
    othello_not_a_player: { error: "not_a_player", status: 403 },
    not_your_othello_turn: { error: "not_your_turn", status: 409 },
    illegal_othello_move: { error: "illegal_move", status: 422 },
    invalid_othello_cell: { error: "invalid_move", status: 400 },
    invalid_join_request: { error: "invalid_request", status: 400 },
  };
  for (const [needle, result] of Object.entries(known)) {
    if (message.includes(needle)) return result;
  }
  return null;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ error: "method_not_allowed" }, 405);

  const origin = req.headers.get("origin");
  if (origin && origin !== "https://apescom.github.io") {
    return jsonResponse({ error: "origin_not_allowed" }, 403);
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const authHeader = req.headers.get("Authorization");
    if (!supabaseUrl || !authHeader?.startsWith("Bearer ")) {
      return jsonResponse({ error: "authentication_required" }, 401);
    }

    const token = authHeader.slice("Bearer ".length);
    const userClient = createClient(
      supabaseUrl,
      getDefaultKey("SUPABASE_PUBLISHABLE_KEYS"),
      {
        auth: { persistSession: false, autoRefreshToken: false },
        global: { headers: { Authorization: authHeader } },
      },
    );

    const { data: userData, error: userError } = await userClient.auth.getUser(token);
    const user = userData?.user;
    if (userError || !user) return jsonResponse({ error: "invalid_session" }, 401);

    const admin = createClient(
      supabaseUrl,
      getDefaultKey("SUPABASE_SECRET_KEYS"),
      { auth: { persistSession: false, autoRefreshToken: false } },
    );

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object" || typeof body.action !== "string") {
      return jsonResponse({ error: "invalid_request" }, 400);
    }

    if (body.action === "lobby") {
      const { error: expireError } = await admin.rpc("othello_expire_waiting_matches");
      if (expireError) throw expireError;

      const [walletResult, waitingResult, ownResult] = await Promise.all([
        admin.from("wallets")
          .select("earned_balance,paid_balance")
          .eq("user_id", user.id).maybeSingle(),
        admin.from("othello_matches")
          .select("id,player1_id,created_at,waiting_expires_at,currency_type,stake_amount")
          .eq("status", "waiting")
          .neq("player1_id", user.id)
          .order("created_at", { ascending: true }).limit(30),
        admin.from("othello_matches")
          .select("id,status,player1_id,player2_id,created_at,started_at,waiting_expires_at,move_number,current_turn_user_id,currency_type,stake_amount")
          .or("player1_id.eq." + user.id + ",player2_id.eq." + user.id)
          .in("status", ["waiting", "active"])
          .order("created_at", { ascending: false }).limit(1),
      ]);
      const error = walletResult.error || waitingResult.error || ownResult.error;
      if (error) throw error;

      const waiting = waitingResult.data || [];
      const own = ownResult.data?.[0] || null;
      const userIds = [...new Set([
        ...waiting.map((m) => m.player1_id),
        ...(own ? [own.player1_id, own.player2_id].filter(Boolean) : []),
      ])];
      const { data: profiles, error: profileError } = userIds.length
        ? await admin.from("profiles").select("id,display_name,username").in("id", userIds)
        : { data: [], error: null };
      if (profileError) throw profileError;
      const profileMap = new Map((profiles || []).map((p) => [p.id, p]));

      const decorate = (m: Record<string, unknown>) => {
        const p1 = profileMap.get(m.player1_id as string);
        const p2 = m.player2_id ? profileMap.get(m.player2_id as string) : null;
        return {
          ...m,
          player1_name: p1?.display_name || p1?.username || "สมาชิก",
          player2_name: p2?.display_name || p2?.username || null,
        };
      };
      return jsonResponse({
        ok: true,
        silver_balance: walletResult.data?.earned_balance ?? 0,
        gold_balance: walletResult.data?.paid_balance ?? 0,
        selected_currency_type: body.currency_type === "gold" ? "gold" : "silver",
        waiting_matches: waiting.map(decorate),
        my_match: own ? decorate(own) : null,
      });
    }


    if (body.action === "presence_heartbeat") {
      const now = new Date().toISOString();
      const { error } = await admin.from("othello_presence").upsert(
        { user_id: user.id, last_seen: now },
        { onConflict: "user_id" },
      );
      if (error) throw error;
      return jsonResponse({ ok: true, last_seen: now });
    }

    if (body.action === "online_players") {
      const cutoff = new Date(Date.now() - 45_000).toISOString();
      const { data: presenceRows, error: presenceError } = await admin
        .from("othello_presence")
        .select("user_id")
        .gt("last_seen", cutoff)
        .neq("user_id", user.id);
      if (presenceError) throw presenceError;

      const ids = [...new Set((presenceRows || []).map((row) => row.user_id))];
      if (!ids.length) return jsonResponse({ ok: true, players: [] });

      const [walletsResult, profilesResult, matchesResult] = await Promise.all([
        admin.from("wallets").select("user_id,earned_balance,paid_balance").in("user_id", ids),
        admin.from("profiles").select("id,display_name,username").in("id", ids),
        admin.from("othello_matches").select("player1_id,player2_id")
          .in("status", ["waiting","active"])
          .or("player1_id.in.(" + ids.join(",") + "),player2_id.in.(" + ids.join(",") + ")"),
      ]);
      if (walletsResult.error || profilesResult.error || matchesResult.error)
        throw walletsResult.error || profilesResult.error || matchesResult.error;
      const busy = new Set((matchesResult.data || []).flatMap((m) => [m.player1_id,m.player2_id].filter(Boolean)));
      const profiles = new Map((profilesResult.data || []).map((p) => [p.id,p]));
      const currencyType=body.currency_type==="gold"?"gold":"silver";
      const minStake=currencyType==="gold"?0.05:5;
      const players = (walletsResult.data || [])
        .filter((w) => Number(currencyType==="gold"?(w.paid_balance||0):(w.earned_balance||0)) >= minStake && !busy.has(w.user_id))
        .map((w) => {
          const p = profiles.get(w.user_id);
          return { user_id: w.user_id, display_name: p?.display_name || p?.username || "สมาชิก" };
        });
      return jsonResponse({ ok: true, players });
    }

    if (body.action === "invite_list") {
      const now = new Date().toISOString();
      await admin.from("othello_invites").update({ status: "expired", responded_at: now })
        .eq("status", "pending").lt("expires_at", now);
      const { data, error } = await admin.from("othello_invites")
        .select("id,challenger_id,challenged_id,status,created_at,expires_at,match_id,currency_type")
        .eq("challenged_id", user.id).eq("status", "pending")
        .gt("expires_at", now).order("created_at", { ascending: false }).limit(20);
      if (error) throw error;
      const ids = [...new Set((data || []).map((x) => x.challenger_id))];
      const { data: profiles, error: pe } = ids.length
        ? await admin.from("profiles").select("id,display_name,username").in("id", ids)
        : { data: [], error: null };
      if (pe) throw pe;
      const pm = new Map((profiles || []).map((p) => [p.id,p]));
      return jsonResponse({ ok: true, invites: (data || []).map((x) => ({
        ...x, challenger_name: pm.get(x.challenger_id)?.display_name || pm.get(x.challenger_id)?.username || "สมาชิก"
      })) });
    }

    if (body.action === "send_invite") {
      const target = body.target_user_id;
      if (typeof target !== "string" || !UUID_RE.test(target) || target === user.id)
        return jsonResponse({ error: "invalid_invite_target" }, 400);
      const currencyType=body.currency_type==="gold"?"gold":"silver";
      const [myWallet, targetWallet, targetProfile, myMatch, targetMatch] = await Promise.all([
        admin.from("wallets").select("earned_balance,paid_balance").eq("user_id", user.id).maybeSingle(),
        admin.from("wallets").select("earned_balance,paid_balance").eq("user_id", target).maybeSingle(),
        admin.from("profiles").select("id").eq("id", target).maybeSingle(),
        admin.from("othello_matches").select("id").in("status", ["waiting","active"])
          .or("player1_id.eq." + user.id + ",player2_id.eq." + user.id).limit(1),
        admin.from("othello_matches").select("id").in("status", ["waiting","active"])
          .or("player1_id.eq." + target + ",player2_id.eq." + target).limit(1),
      ]);
      if (myWallet.error || targetWallet.error || targetProfile.error || myMatch.error || targetMatch.error)
        throw myWallet.error || targetWallet.error || targetProfile.error || myMatch.error || targetMatch.error;
      const myBalance=currencyType==="gold"?Number(myWallet.data?.paid_balance||0):Number(myWallet.data?.earned_balance||0);
      const targetBalance=currencyType==="gold"?Number(targetWallet.data?.paid_balance||0):Number(targetWallet.data?.earned_balance||0);
      const minStake=currencyType==="gold"?0.05:5;
      if (myBalance<minStake || targetBalance<minStake || !targetProfile.data)
        return jsonResponse({ error: "invite_player_not_eligible" }, 422);
      if (myMatch.data?.length || targetMatch.data?.length)
        return jsonResponse({ error: "invite_player_busy" }, 409);
      const now = new Date().toISOString();
      await admin.from("othello_invites").update({ status: "expired", responded_at: now })
        .eq("status", "pending").or("challenger_id.eq." + user.id + ",challenged_id.eq." + user.id);
      const { data, error } = await admin.from("othello_invites").insert({
        challenger_id: user.id, challenged_id: target, currency_type: currencyType
      }).select("id,expires_at,currency_type").single();
      if (error) throw error;
      return jsonResponse({ ok: true, invite: data });
    }

    if (body.action === "respond_invite") {
      const inviteId = body.invite_id;
      const accept = body.accept === true;
      if (typeof inviteId !== "string" || !UUID_RE.test(inviteId))
        return jsonResponse({ error: "invalid_invite_id" }, 400);
      const { data: invite, error: inviteError } = await admin.from("othello_invites")
        .select("*").eq("id", inviteId).eq("challenged_id", user.id).eq("status", "pending")
        .gt("expires_at", new Date().toISOString()).maybeSingle();
      if (inviteError) throw inviteError;
      if (!invite) return jsonResponse({ error: "invite_expired_or_unavailable" }, 409);
      if (!accept) {
        const { error } = await admin.from("othello_invites").update({
          status: "declined", responded_at: new Date().toISOString()
        }).eq("id", inviteId).eq("status", "pending");
        if (error) throw error;
        return jsonResponse({ ok: true, declined: true });
      }
      const { data: result, error: joinError } = await admin.rpc("othello_create_match", { p_user_id: invite.challenger_id, p_currency_type: invite.currency_type || "silver" });
      if (joinError) {
        const mapped = mapError(String(joinError.message || ""));
        if (mapped) return jsonResponse(mapped, mapped.status);
        throw joinError;
      }
      const matchId = result?.match_id;
      const { error: acceptError } = await admin.rpc("othello_join_match", {
        p_user_id: user.id, p_match_id: matchId
      });
      if (acceptError) {
        await admin.rpc("othello_cancel_waiting_match", {
          p_user_id: invite.challenger_id, p_match_id: matchId
        });
        const mapped = mapError(String(acceptError.message || ""));
        if (mapped) return jsonResponse(mapped, mapped.status);
        throw acceptError;
      }
      const { error: updateError } = await admin.from("othello_invites").update({
        status: "accepted", match_id: matchId, responded_at: new Date().toISOString()
      }).eq("id", inviteId).eq("status", "pending");
      if (updateError) throw updateError;
      return jsonResponse({ ok: true, match_id: matchId });
    }

    if (body.action === "state") {
      if (typeof body.match_id !== "string" || !UUID_RE.test(body.match_id)) {
        return jsonResponse({ error: "invalid_match_id" }, 400);
      }
      const { data: match, error: matchError } = await admin
        .from("othello_matches").select("*").eq("id", body.match_id).maybeSingle();
      if (matchError) throw matchError;
      if (!match) return jsonResponse({ error: "match_not_found" }, 404);
      if (match.player1_id !== user.id && match.player2_id !== user.id) {
        return jsonResponse({ error: "not_a_player" }, 403);
      }

      const [movesResult, profilesResult] = await Promise.all([
        admin.from("othello_moves").select("move_number,user_id,color,cell,flipped_cells,created_at")
          .eq("match_id", body.match_id).order("move_number", { ascending: true }),
        admin.from("profiles").select("id,display_name,username")
          .in("id", [match.player1_id, match.player2_id].filter(Boolean)),
      ]);
      if (movesResult.error || profilesResult.error) throw movesResult.error || profilesResult.error;
      const profileMap = new Map((profilesResult.data || []).map((p) => [p.id, p]));
      return jsonResponse({
        ok: true,
        match: {
          ...match,
          player1_name: profileMap.get(match.player1_id)?.display_name || profileMap.get(match.player1_id)?.username || "ผู้เล่นดำ",
          player2_name: match.player2_id
            ? profileMap.get(match.player2_id)?.display_name || profileMap.get(match.player2_id)?.username || "ผู้เล่นขาว"
            : null,
        },
        moves: movesResult.data || [],
        your_color: match.player1_id === user.id ? "B" : "W",
      });
    }

    if (body.action === "quick_match") {
      const currencyType=body.currency_type==="gold"?"gold":"silver";
      const { data, error } = await admin.rpc("othello_quick_match", { p_user_id: user.id, p_currency_type: currencyType });
      if (error) {
        const mapped = mapError(String(error.message || ""));
        if (mapped) return jsonResponse(mapped, mapped.status);
        throw error;
      }
      return jsonResponse({ ok: true, result: data });
    }

    if (body.action === "create_match") {
      const currencyType=body.currency_type==="gold"?"gold":"silver";
      const { data, error } = await admin.rpc("othello_create_match", { p_user_id: user.id, p_currency_type: currencyType });
      if (error) {
        const mapped = mapError(String(error.message || ""));
        if (mapped) return jsonResponse(mapped, mapped.status);
        throw error;
      }
      return jsonResponse({ ok: true, result: data });
    }

    if (body.action === "join_match") {
      if (typeof body.match_id !== "string" || !UUID_RE.test(body.match_id)) {
        return jsonResponse({ error: "invalid_match_id" }, 400);
      }
      const { data, error } = await admin.rpc("othello_join_match", {
        p_user_id: user.id,
        p_match_id: body.match_id,
      });
      if (error) {
        const mapped = mapError(String(error.message || ""));
        if (mapped) return jsonResponse(mapped, mapped.status);
        throw error;
      }
      return jsonResponse({ ok: true, result: data });
    }

    if (body.action === "cancel_match") {
      if (typeof body.match_id !== "string" || !UUID_RE.test(body.match_id)) {
        return jsonResponse({ error: "invalid_match_id" }, 400);
      }
      const { data, error } = await admin.rpc("othello_cancel_waiting_match", {
        p_user_id: user.id,
        p_match_id: body.match_id,
      });
      if (error) {
        const mapped = mapError(String(error.message || ""));
        if (mapped) return jsonResponse(mapped, mapped.status);
        throw error;
      }
      return jsonResponse({ ok: true, result: data });
    }

    if (body.action === "move") {
      if (typeof body.match_id !== "string" || !UUID_RE.test(body.match_id) ||
          !Number.isSafeInteger(body.cell) || body.cell < 0 || body.cell > 63) {
        return jsonResponse({ error: "invalid_move" }, 400);
      }
      const { data, error } = await admin.rpc("othello_apply_move", {
        p_user_id: user.id,
        p_match_id: body.match_id,
        p_cell: body.cell,
      });
      if (error) {
        const mapped = mapError(String(error.message || ""));
        if (mapped) return jsonResponse(mapped, mapped.status);
        throw error;
      }
      return jsonResponse({ ok: true, result: data });
    }

    if (body.action === "resign") {
      if (typeof body.match_id !== "string" || !UUID_RE.test(body.match_id)) {
        return jsonResponse({ error: "invalid_match_id" }, 400);
      }
      const { data, error } = await admin.rpc("othello_resign_match", {
        p_user_id: user.id,
        p_match_id: body.match_id,
      });
      if (error) {
        const mapped = mapError(String(error.message || ""));
        if (mapped) return jsonResponse(mapped, mapped.status);
        throw error;
      }
      return jsonResponse({ ok: true, result: data });
    }

    return jsonResponse({ error: "unknown_action" }, 400);
  } catch (error) {
    console.error("apes-othello error:", error instanceof Error ? error.message : "unknown");
    return jsonResponse({ error: "server_error" }, 500);
  }
});
