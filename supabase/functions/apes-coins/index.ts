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

    if (body.action === "set_username") {
      const username = typeof body.username === "string"
        ? body.username.trim().replace(/^@/, "").toLowerCase()
        : "";
      if (!/^[a-z0-9_]{3,20}$/.test(username)) {
        return jsonResponse({ error: "invalid_username" }, 400);
      }

      const { data, error } = await admin.from("profiles")
        .update({ username })
        .eq("id", user.id)
        .select("id,username,display_name")
        .maybeSingle();

      if (error?.code === "23505") {
        return jsonResponse({ error: "username_taken" }, 409);
      }
      if (error) throw error;
      if (!data) return jsonResponse({ error: "profile_not_found" }, 404);

      return jsonResponse({ ok: true, profile: data });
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



    if (body.action === "world_chat") {
      const { data: rows, error: chatError } = await admin
        .from("world_chat_messages")
        .select("id,user_id,recipient_user_id,content,message_type,coin_bucket,coin_amount,amount_received,request_status,created_at")
        .order("created_at", { ascending: false })
        .limit(50);
      if (chatError) throw chatError;

      const messagesNewestFirst = rows || [];
      const senderIds = [...new Set(messagesNewestFirst.map((row) => row.user_id))];
      let profiles: Array<{ id: string; display_name: string | null; username: string | null }> = [];
      if (senderIds.length) {
        const profileResult = await admin.from("profiles")
          .select("id,display_name,username").in("id", senderIds);
        if (profileResult.error) throw profileResult.error;
        profiles = profileResult.data || [];
      }
      const profileMap = new Map(profiles.map((profile) => [profile.id, profile]));
      const messages = messagesNewestFirst.reverse().map((row) => {
        const profile = profileMap.get(row.user_id);
        return {
          ...row,
          sender_name: profile?.display_name || profile?.username || "สมาชิก APES",
          sender_username: profile?.username || "",
        };
      });
      return jsonResponse({ ok: true, messages });
    }

    if (body.action === "post_chat") {
      const messageType = body.message_type;
      const content = typeof body.content === "string" ? body.content.trim() : "";
      if (!["message", "help_request"].includes(messageType) ||
          content.length < 1 || content.length > 400) {
        return jsonResponse({ error: "invalid_chat_message" }, 400);
      }

      const since = new Date(Date.now() - 60_000).toISOString();
      const { count, error: rateError } = await admin.from("world_chat_messages")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id).gte("created_at", since);
      if (rateError) throw rateError;
      if ((count || 0) >= 6) return jsonResponse({ error: "chat_rate_limited" }, 429);

      const message: Record<string, unknown> = {
        user_id: user.id,
        content,
        message_type: messageType,
      };
      if (messageType === "help_request") {
        const amount = body.coin_amount;
        const coinType = body.coin_type;
        const maximum = coinType === "gold" ? 1000 : 100000;
        if (!["silver", "gold"].includes(coinType) ||
            !Number.isSafeInteger(amount) || amount < 1 || amount > maximum) {
          return jsonResponse({ error: "invalid_help_request" }, 400);
        }
        message.coin_bucket = coinType === "gold" ? "paid" : "earned";
        message.coin_amount = amount;
        message.request_status = "open";
      }

      const { data, error } = await admin.from("world_chat_messages")
        .insert(message).select("id,created_at").single();
      if (error) throw error;
      return jsonResponse({ ok: true, message: data });
    }

    if (body.action === "close_help_request") {
      const messageId = body.message_id;
      if (typeof messageId !== "string" || !UUID_RE.test(messageId)) {
        return jsonResponse({ error: "invalid_help_request" }, 400);
      }
      const { data, error } = await admin.from("world_chat_messages")
        .update({ request_status: "closed", updated_at: new Date().toISOString() })
        .eq("id", messageId).eq("user_id", user.id)
        .eq("message_type", "help_request").eq("request_status", "open")
        .select("id").maybeSingle();
      if (error) throw error;
      if (!data) return jsonResponse({ error: "request_not_open" }, 409);
      return jsonResponse({ ok: true, message_id: data.id });
    }

    if (body.action === "send_coins") {
      const coinType = body.coin_type;
      if (!["silver", "gold"].includes(coinType)) {
        return jsonResponse({ error: "invalid_transfer_request" }, 400);
      }
      const coinBucket = coinType === "gold" ? "paid" : "earned";
      const maximum = coinType === "gold" ? 1000 : 100000;
      const amount = body.amount;
      if (!Number.isSafeInteger(amount) || amount < 1 || amount > maximum) {
        return jsonResponse({ error: "invalid_transfer_request" }, 400);
      }
      const requestMessageId = body.request_post_id == null ? null : body.request_post_id;
      if (requestMessageId !== null &&
          (typeof requestMessageId !== "string" || !UUID_RE.test(requestMessageId))) {
        return jsonResponse({ error: "invalid_transfer_request" }, 400);
      }

      let recipientUsername: string | null = null;
      if (requestMessageId === null) {
        recipientUsername = typeof body.recipient_username === "string"
          ? body.recipient_username.trim().replace(/^@/, "")
          : "";
        if (!/^[a-zA-Z0-9_]{3,20}$/.test(recipientUsername)) {
          return jsonResponse({ error: "invalid_recipient_username" }, 400);
        }
      }

      const idempotencyKey = body.idempotency_key;
      if (typeof idempotencyKey !== "string" ||
          idempotencyKey.length < 12 || idempotencyKey.length > 128) {
        return jsonResponse({ error: "invalid_transfer_request" }, 400);
      }
      const note = typeof body.note === "string" ? body.note.trim().slice(0, 160) : null;

      const { data, error } = await admin.rpc("transfer_member_coins", {
        p_sender_user_id: user.id,
        p_recipient_username: recipientUsername,
        p_coin_bucket: coinBucket,
        p_amount: amount,
        p_note: note,
        p_idempotency_key: idempotencyKey,
        p_request_message_id: requestMessageId,
      });
      if (error) {
        const message = String(error.message || "");
        const known = [
          "insufficient_silver", "insufficient_gold", "recipient_not_found",
          "self_transfer_not_allowed", "transfer_rate_limited", "request_not_open",
          "request_bucket_mismatch", "amount_exceeds_request", "invalid_recipient_username",
          "invalid_transfer_request", "idempotency_key_conflict", "wallet_not_found",
        ];
        const code = known.find((item) => message.includes(item));
        if (code) return jsonResponse({ error: code }, 422);
        throw error;
      }
      return jsonResponse({ ok: true, result: data });
    }

    async function requireTopupOwner() {
      const { data: roleRow, error: roleError } = await admin
        .from("coin_admins").select("admin_role").eq("user_id", user.id).maybeSingle();
      if (roleError) throw roleError;
      if (roleRow?.admin_role !== "owner") return false;
      return true;
    }

    function topupBonus(amount: number): number {
      return amount >= 5000 ? 10 : amount >= 1000 ? 5 : amount >= 100 ? 2 : 0;
    }

    if (body.action === "create_topup_order") {
      const amount = body.amount_thb;
      const key = body.idempotency_key;
      if (!Number.isSafeInteger(amount) || amount < 20 || amount > 100000) {
        return jsonResponse({ error: "invalid_topup_amount" }, 400);
      }
      if (typeof key !== "string" || !UUID_RE.test(key)) {
        return jsonResponse({ error: "invalid_idempotency_key" }, 400);
      }
      const { data: settings, error: settingsError } = await admin
        .from("coin_topup_settings").select("*").eq("id", 1).maybeSingle();
      if (settingsError) throw settingsError;
      if (!settings?.is_enabled) return jsonResponse({ error: "topup_unavailable" }, 503);
      if (settings.payment_method === "promptpay" && !settings.promptpay_id) {
        return jsonResponse({ error: "topup_payment_not_configured" }, 503);
      }
      if (settings.payment_method === "bank_transfer" &&
          (!settings.bank_name || !settings.account_name || !settings.account_number)) {
        return jsonResponse({ error: "topup_payment_not_configured" }, 503);
      }

      let { data: order, error: orderError } = await admin.from("coin_topup_orders")
        .insert({
          user_id: user.id,
          amount_thb: amount,
          base_gold: amount,
          bonus_gold: topupBonus(amount),
          status: "pending_payment",
          idempotency_key: key,
        })
        .select("id,amount_thb,base_gold,bonus_gold,total_gold,status,created_at,expires_at")
        .single();

      if (orderError?.code === "23505") {
        const existing = await admin.from("coin_topup_orders")
          .select("id,amount_thb,base_gold,bonus_gold,total_gold,status,created_at,expires_at")
          .eq("user_id", user.id).eq("idempotency_key", key).maybeSingle();
        if (existing.error) throw existing.error;
        if (!existing.data) throw orderError;
        if (Number(existing.data.amount_thb) !== amount) {
          return jsonResponse({ error: "idempotency_key_conflict" }, 409);
        }
        order = existing.data;
      } else if (orderError) {
        throw orderError;
      }

      return jsonResponse({
        ok: true,
        order,
        settings: {
          payment_method: settings.payment_method,
          bank_name: settings.bank_name,
          account_name: settings.account_name,
          account_number: settings.account_number,
          promptpay_id: settings.promptpay_id,
          instructions: settings.instructions,
        },
      });
    }

    if (body.action === "my_topup_orders") {
      const { error: expireError } = await admin.from("coin_topup_orders")
        .update({ status: "expired" })
        .eq("user_id", user.id).eq("status", "pending_payment").lte("expires_at", new Date().toISOString());
      if (expireError) throw expireError;
      const { data, error } = await admin.from("coin_topup_orders")
        .select("id,amount_thb,base_gold,bonus_gold,total_gold,status,created_at,expires_at,slip_submitted_at,reviewed_at,review_note")
        .eq("user_id", user.id).order("created_at", { ascending: false }).limit(20);
      if (error) throw error;
      return jsonResponse({ ok: true, orders: data || [] });
    }

    if (body.action === "submit_topup_slip") {
      const orderId = body.order_id;
      const objectPath = body.slip_object_path;
      if (typeof orderId !== "string" || !UUID_RE.test(orderId) ||
          typeof objectPath !== "string" || objectPath !== user.id + "/" + orderId + "/slip") {
        return jsonResponse({ error: "invalid_topup_slip" }, 400);
      }
      const { data: order, error: orderError } = await admin.from("coin_topup_orders")
        .select("id,user_id,status,expires_at,slip_object_path")
        .eq("id", orderId).eq("user_id", user.id).maybeSingle();
      if (orderError) throw orderError;
      if (!order) return jsonResponse({ error: "topup_order_not_found" }, 404);
      if (order.status === "pending_review" && order.slip_object_path === objectPath) {
        return jsonResponse({ ok: true, status: "pending_review" });
      }
      if (order.status !== "pending_payment") {
        return jsonResponse({ error: "topup_not_waiting_for_slip" }, 409);
      }
      if (new Date(order.expires_at).getTime() <= Date.now()) {
        await admin.from("coin_topup_orders").update({ status: "expired" }).eq("id", orderId).eq("status", "pending_payment");
        return jsonResponse({ error: "topup_order_expired" }, 409);
      }

      const { data: file, error: fileError } = await admin.storage.from("apes-topup-slips").download(objectPath);
      if (fileError || !file) return jsonResponse({ error: "topup_slip_file_not_found" }, 400);
      if (file.size > 5 * 1024 * 1024) return jsonResponse({ error: "topup_slip_too_large" }, 413);
      const mime = file.type || "";
      if (!["image/jpeg", "image/png", "image/webp"].includes(mime)) {
        return jsonResponse({ error: "topup_slip_invalid_type" }, 400);
      }
      const bytes = await file.arrayBuffer();
      const digest = await crypto.subtle.digest("SHA-256", bytes);
      const slipHash = Array.from(new Uint8Array(digest)).map((v) => v.toString(16).padStart(2, "0")).join("");
      const { data: updated, error: updateError } = await admin.from("coin_topup_orders")
        .update({
          status: "pending_review",
          slip_object_path: objectPath,
          slip_submitted_at: new Date().toISOString(),
          slip_sha256: slipHash,
        })
        .eq("id", orderId).eq("user_id", user.id).eq("status", "pending_payment")
        .select("id,status,slip_submitted_at").maybeSingle();
      if (updateError?.code === "23505") return jsonResponse({ error: "topup_slip_already_used" }, 409);
      if (updateError) throw updateError;
      if (!updated) return jsonResponse({ error: "topup_order_state_changed" }, 409);
      return jsonResponse({ ok: true, status: updated.status });
    }

    if (body.action === "owner_topup_dashboard") {
      if (!await requireTopupOwner()) return jsonResponse({ error: "owner_access_required" }, 403);
      const { error: expireError } = await admin.from("coin_topup_orders")
        .update({ status: "expired" })
        .eq("status", "pending_payment").lte("expires_at", new Date().toISOString());
      if (expireError) throw expireError;
      const [settingsResult, ordersResult] = await Promise.all([
        admin.from("coin_topup_settings").select("*").eq("id", 1).maybeSingle(),
        admin.from("coin_topup_orders")
          .select("id,user_id,amount_thb,base_gold,bonus_gold,total_gold,status,slip_object_path,slip_submitted_at,created_at")
          .eq("status", "pending_review").order("slip_submitted_at", { ascending: true }).limit(100),
      ]);
      if (settingsResult.error || ordersResult.error) throw settingsResult.error || ordersResult.error;
      const rows = ordersResult.data || [];
      const userIds = [...new Set(rows.map((row) => row.user_id))];
      let profiles: Array<{id:string;display_name:string|null;username:string|null}> = [];
      if (userIds.length) {
        const profileResult = await admin.from("profiles")
          .select("id,display_name,username").in("id", userIds);
        if (profileResult.error) throw profileResult.error;
        profiles = profileResult.data || [];
      }
      const profileMap = new Map(profiles.map((p) => [p.id, p]));
      const orders = await Promise.all(rows.map(async (row) => {
        let slip_url: string | null = null;
        if (row.slip_object_path) {
          const signed = await admin.storage.from("apes-topup-slips")
            .createSignedUrl(row.slip_object_path, 600);
          if (!signed.error) slip_url = signed.data.signedUrl;
        }
        const profile = profileMap.get(row.user_id);
        return {
          ...row,
          display_name: profile?.display_name || profile?.username || "สมาชิก APES",
          username: profile?.username || "",
          slip_url,
        };
      }));
      return jsonResponse({ ok: true, settings: settingsResult.data || null, orders });
    }

    if (body.action === "owner_save_topup_settings") {
      if (!await requireTopupOwner()) return jsonResponse({ error: "owner_access_required" }, 403);
      const method = body.payment_method;
      if (!["promptpay", "bank_transfer"].includes(method)) {
        return jsonResponse({ error: "invalid_topup_payment_method" }, 400);
      }
      const bankName = typeof body.bank_name === "string" ? body.bank_name.trim().slice(0, 80) : "";
      const accountName = typeof body.account_name === "string" ? body.account_name.trim().slice(0, 100) : "";
      const accountNumber = typeof body.account_number === "string" ? body.account_number.trim().slice(0, 40) : "";
      const promptpayId = typeof body.promptpay_id === "string" ? body.promptpay_id.replace(/[^0-9]/g, "").slice(0, 30) : "";
      const instructions = typeof body.instructions === "string" ? body.instructions.trim().slice(0, 500) : "";
      if (typeof body.is_enabled !== "boolean") return jsonResponse({ error: "invalid_topup_enabled" }, 400);
      if (body.is_enabled && method === "promptpay" && ![10, 13, 15].includes(promptpayId.length)) {
        return jsonResponse({ error: "promptpay_id_required" }, 400);
      }
      if (body.is_enabled && method === "bank_transfer" && (!bankName || !accountName || !accountNumber)) {
        return jsonResponse({ error: "bank_details_required" }, 400);
      }
      const { data, error } = await admin.from("coin_topup_settings").upsert({
        id: 1, payment_method: method, bank_name: bankName,
        account_name: accountName, account_number: accountNumber,
        promptpay_id: promptpayId, instructions, is_enabled: body.is_enabled,
        updated_by: user.id, updated_at: new Date().toISOString(),
      }, { onConflict: "id" }).select("*").single();
      if (error) throw error;
      const { error: auditError } = await admin.from("coin_admin_audit_logs").insert({
        actor_user_id: user.id, action: "topup_settings_updated",
        target_type: "coin_topup_settings", target_id: "1",
        details: { payment_method: method, is_enabled: body.is_enabled },
      });
      if (auditError) throw auditError;
      return jsonResponse({ ok: true, settings: data });
    }

    if (body.action === "owner_process_topup") {
      if (!await requireTopupOwner()) return jsonResponse({ error: "owner_access_required" }, 403);
      const orderId = body.order_id;
      const decision = body.decision;
      const reviewNote = typeof body.review_note === "string" ? body.review_note.trim().slice(0, 500) : "";
      if (typeof orderId !== "string" || !UUID_RE.test(orderId) ||
          !["approve", "reject"].includes(decision)) {
        return jsonResponse({ error: "invalid_topup_review" }, 400);
      }
      const rpc = decision === "approve" ? "approve_coin_topup" : "reject_coin_topup";
      const { data, error } = await admin.rpc(rpc, {
        p_order_id: orderId, p_admin_user_id: user.id, p_review_note: reviewNote,
      });
      if (error) {
        const message = String(error.message || "");
        const known = ["topup_order_not_found", "topup_not_pending_review",
          "topup_slip_required", "topup_credit_amount_invalid", "wallet_not_found",
          "admin_access_required"];
        const code = known.find((item) => message.includes(item));
        if (code) return jsonResponse({ error: code }, 409);
        throw error;
      }
      const { error: auditError } = await admin.from("coin_admin_audit_logs").insert({
        actor_user_id: user.id,
        action: decision === "approve" ? "coin_topup_approved" : "coin_topup_rejected",
        target_type: "coin_topup_order", target_id: orderId,
        details: { decision, review_note: reviewNote, result: data },
      });
      if (auditError) throw auditError;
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
