import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const MINIMUM_AGE = 35;
const APES_EXECUTIVE_ROLE_KEYS = new Set([
  "executive",
  "web_auditor",
  "web_marketing",
  "web_accounting",
  "web_developer",
]);
const ALLOWED_ORIGINS = new Set(["https://apesone.com", "https://www.apesone.com", "https://apescom.github.io"]);

function corsHeaders(origin: string | null) {
  const allowedOrigin = origin && ALLOWED_ORIGINS.has(origin) ? origin : "https://apesone.com";
  return {
    "Access-Control-Allow-Origin": allowedOrigin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
    "Content-Type": "application/json; charset=utf-8",
  };
}
function reply(body: unknown, status = 200, origin: string | null = null) {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders(origin) });
}
function bangkokToday() {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const value = (type: string) => Number(parts.find((part) => part.type === type)?.value || 0);
  return { year: value("year"), month: value("month"), day: value("day") };
}
function checkAge35(birthDate: unknown): { allowed: boolean; reason: string } {
  if (typeof birthDate !== "string") return { allowed: false, reason: "birth_date_required" };
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthDate);
  if (!match) return { allowed: false, reason: "invalid_birth_date" };
  const year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (year < 1900 || parsed.getUTCFullYear() !== year || parsed.getUTCMonth() !== month - 1 || parsed.getUTCDate() !== day) return { allowed: false, reason: "invalid_birth_date" };
  const today = bangkokToday();
  if (year > today.year || (year === today.year && (month > today.month || (month === today.month && day > today.day)))) return { allowed: false, reason: "invalid_birth_date" };
  let age = today.year - year;
  if (today.month < month || (today.month === month && today.day < day)) age--;
  return { allowed: age >= MINIMUM_AGE, reason: age >= MINIMUM_AGE ? "eligible" : "minimum_age_not_met" };
}
Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") {
    if (origin && !ALLOWED_ORIGINS.has(origin)) return new Response("origin_not_allowed", { status: 403, headers: corsHeaders(null) });
    return new Response("ok", { headers: corsHeaders(origin) });
  }
  if (req.method !== "POST") return reply({ ok: false, error: "method_not_allowed" }, 405, origin);
  if (origin && !ALLOWED_ORIGINS.has(origin)) return reply({ ok: false, error: "origin_not_allowed" }, 403, origin);
  try {
    const url = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !anonKey || !serviceKey) throw new Error("server_configuration_missing");
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    if (!token) return reply({ ok: false, error: "authentication_required" }, 401, origin);
    const authClient = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: authData, error: authError } = await authClient.auth.getUser(token);
    if (authError || !authData.user) return reply({ ok: false, error: "invalid_session" }, 401, origin);
    const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await admin.from("member_private_details").select("birth_date").eq("user_id", authData.user.id).maybeSingle();
    if (error) throw error;
    if (!data?.birth_date) return reply({ ok: true, eligible: false, reason: "birth_date_required", minimum_age: MINIMUM_AGE }, 200, origin);
    const ageCheck = checkAge35(data.birth_date);
    if (!ageCheck.allowed) {
      return reply({
        ok: true, eligible: false, age_eligible: false, pass_granted: false,
        reason: ageCheck.reason, minimum_age: MINIMUM_AGE
      }, 200, origin);
    }
    const [
      { data: adminRow, error: adminRoleError },
      { data: webRoleRows, error: webRoleError },
      { data: requestRow, error: requestError }
    ] = await Promise.all([
      admin.from("coin_admins").select("admin_role").eq("user_id", authData.user.id).maybeSingle(),
      admin.from("apes_web_roles").select("role_key").eq("user_id", authData.user.id),
      admin.from("hidden_realm_access_requests").select("id,status,conversation_id")
        .eq("user_id", authData.user.id).order("created_at", { ascending: false }).limit(1).maybeSingle()
    ]);
    if (adminRoleError || webRoleError || requestError) {
      throw adminRoleError || webRoleError || requestError;
    }
    const hasExecutiveCrown = (webRoleRows || []).some((row) =>
      APES_EXECUTIVE_ROLE_KEYS.has(row.role_key)
    );
    const passExempt = ["owner", "finance", "moderator"].includes(adminRow?.admin_role || "") ||
      hasExecutiveCrown;
    let passGranted = passExempt;
    if (!passExempt) {
      const { data: passRow, error: passError } = await admin.from("hidden_realm_passes")
        .select("id").eq("user_id", authData.user.id).eq("is_active", true).maybeSingle();
      if (passError) throw passError;
      passGranted = !!passRow;
    }
    return reply({
      ok: true,
      eligible: passGranted,
      age_eligible: true,
      pass_granted: passGranted,
      pass_exempt: passExempt,
      reason: passGranted ? (passExempt ? "admin_pass_exempt" : "eligible") : "hidden_realm_pass_required",
      request_status: requestRow?.status || null,
      request_id: requestRow?.id || null,
      conversation_id: requestRow?.conversation_id || null,
      minimum_age: MINIMUM_AGE
    }, 200, origin);
  } catch (error) {
    console.error("apes-age-gate:", error instanceof Error ? error.message : "unknown_error");
    return reply({ ok: false, error: "age_check_failed" }, 500, origin);
  }
});