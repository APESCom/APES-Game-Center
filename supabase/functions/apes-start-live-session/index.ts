import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

function json(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json(405, { error: "method_not_allowed" });
  const authorization = req.headers.get("Authorization") || "";
  if (!authorization.startsWith("Bearer ")) return json(401, { error: "authentication_required" });

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const publishableKey = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY")
    || "sb_publishable_ivNMNX9_Sl-wrBONFbvE_Q_linepRyq";
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const livekitUrl = Deno.env.get("LIVEKIT_URL");
  const livekitApiKey = Deno.env.get("LIVEKIT_API_KEY");
  const livekitApiSecret = Deno.env.get("LIVEKIT_API_SECRET");

  if (!supabaseUrl || !serviceRoleKey) return json(500, { error: "server_environment_missing" });
  if (!livekitUrl || !livekitApiKey || !livekitApiSecret) {
    return json(503, { error: "LiveKit is not configured. Add LIVEKIT_URL, LIVEKIT_API_KEY and LIVEKIT_API_SECRET to Supabase Edge Function Secrets." });
  }

  try {
    const userClient = createClient(supabaseUrl, publishableKey, {
      auth: { autoRefreshToken: false, persistSession: false },
      global: { headers: { Authorization: authorization } },
    });
    const { data: userData, error: userError } = await userClient.auth.getUser();
    const user = userData?.user;
    if (userError || !user) return json(401, { error: "invalid_or_expired_session" });

    const body = await req.json().catch(() => ({}));
    const title = String(body?.title || "").trim();
    if (!title || title.length > 150) return json(400, { error: "live_title_required_and_must_be_150_characters_or_less" });

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: existing, error: existingError } = await adminClient
      .from("community_feed_posts")
      .select("id")
      .eq("author_id", user.id)
      .eq("post_type", "live")
      .eq("live_status", "live")
      .limit(1);
    if (existingError) return json(500, { error: "could_not_check_existing_live_session" });
    if (existing?.length) return json(409, { error: "You already have an active live stream. End it before starting another." });

    const { data: post, error: insertError } = await adminClient
      .from("community_feed_posts")
      .insert({
        author_id: user.id,
        body: title,
        audience: "public",
        post_type: "live",
        live_room_name: "apes-" + crypto.randomUUID(),
        live_status: "live",
      })
      .select("id,author_id,body,audience,post_type,live_room_name,live_status,created_at")
      .single();

    if (insertError) {
      if (insertError.code === "23505") return json(409, { error: "You already have an active live stream." });
      return json(500, { error: "could_not_create_live_session", detail: insertError.message });
    }
    return json(200, { post });
  } catch (error) {
    console.error("apes-start-live-session:", error);
    return json(500, { error: error instanceof Error ? error.message : "start_live_error" });
  }
});