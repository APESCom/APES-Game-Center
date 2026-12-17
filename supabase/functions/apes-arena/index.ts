import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";

type ArenaAdminClient = SupabaseClient<any, "public", "public", any, any>;

const ALLOWED_ORIGINS = new Set([
  "https://apesone.com",
  "https://www.apesone.com",
  "https://apescom.github.io",
]);
const CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function headersFor(origin: string | null) {
  const allowed = origin && ALLOWED_ORIGINS.has(origin) ? origin : "https://apesone.com";
  return {
    "Access-Control-Allow-Origin": allowed,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-api-version",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
  };
}
function respond(req: Request, body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: headersFor(req.headers.get("origin")) });
}
function getDefaultKey(secretName: string): string {
  const raw = Deno.env.get(secretName);
  if (!raw) throw new Error("Missing platform key configuration");
  const parsed = JSON.parse(raw);
  const key = parsed?.default;
  if (typeof key !== "string" || !key) throw new Error("Missing default API key");
  return key;
}
function cleanText(value: unknown, max = 80): string {
  return typeof value === "string" ? value.trim().replace(/\s+/g, " ").slice(0, max) : "";
}
function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}
function mapError(message: string): { error: string; status: number } | null {
  const known: Record<string, { error: string; status: number }> = {
    arena_invalid_player: { error: "invalid_player", status: 400 },
    arena_player_already_in_room: { error: "already_in_room", status: 409 },
    arena_invalid_room_code: { error: "invalid_room_code", status: 400 },
    arena_room_not_found: { error: "room_not_found", status: 404 },
    arena_room_not_waiting: { error: "room_not_waiting", status: 409 },
    arena_self_join: { error: "cannot_join_own_room", status: 400 },
    arena_invalid_queue_mode: { error: "invalid_queue_mode", status: 400 },
    arena_not_a_player: { error: "not_a_player", status: 403 },
    arena_not_room_host_or_not_active: { error: "room_not_active_or_not_host", status: 409 },
  };
  for (const [needle, result] of Object.entries(known)) {
    if (message.includes(needle)) return result;
  }
  return null;
}
function makeRoomCode(): string {
  const random = new Uint8Array(6);
  crypto.getRandomValues(random);
  return Array.from(random, byte => CODE_ALPHABET[byte % CODE_ALPHABET.length]).join("");
}
async function hashRoomCode(code: string): Promise<string> {
  const bytes = new TextEncoder().encode(code);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}
async function profileName(admin: ArenaAdminClient, user: { id: string; user_metadata?: Record<string, unknown>; email?: string }) {
  const { data } = await admin.from("profiles").select("display_name,username").eq("id", user.id).maybeSingle();
  return cleanText(data?.display_name, 80) ||
    cleanText(user.user_metadata?.display_name, 80) ||
    cleanText(data?.username, 80) ||
    cleanText(user.email?.split("@")[0], 80) ||
    "สมาชิก APES";
}

async function activeRoomForUser(admin: ArenaAdminClient, userId: string) {
  const { error: cleanupError } = await admin.rpc("apes_arena_cleanup_expired");
  if (cleanupError) throw cleanupError;

  const { data: lock, error: lockError } = await admin.from("apes_arena_player_locks")
    .select("room_id").eq("user_id", userId).maybeSingle();
  if (lockError) throw lockError;
  if (!lock?.room_id) return { status: "none" as const };

  const [{ data: room, error: roomError }, { count: playerCount, error: playerError }] = await Promise.all([
    admin.from("apes_arena_rooms")
      .select("id,mode,status,host_user_id,capacity,expires_at,host_lease_until,created_at,started_at")
      .eq("id", lock.room_id).maybeSingle(),
    admin.from("apes_arena_room_players")
      .select("user_id", { count: "exact", head: true })
      .eq("room_id", lock.room_id),
  ]);
  if (roomError) throw roomError;
  if (playerError) throw playerError;
  if (!room || !["waiting", "playing"].includes(room.status) || new Date(room.expires_at).getTime() <= Date.now()) {
    return { status: "none" as const };
  }

  return {
    status: "active" as const,
    room_id: room.id,
    mode: room.mode,
    room_status: room.status,
    player_count: playerCount ?? 0,
    capacity: room.capacity,
    is_host: room.host_user_id === userId,
    host_lease_until: room.host_lease_until,
  };
}
function publicError(error: unknown) {
  // Supabase PostgREST errors are plain objects, not necessarily Error instances.
  // Reading String(error) would produce "[object Object]" and hide known Arena
  // error codes such as arena_player_already_in_room.
  let message = "";
  let code = "";
  if (error instanceof Error) {
    message = error.message;
  } else if (error && typeof error === "object") {
    const value = error as Record<string, unknown>;
    message = typeof value.message === "string" ? value.message : "";
    code = typeof value.code === "string" ? value.code : "";
  } else {
    message = String(error ?? "");
  }

  const mapped = mapError(message);
  if (mapped) return mapped;
  if (code === "23505" || message.includes("duplicate key") || message.includes("unique constraint")) {
    return { error: "already_in_room", status: 409 };
  }
  console.error("apes-arena database error:", JSON.stringify({ code: code || undefined, message: message || "unknown_error" }));
  return { error: "arena_request_failed", status: 500 };
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") return new Response("ok", { headers: headersFor(origin) });
  if (req.method !== "POST") return respond(req, { error: "method_not_allowed" }, 405);
  if (origin && !ALLOWED_ORIGINS.has(origin)) return respond(req, { error: "origin_not_allowed" }, 403);

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const authHeader = req.headers.get("Authorization") || "";
    if (!supabaseUrl || !authHeader.startsWith("Bearer ")) {
      return respond(req, { error: "authentication_required" }, 401);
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
    if (userError || !user || user.is_anonymous) return respond(req, { error: "invalid_session" }, 401);

    const admin = createClient(
      supabaseUrl,
      getDefaultKey("SUPABASE_SECRET_KEYS"),
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object" || typeof body.action !== "string") {
      return respond(req, { error: "invalid_request" }, 400);
    }

    if (body.action === "create_duel") {
      const code = makeRoomCode();
      const codeHash = await hashRoomCode(code);
      const name = await profileName(admin, user);
      const { data, error } = await admin.rpc("apes_arena_create_duel", {
        p_user_id: user.id,
        p_display_name: name,
        p_room_code_hash: codeHash,
      });
      if (error) {
        const mapped = publicError(error);
        if (mapped.error === "already_in_room") {
          const existing = await activeRoomForUser(admin, user.id);
          if (existing.status === "active") return respond(req, { ...existing, status: "already_in_room" });
        }
        throw error;
      }
      return respond(req, { ...data, room_code: code, host: true });
    }

    if (body.action === "join_duel") {
      const code = cleanText(body.room_code, 12).toUpperCase();
      if (!/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/.test(code)) {
        return respond(req, { error: "invalid_room_code" }, 400);
      }
      const name = await profileName(admin, user);
      const { data, error } = await admin.rpc("apes_arena_join_duel", {
        p_user_id: user.id,
        p_display_name: name,
        p_room_code_hash: await hashRoomCode(code),
      });
      if (error) {
        const mapped = publicError(error);
        if (mapped.error === "already_in_room") {
          const existing = await activeRoomForUser(admin, user.id);
          if (existing.status === "active") return respond(req, { ...existing, status: "already_in_room" });
        }
        throw error;
      }
      return respond(req, { ...data, host: false });
    }

    if (body.action === "join_queue") {
      const mode = body.mode === "team2" ? "team2" : body.mode === "team3" ? "team3" : "";
      if (!mode) return respond(req, { error: "invalid_queue_mode" }, 400);
      const name = await profileName(admin, user);
      const { data, error } = await admin.rpc("apes_arena_join_queue", {
        p_user_id: user.id,
        p_mode: mode,
        p_display_name: name,
      });
      if (error) throw error;
      return respond(req, data);
    }

    if (body.action === "queue_status") {
      const { error: cleanupError } = await admin.rpc("apes_arena_cleanup_expired");
      if (cleanupError) throw cleanupError;
      const { data, error } = await admin.from("apes_arena_match_queue")
        .select("mode,status,room_id,queued_at,updated_at")
        .eq("user_id", user.id)
        .maybeSingle();
      if (error) throw error;
      if (!data) return respond(req, { status: "none" });
      if (data.status === "matched" && data.room_id) {
        return respond(req, { status: "matched", mode: data.mode, room_id: data.room_id });
      }
      if (data.status === "waiting") {
        const { count, error: countError } = await admin.from("apes_arena_match_queue")
          .select("user_id", { count: "exact", head: true })
          .eq("mode", data.mode).eq("status", "waiting");
        if (countError) throw countError;
        return respond(req, { status: "waiting", mode: data.mode, players_waiting: count ?? 1 });
      }
      return respond(req, { status: "cancelled" });
    }

    if (body.action === "cancel_queue") {
      const { error } = await admin.from("apes_arena_match_queue")
        .update({ status: "cancelled", updated_at: new Date().toISOString() })
        .eq("user_id", user.id).eq("status", "waiting");
      if (error) throw error;
      return respond(req, { status: "cancelled" });
    }

    if (body.action === "publish_initial_state") {
      const roomId = body.room_id;
      if (!isUuid(roomId)) return respond(req, { error: "invalid_room_id" }, 400);
      const state = body.state;
      if (!state || typeof state !== "object" || !Array.isArray(state.players) ||
          state.players.length < 1 || state.players.length > 6) {
        return respond(req, { error: "invalid_initial_state" }, 400);
      }
      const serializedState = JSON.stringify(state);
      if (new TextEncoder().encode(serializedState).byteLength > 128 * 1024) {
        return respond(req, { error: "initial_state_too_large" }, 413);
      }

      const { data: room, error: roomError } = await admin.from("apes_arena_rooms")
        .select("host_user_id,status,initial_state")
        .eq("id", roomId).maybeSingle();
      if (roomError) throw roomError;
      if (!room) return respond(req, { error: "room_not_found" }, 404);
      if (room.host_user_id !== user.id) return respond(req, { error: "not_room_host" }, 403);
      if (room.status !== "playing") return respond(req, { error: "room_not_active" }, 409);
      if (room.initial_state) return respond(req, { status: "already_published" });

      const { data: saved, error: saveError } = await admin.from("apes_arena_rooms")
        .update({ initial_state: state, updated_at: new Date().toISOString() })
        .eq("id", roomId).eq("host_user_id", user.id).eq("status", "playing")
        .is("initial_state", null)
        .select("id").maybeSingle();
      if (saveError) throw saveError;
      return respond(req, { status: saved ? "published" : "already_published" });
    }

    if (body.action === "save_state") {
      const roomId = body.room_id;
      if (!isUuid(roomId)) return respond(req, { error: "invalid_room_id" }, 400);
      const state = body.state;
      const stateVersion = Number(body.state_version);
      if (!state || typeof state !== "object" || !Array.isArray(state.players) ||
          state.players.length < 1 || state.players.length > 6 ||
          !Number.isSafeInteger(stateVersion) || stateVersion < 1) {
        return respond(req, { error: "invalid_state_snapshot" }, 400);
      }
      const serializedState = JSON.stringify(state);
      if (new TextEncoder().encode(serializedState).byteLength > 128 * 1024) {
        return respond(req, { error: "state_snapshot_too_large" }, 413);
      }
      const { data, error } = await admin.rpc("apes_arena_save_state", {
        p_user_id: user.id,
        p_room_id: roomId,
        p_state: state,
        p_state_version: stateVersion,
      });
      if (error) throw error;
      return respond(req, data);
    }

    if (body.action === "claim_host") {
      const roomId = body.room_id;
      if (!isUuid(roomId)) return respond(req, { error: "invalid_room_id" }, 400);
      const { data, error } = await admin.rpc("apes_arena_claim_host", {
        p_user_id: user.id,
        p_room_id: roomId,
      });
      if (error) throw error;
      return respond(req, data);
    }

    if (body.action === "find_active_room") {
      return respond(req, await activeRoomForUser(admin, user.id));
    }

    if (body.action === "recover_invite") {
      const roomId = body.room_id;
      if (!isUuid(roomId)) return respond(req, { error: "invalid_room_id" }, 400);

      const { data: currentRoom, error: roomError } = await admin.from("apes_arena_rooms")
        .select("room_code_hash")
        .eq("id", roomId)
        .eq("host_user_id", user.id)
        .eq("mode", "duel")
        .eq("status", "waiting")
        .gt("expires_at", new Date().toISOString())
        .maybeSingle();
      if (roomError) throw roomError;
      if (!currentRoom) return respond(req, { error: "room_not_recoverable" }, 409);

      const code = makeRoomCode();
      const codeHash = await hashRoomCode(code);
      const { data: updated, error: updateError } = await admin.from("apes_arena_rooms")
        .update({ room_code_hash: codeHash })
        .eq("id", roomId)
        .eq("host_user_id", user.id)
        .eq("mode", "duel")
        .eq("status", "waiting")
        .eq("room_code_hash", currentRoom.room_code_hash)
        .gt("expires_at", new Date().toISOString())
        .select("id")
        .maybeSingle();
      if (updateError) throw updateError;
      if (!updated) return respond(req, { error: "invite_code_already_refreshed" }, 409);

      return respond(req, { status: "rotated", room_id: roomId, room_code: code });
    }

    if (body.action === "get_room") {
      const { error: cleanupError } = await admin.rpc("apes_arena_cleanup_expired");
      if (cleanupError) throw cleanupError;
      const roomId = body.room_id;
      if (!isUuid(roomId)) return respond(req, { error: "invalid_room_id" }, 400);
      const { data: membership, error: memberError } = await admin.from("apes_arena_room_players")
        .select("player_index,team,team_slot")
        .eq("room_id", roomId).eq("user_id", user.id).maybeSingle();
      if (memberError) throw memberError;
      if (!membership) return respond(req, { error: "not_a_player" }, 403);

      const [{ data: room, error: roomError }, { data: players, error: playersError }] = await Promise.all([
        admin.from("apes_arena_rooms")
          .select("id,mode,status,host_user_id,capacity,created_at,started_at,expires_at,initial_state,current_state,state_version,state_saved_at,host_lease_until")
          .eq("id", roomId).maybeSingle(),
        admin.from("apes_arena_room_players")
          .select("user_id,display_name,team,team_slot,player_index,last_seen_at")
          .eq("room_id", roomId).order("player_index", { ascending: true }),
      ]);
      if (roomError) throw roomError;
      if (playersError) throw playersError;
      if (!room) return respond(req, { error: "room_not_found" }, 404);
      return respond(req, {
        room,
        players: players || [],
        my_player_index: membership.player_index,
        is_host: room.host_user_id === user.id,
      });
    }

    if (body.action === "heartbeat" || body.action === "leave_room" || body.action === "complete_room") {
      const roomId = body.room_id;
      if (!isUuid(roomId)) return respond(req, { error: "invalid_room_id" }, 400);
      const rpcName = body.action === "heartbeat"
        ? "apes_arena_heartbeat"
        : body.action === "leave_room"
          ? "apes_arena_leave_room"
          : "apes_arena_complete_room";
      const { data, error } = await admin.rpc(rpcName, {
        p_user_id: user.id,
        p_room_id: roomId,
      });
      if (error) throw error;
      return respond(req, data);
    }

    return respond(req, { error: "unknown_action" }, 400);
  } catch (error) {
    const mapped = publicError(error);
    return respond(req, { error: mapped.error }, mapped.status);
  }
});
