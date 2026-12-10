import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { checkAge35, APES_MINIMUM_AGE } from "../_shared/age_scan.ts";

const ALLOWED_ORIGIN = "https://apescom.github.io";

const corsHeaders = {
  "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
  "Content-Type": "application/json; charset=utf-8",
};

function reply(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders });
}


Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return reply({ ok: false, error: "method_not_allowed" }, 405);

  const origin = req.headers.get("origin");
  if (origin && origin !== ALLOWED_ORIGIN) return reply({ ok: false, error: "origin_not_allowed" }, 403);

  try {
    const url = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !anonKey || !serviceKey) throw new Error("server_configuration_missing");

    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    if (!token) return reply({ ok: false, error: "authentication_required" }, 401);

    const authClient = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: authData, error: authError } = await authClient.auth.getUser(token);
    if (authError || !authData.user) return reply({ ok: false, error: "invalid_session" }, 401);

    const admin = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await admin
      .from("member_private_details")
      .select("birth_date")
      .eq("user_id", authData.user.id)
      .maybeSingle();
    if (error) throw error;

    if (!data?.birth_date) {
      return reply({ ok: true, eligible: false, reason: "birth_date_required", minimum_age: MINIMUM_AGE });
    }

    const ageCheck = checkAge35(data.birth_date);
    return reply({
      ok: true,
      eligible: ageCheck.allowed,
      reason: ageCheck.reason === "minimum_age_35_required" ? "minimum_age_not_met" : ageCheck.reason,
      minimum_age: APES_MINIMUM_AGE,
    });
  } catch (error) {
    console.error("apes-age-gate:", error instanceof Error ? error.message : "unknown_error");
    return reply({ ok: false, error: "age_check_failed" }, 500);
  }
});
