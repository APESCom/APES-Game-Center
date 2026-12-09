import { createClient } from "npm:@supabase/supabase-js@2";
import { AccessToken } from "npm:livekit-server-sdk@2.20.1";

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
  const livekitUrl = Deno.env.get("LIVEKIT_URL");
  const livekitApiKey = Deno.env.get("LIVEKIT_API_KEY");
  const livekitApiSecret = Deno.env.get("LIVEKIT_API_SECRET");

  if (!supabaseUrl) return json(500, { error: "supabase_function_environment_missing" });
  if (!livekitUrl || !livekitApiKey || !livekitApiSecret) {
    return json(503, { error: "LiveKit is not configured. Add LIVEKIT_URL, LIVEKIT_API_KEY and LIVEKIT_API_SECRET to Supabase Edge Function Secrets." });
  }

  try {
    const supabase = createClient(supabaseUrl, publishableKey, {
      auth: { autoRefreshToken: false, persistSession: false },
      global: { headers: { Authorization: authorization } },
    });

    const { data: userData, error: userError } = await supabase.auth.getUser();
    const user = userData?.user;
    if (userError || !user) return json(401, { error: "invalid_or_expired_session" });

    const body = await req.json().catch(() => ({}));
    const postId = String(body?.postId || "");
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(postId)) {
      return json(400, { error: "invalid_post_id" });
    }

    const { data: post, error: postError } = await supabase
      .from("community_feed_posts")
      .select("id,author_id,post_type,live_room_name,live_status")
      .eq("id", postId)
      .maybeSingle();

    if (postError) return json(403, { error: "cannot_access_live_post", detail: postError.message });
    if (!post || post.post_type !== "live" || !post.live_room_name) return json(404, { error: "live_session_not_found" });
    if (post.live_status !== "live") return json(410, { error: "live_session_has_ended" });

    const canPublish = post.author_id === user.id;
    const token = new AccessToken(livekitApiKey, livekitApiSecret, {
      identity: user.id,
      name: String(user.user_metadata?.display_name || user.email?.split("@")[0] || "APES Member").slice(0, 80),
      ttl: "15m",
    });
    token.addGrant({
      roomJoin: true,
      room: post.live_room_name,
      canPublish,
      canSubscribe: true,
      canPublishData: false,
    });

    const jwt = await token.toJwt();
    return json(200, { url: livekitUrl, token: jwt, canPublish });
  } catch (error) {
    console.error("apes-livekit-token:", error);
    return json(500, { error: error instanceof Error ? error.message : "live_token_error" });
  }
});