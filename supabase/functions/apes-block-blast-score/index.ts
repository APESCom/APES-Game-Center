import { createClient } from "npm:@supabase/supabase-js@2";

const allowedOrigins = new Set([
  "https://apesone.com",
  "https://www.apesone.com",
  "https://apescom.github.io",
]);
function cors(origin: string | null) {
  const selected = origin && allowedOrigins.has(origin) ? origin : "https://apesone.com";
  return {
    "Access-Control-Allow-Origin": selected,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-api-version",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}
function respond(body: unknown, status = 200, origin: string | null = null) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors(origin), "Content-Type": "application/json" },
  });
}
function defaultKey(secretName: string): string {
  const raw = Deno.env.get(secretName);
  if (!raw) throw new Error("Missing platform key configuration");
  const keys = JSON.parse(raw);
  const key = keys.default;
  if (typeof key !== "string" || !key) throw new Error("Missing default API key");
  return key;
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(origin) });
  if (req.method !== "POST") return respond({ error: "method_not_allowed" }, 405, origin);
  if (origin && !allowedOrigins.has(origin)) return respond({ error: "origin_not_allowed" }, 403, origin);

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const authHeader = req.headers.get("Authorization");
    if (!supabaseUrl || !authHeader?.startsWith("Bearer ")) {
      return respond({ error: "authentication_required" }, 401, origin);
    }
    const token = authHeader.slice("Bearer ".length);
    const userClient = createClient(supabaseUrl, defaultKey("SUPABASE_PUBLISHABLE_KEYS"), {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userError } = await userClient.auth.getUser(token);
    const user = userData?.user;
    if (userError || !user) return respond({ error: "invalid_session" }, 401, origin);

    const admin = createClient(supabaseUrl, defaultKey("SUPABASE_SECRET_KEYS"), {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") return respond({ error: "invalid_request" }, 400, origin);

    if (body.action === "start") {
      if (body.game_slug !== "block-blast") return respond({ error: "unknown_game" }, 404, origin);
      const { data: game, error: gameError } = await admin.from("games")
        .select("id").eq("slug", "block-blast").eq("is_active", true).maybeSingle();
      if (gameError) throw gameError;
      if (!game) return respond({ error: "game_not_available" }, 404, origin);
      const { data: run, error: runError } = await admin.from("game_sessions")
        .insert({ user_id: user.id, game_id: game.id })
        .select("id,started_at").single();
      if (runError) throw runError;
      return respond({ run_id: run.id, started_at: run.started_at }, 200, origin);
    }

    if (body.action === "submit") {
      if (typeof body.run_id !== "string" ||
          !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.run_id) ||
          !Number.isSafeInteger(body.score) || body.score < 0) {
        return respond({ error: "invalid_score_submission" }, 400, origin);
      }
      const { data, error } = await admin.rpc("finalize_block_blast_session", {
        p_run_id: body.run_id,
        p_user_id: user.id,
        p_score: body.score,
      });
      if (error) {
        const message = String(error.message || "");
        if (message.includes("score_exceeds_time_limit")) return respond({ error: "score_exceeds_time_limit" }, 422, origin);
        if (message.includes("run_too_short")) return respond({ error: "run_too_short" }, 422, origin);
        if (message.includes("run_expired")) return respond({ error: "run_expired" }, 410, origin);
        if (message.includes("run_not_found_or_already_finished")) return respond({ error: "run_not_found_or_already_finished" }, 409, origin);
        if (message.includes("invalid_score")) return respond({ error: "invalid_score" }, 400, origin);
        if (message.includes("wrong_game")) return respond({ error: "wrong_game" }, 400, origin);
        throw error;
      }
      return respond({ ok: true, result: data }, 200, origin);
    }
    return respond({ error: "unknown_action" }, 400, origin);
  } catch (error) {
    console.error("apes-block-blast-score error:", error instanceof Error ? error.message : "unknown");
    return respond({ error: "server_error" }, 500, origin);
  }
});
