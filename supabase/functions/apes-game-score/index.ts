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
    if (!body || typeof body !== "object") {
      return jsonResponse({ error: "invalid_request" }, 400);
    }

    if (body.action === "start") {
      if (body.game_slug !== "neo-meteor-dodge") {
        return jsonResponse({ error: "unknown_game" }, 404);
      }

      const { data: game, error: gameError } = await admin
        .from("games")
        .select("id")
        .eq("slug", body.game_slug)
        .eq("is_active", true)
        .maybeSingle();

      if (gameError) throw gameError;
      if (!game) return jsonResponse({ error: "game_not_available" }, 404);

      const { data: run, error: runError } = await admin
        .from("game_sessions")
        .insert({ user_id: user.id, game_id: game.id })
        .select("id, started_at")
        .single();

      if (runError) throw runError;
      return jsonResponse({ run_id: run.id, started_at: run.started_at });
    }

    if (body.action === "submit") {
      if (typeof body.run_id !== "string" ||
          !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.run_id) ||
          !Number.isSafeInteger(body.score) ||
          body.score < 0) {
        return jsonResponse({ error: "invalid_score_submission" }, 400);
      }

      const { data, error } = await admin.rpc("finalize_game_session", {
        p_run_id: body.run_id,
        p_user_id: user.id,
        p_score: body.score,
      });

      if (error) {
        const message = String(error.message || "");
        if (message.includes("score_exceeds_time_limit")) {
          return jsonResponse({ error: "score_exceeds_time_limit" }, 422);
        }
        if (message.includes("run_too_short")) {
          return jsonResponse({ error: "run_too_short" }, 422);
        }
        if (message.includes("run_expired")) {
          return jsonResponse({ error: "run_expired" }, 410);
        }
        if (message.includes("run_not_found_or_already_finished")) {
          return jsonResponse({ error: "run_not_found_or_already_finished" }, 409);
        }
        if (message.includes("invalid_score")) {
          return jsonResponse({ error: "invalid_score" }, 400);
        }
        throw error;
      }

      return jsonResponse({ ok: true, result: data });
    }

    return jsonResponse({ error: "unknown_action" }, 400);
  } catch (error) {
    console.error("apes-game-score error:", error instanceof Error ? error.message : "unknown");
    return jsonResponse({ error: "server_error" }, 500);
  }
});
