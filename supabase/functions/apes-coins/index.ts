import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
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

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ error: "method_not_allowed" }, 405);

  const origin = req.headers.get("origin");
  if (origin && !["https://apesone.com","https://www.apesone.com","https://apescom.github.io"].includes(origin)) {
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

    if (body.action === "wallet") {
      const [walletResult, ledgerResult, orderResult, redemptionResult, rewardResult, packageResult] =
        await Promise.all([
          admin.from("wallets")
            .select("balance, earned_balance, paid_balance, promo_balance, legacy_balance, updated_at")
            .eq("user_id", user.id).maybeSingle(),
          admin.from("coin_ledger")
            .select("id, bucket, amount, entry_type, description, created_at")
            .eq("user_id", user.id).order("created_at", { ascending: false }).limit(15),
          admin.from("coin_orders")
            .select("id, package_title, amount_thb, currency, paid_coins, bonus_coins, status, created_at, paid_at")
            .eq("user_id", user.id).order("created_at", { ascending: false }).limit(10),
          admin.from("reward_redemptions")
            .select("id, quantity, status, coins_spent, coupon_code, redeemed_at, expires_at, rewards(title, reward_kind, discount_amount, minimum_purchase)")
            .eq("user_id", user.id).order("created_at", { ascending: false }).limit(10),
          admin.from("rewards")
            .select("id, title, description, image_url, coin_cost, stock, reward_kind, discount_amount, minimum_purchase, valid_days")
            .eq("is_active", true).order("coin_cost", { ascending: true }).limit(30),
          admin.from("coin_packages")
            .select("id, package_code, title, description, price_thb, paid_coins, bonus_coins")
            .eq("is_active", true).order("sort_order", { ascending: true }).limit(20),
        ]);

      const firstError = walletResult.error || ledgerResult.error || orderResult.error ||
        redemptionResult.error || rewardResult.error || packageResult.error;
      if (firstError) throw firstError;

      return jsonResponse({
        ok: true,
        wallet: walletResult.data || null,
        ledger: ledgerResult.data || [],
        orders: orderResult.data || [],
        redemptions: redemptionResult.data || [],
        rewards: rewardResult.data || [],
        packages: packageResult.data || [],
      });
    }

    if (body.action === "redeem_reward") {
      if (typeof body.reward_id !== "string" || !UUID_RE.test(body.reward_id)) {
        return jsonResponse({ error: "invalid_reward_id" }, 400);
      }
      const quantity = body.quantity === undefined ? 1 : body.quantity;
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10) {
        return jsonResponse({ error: "invalid_quantity" }, 400);
      }
      const idempotencyKey = typeof body.idempotency_key === "string"
        ? body.idempotency_key
        : crypto.randomUUID();

      if (idempotencyKey.length < 12 || idempotencyKey.length > 128) {
        return jsonResponse({ error: "invalid_idempotency_key" }, 400);
      }

      const { data, error } = await admin.rpc("redeem_coin_reward", {
        p_user_id: user.id,
        p_reward_id: body.reward_id,
        p_quantity: quantity,
        p_idempotency_key: idempotencyKey,
      });

      if (error) {
        const message = String(error.message || "");
        const known = [
          "insufficient_coins", "reward_unavailable", "reward_out_of_stock",
          "wallet_not_found", "invalid_redemption_request",
        ];
        const code = known.find((item) => message.includes(item));
        if (code) return jsonResponse({ error: code }, 422);
        throw error;
      }
      return jsonResponse({ ok: true, result: data });
    }

    if (body.action === "create_order") {
      // Checkout is intentionally unavailable until a merchant-approved provider,
      // its credentials, and the matching signed-webhook adapter are configured.
      return jsonResponse({ error: "payment_provider_not_configured" }, 503);
    }

    return jsonResponse({ error: "unknown_action" }, 400);
  } catch (error) {
    console.error("apes-coins error:", error instanceof Error ? error.message : "unknown");
    return jsonResponse({ error: "server_error" }, 500);
  }
});
