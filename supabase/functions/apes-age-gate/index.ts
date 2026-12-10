import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const ALLOWED_ORIGIN = "https://apescom.github.io";
const MINIMUM_AGE = 35;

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

function bangkokToday() {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const get = (type: string) => parts.find((part) => part.type === type)?.value || "";
  return { year: Number(get("year")), month: Number(get("month")), day: Number(get("day")) };
}

function calculateAge(birthDate: string) {
  if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(birthDate)) return null;
  const [year, month, day] = birthDate.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  const today = bangkokToday();
  if (year < 1900 || year > today.year || (year === today.year && (month > today.month || (month === today.month && day > today.day)))) return null;
  let age = today.year - year;
  if (today.month < month || (today.month === month && today.day < day)) age -= 1;
  return age;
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

    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\\s+/i, "");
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

    const age = calculateAge(String(data.birth_date));
    if (age === null) {
      return reply({ ok: true, eligible: false, reason: "invalid_birth_date", minimum_age: MINIMUM_AGE });
    }

    return reply({
      ok: true,
      eligible: age >= MINIMUM_AGE,
      reason: age >= MINIMUM_AGE ? "eligible" : "minimum_age_not_met",
      minimum_age: MINIMUM_AGE,
    });
  } catch (error) {
    console.error("apes-age-gate:", error instanceof Error ? error.message : "unknown_error");
    return reply({ ok: false, error: "age_check_failed" }, 500);
  }
});
