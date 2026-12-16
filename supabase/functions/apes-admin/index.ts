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

function text(value: unknown, max = 500): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}
function integer(value: unknown, min: number, max: number): number | null {
  const n = Number(value);
  return Number.isSafeInteger(n) && n >= min && n <= max ? n : null;
}
function money(value: unknown, min: number, max: number): number | null {
  const n = Number(value);
  return Number.isFinite(n) && n >= min && n <= max ? Math.round(n * 100) / 100 : null;
}
function isUuid(value: unknown): value is string {
  return typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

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

    const [{ data: adminRow, error: roleError }, { data: webRoleRows, error: webRoleError }] = await Promise.all([
      admin.from("coin_admins").select("admin_role").eq("user_id", user.id).maybeSingle(),
      admin.from("apes_web_roles").select("role_key").eq("user_id", user.id),
    ]);
    if (roleError) throw roleError;
    if (webRoleError) throw webRoleError;
    const webRoleKeys = new Set((webRoleRows || []).map((row) => row.role_key));
    if (!adminRow && webRoleKeys.size === 0) return jsonResponse({ error: "admin_access_required" }, 403);

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object" || typeof body.action !== "string") {
      return jsonResponse({ error: "invalid_request" }, 400);
    }

    const ownerOnly = new Set([
      "dashboard", "update_game_rule", "save_reward", "toggle_reward",
      "save_package", "set_admin_role", "find_member", "new_member_registrations",
    ]);
    if (ownerOnly.has(body.action) && adminRow?.admin_role !== "owner") {
      return jsonResponse({ error: "owner_access_required" }, 403);
    }
    const communityModeratorActions = new Set(["community_reports", "review_community_report"]);
    if (communityModeratorActions.has(body.action) && !["owner", "moderator"].includes(adminRow?.admin_role) && !webRoleKeys.has("web_auditor")) {
      return jsonResponse({ error: "community_admin_role_required" }, 403);
    }

    async function audit(action: string, targetType: string, targetId: string | null, details: Record<string, unknown>) {
      const { error } = await admin.from("coin_admin_audit_logs").insert({
        actor_user_id: user.id,
        action,
        target_type: targetType,
        target_id: targetId,
        details,
      });
      if (error) throw error;
    }

    if (body.action === "my_web_roles") {
      return jsonResponse({
        ok: true,
        is_owner: adminRow?.admin_role === "owner",
        roles: Array.from(webRoleKeys).filter((key) => [
          "web_auditor", "web_marketing", "web_accounting", "web_developer",
        ].includes(key)),
      });
    }

    const isOwner = adminRow?.admin_role === "owner";
    const canMarket = isOwner || webRoleKeys.has("web_marketing");
    const canAccount = isOwner || webRoleKeys.has("web_accounting");
    const canDiagnose = isOwner || webRoleKeys.has("web_developer");

    if (body.action === "marketing_list" || body.action === "marketing_save" ||
        body.action === "marketing_archive") {
      if (!canMarket) return jsonResponse({ error: "web_marketing_role_required" }, 403);

      if (body.action === "marketing_list") {
        const { data, error } = await admin.from("apes_site_promotions")
          .select("id,title,description,image_url,target_url,sort_order,starts_at,ends_at,is_active,created_at,updated_at")
          .order("sort_order").order("created_at", { ascending: false }).limit(100);
        if (error) throw error;
        return jsonResponse({ ok: true, promotions: data || [] });
      }

      if (body.action === "marketing_archive") {
        if (!isUuid(body.promotion_id)) return jsonResponse({ error: "invalid_promotion_id" }, 400);
        const { data, error } = await admin.from("apes_site_promotions")
          .update({ is_active: false, updated_by: user.id, updated_at: new Date().toISOString() })
          .eq("id", body.promotion_id)
          .select("id,title,is_active").maybeSingle();
        if (error) throw error;
        if (!data) return jsonResponse({ error: "promotion_not_found" }, 404);
        await audit("website_promotion_archived", "website_promotion", data.id, {});
        return jsonResponse({ ok: true, promotion: data });
      }

      const id = body.id === undefined || body.id === null || body.id === "" ? null : body.id;
      if (id !== null && !isUuid(id)) return jsonResponse({ error: "invalid_promotion_id" }, 400);
      const title = text(body.title, 120);
      const description = text(body.description, 1000);
      const imageUrl = text(body.image_url, 2048) || null;
      const targetUrl = text(body.target_url, 2048) || null;
      const sortOrder = integer(body.sort_order ?? 100, 0, 10000);
      const startsAt = body.starts_at ? new Date(body.starts_at) : null;
      const endsAt = body.ends_at ? new Date(body.ends_at) : null;
      const validUrl = (value: string | null) => !value || /^https?:\/\//i.test(value);
      if (!title || sortOrder === null || !validUrl(imageUrl) || !validUrl(targetUrl) ||
          (body.starts_at && (!startsAt || !Number.isFinite(startsAt.getTime()))) ||
          (body.ends_at && (!endsAt || !Number.isFinite(endsAt.getTime()))) ||
          (startsAt && endsAt && endsAt <= startsAt) ||
          (body.is_active !== undefined && typeof body.is_active !== "boolean")) {
        return jsonResponse({ error: "invalid_promotion" }, 400);
      }
      const values = {
        title, description, image_url: imageUrl, target_url: targetUrl, sort_order: sortOrder,
        starts_at: startsAt?.toISOString() || null, ends_at: endsAt?.toISOString() || null,
        is_active: body.is_active === true, updated_by: user.id, updated_at: new Date().toISOString(),
      };
      const saved = id
        ? await admin.from("apes_site_promotions").update(values).eq("id", id)
            .select("id,title,description,image_url,target_url,sort_order,starts_at,ends_at,is_active,updated_at").maybeSingle()
        : await admin.from("apes_site_promotions").insert({ ...values, created_by: user.id })
            .select("id,title,description,image_url,target_url,sort_order,starts_at,ends_at,is_active,created_at,updated_at").single();
      if (saved.error) throw saved.error;
      if (!saved.data) return jsonResponse({ error: "promotion_not_found" }, 404);
      await audit(id ? "website_promotion_updated" : "website_promotion_created", "website_promotion", saved.data.id, {
        is_active: saved.data.is_active, sort_order: saved.data.sort_order,
      });
      return jsonResponse({ ok: true, promotion: saved.data });
    }

    if (body.action === "accounting_report") {
      if (!canAccount) return jsonResponse({ error: "web_accounting_role_required" }, 403);
      const startDate = text(body.start_date, 10);
      const endDate = text(body.end_date, 10);
      const datePattern = /^\d{4}-\d{2}-\d{2}$/;
      if (!datePattern.test(startDate) || !datePattern.test(endDate) ||
          Number.isNaN(Date.parse(startDate + "T00:00:00Z")) ||
          Number.isNaN(Date.parse(endDate + "T00:00:00Z")) ||
          endDate < startDate ||
          (Date.parse(endDate + "T00:00:00Z") - Date.parse(startDate + "T00:00:00Z")) > 366 * 86400000) {
        return jsonResponse({ error: "invalid_report_date_range" }, 400);
      }
      const [coinRows, treasuryRows, topupRows] = await Promise.all([
        admin.from("apes_web_accounting_coin_summary")
          .select("report_date,bucket,entry_type,entries,net_amount,credit_amount,debit_amount")
          .gte("report_date", startDate).lte("report_date", endDate)
          .order("report_date").limit(5000),
        admin.from("apes_web_accounting_treasury_summary")
          .select("report_date,source_category,entry_type,entries,net_gold,net_silver")
          .gte("report_date", startDate).lte("report_date", endDate)
          .order("report_date").limit(5000),
        admin.from("apes_web_accounting_topup_summary")
          .select("report_date,status,orders,amount_thb,total_gold")
          .gte("report_date", startDate).lte("report_date", endDate)
          .order("report_date").limit(5000),
      ]);
      const reportError = coinRows.error || treasuryRows.error || topupRows.error;
      if (reportError) throw reportError;
      return jsonResponse({
        ok: true, start_date: startDate, end_date: endDate, read_only: true,
        privacy: "aggregate_only_no_member_identifiers",
        coin_ledger: coinRows.data || [],
        treasury_ledger: treasuryRows.data || [],
        topups: topupRows.data || [],
      });
    }

    if (body.action === "developer_diagnostics") {
      if (!canDiagnose) return jsonResponse({ error: "web_developer_role_required" }, 403);
      const checks = await Promise.all([
        admin.from("profiles").select("id", { count: "exact", head: true }),
        admin.from("games").select("id", { count: "exact", head: true }),
        admin.from("coin_ledger").select("id", { count: "exact", head: true }),
        admin.from("apes_web_roles").select("user_id", { count: "exact", head: true }),
        admin.from("community_group_post_reports").select("id", { count: "exact", head: true }).eq("status", "pending"),
        admin.from("apes_site_promotions").select("id", { count: "exact", head: true }).eq("is_active", true),
      ]);
      const labels = ["profiles", "games", "coin_ledger", "website_roles", "pending_community_reports", "active_promotions"];
      const failed = checks.map((result, index) => result.error ? labels[index] : null).filter(Boolean);
      return jsonResponse({
        ok: failed.length === 0,
        checked_at: new Date().toISOString(),
        environment: "production",
        permissions: "read_only_diagnostics_no_deploy_no_code_mutation_no_financial_details",
        checks: labels.map((label, index) => ({
          name: label, status: checks[index].error ? "error" : "ok",
          count: checks[index].error ? null : checks[index].count || 0,
        })),
        failed_checks: failed,
      });
    }

    if (body.action === "community_reports") {
      const statusFilter = text(body.status || "pending", 20);
      const limit = integer(body.limit ?? 50, 1, 100);
      if (!["pending", "resolved", "dismissed", "all"].includes(statusFilter) || limit === null) {
        return jsonResponse({ error: "invalid_community_report_filter" }, 400);
      }

      let reportQuery = admin.from("community_group_post_reports")
        .select("id,post_id,group_id,reporter_id,reported_user_id,reason,details,post_body_snapshot,group_name_snapshot,status,admin_note,reviewed_by,reviewed_at,created_at")
        .order("created_at", { ascending: false })
        .limit(limit);
      if (statusFilter !== "all") reportQuery = reportQuery.eq("status", statusFilter);

      const [reports, pendingCount, resolvedCount, dismissedCount] = await Promise.all([
        reportQuery,
        admin.from("community_group_post_reports").select("id", { count: "exact", head: true }).eq("status", "pending"),
        admin.from("community_group_post_reports").select("id", { count: "exact", head: true }).eq("status", "resolved"),
        admin.from("community_group_post_reports").select("id", { count: "exact", head: true }).eq("status", "dismissed"),
      ]);
      const queryError = reports.error || pendingCount.error || resolvedCount.error || dismissedCount.error;
      if (queryError) throw queryError;

      const userIds = Array.from(new Set((reports.data || []).flatMap((row) =>
        [row.reporter_id, row.reported_user_id].filter((id): id is string => Boolean(id))
      )));
      let profiles: Array<{ id: string; display_name: string | null; username: string | null }> = [];
      if (userIds.length) {
        const { data, error } = await admin.from("profiles")
          .select("id,display_name,username").in("id", userIds);
        if (error) throw error;
        profiles = data || [];
      }
      const profileMap = new Map(profiles.map((profile) => [
        profile.id, profile.display_name || profile.username || "สมาชิก APES",
      ]));

      return jsonResponse({
        ok: true,
        role: adminRow?.admin_role || (webRoleKeys.has("web_auditor") ? "web_auditor" : "website_role"),
        reports: (reports.data || []).map((row) => ({
          ...row,
          reporter_name: profileMap.get(row.reporter_id) || "สมาชิก APES",
          reported_user_name: row.reported_user_id
            ? profileMap.get(row.reported_user_id) || "สมาชิก APES" : "ไม่พบข้อมูลบัญชี",
        })),
        counts: {
          pending: pendingCount.count || 0,
          resolved: resolvedCount.count || 0,
          dismissed: dismissedCount.count || 0,
        },
      });
    }

    if (body.action === "review_community_report") {
      const reportId = body.report_id;
      const decision = body.decision;
      const adminNote = text(body.admin_note, 1000) || null;
      if (!isUuid(reportId) || !["resolved", "dismissed"].includes(decision)) {
        return jsonResponse({ error: "invalid_community_report_decision" }, 400);
      }
      const { data, error } = await admin.from("community_group_post_reports")
        .update({
          status: decision,
          admin_note: adminNote,
          reviewed_by: user.id,
          reviewed_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq("id", reportId)
        .eq("status", "pending")
        .select("id,status,reviewed_by,reviewed_at,admin_note")
        .maybeSingle();
      if (error) throw error;
      if (!data) return jsonResponse({ error: "community_report_not_pending" }, 409);
      await audit("community_post_report_" + decision, "community_group_post_report", reportId, {
        decision, admin_note: adminNote,
      });
      return jsonResponse({ ok: true, report: data });
    }

    if (body.action === "new_member_registrations") {
      const page = integer(body.page ?? 0, 0, 100000);
      const limit = integer(body.limit ?? 50, 1, 50);
      if (page === null || limit === null) return jsonResponse({ error: "member_list_invalid_page" }, 400);
      const offset = page * limit;
      if (!Number.isSafeInteger(offset) || offset > 5000000) return jsonResponse({ error: "member_list_invalid_page" }, 400);
      const { data, error, count } = await admin.from("profiles")
        .select("id,display_name,username,created_at", { count: "exact" })
        .order("created_at", { ascending: false }).order("id", { ascending: false }).range(offset, offset + limit - 1);
      if (error) throw error;
      const totalCount = count || 0;
      await audit("new_member_registration_list_viewed", "member_directory", null, {
        page, page_size: limit, returned: (data || []).length,
      });
      return jsonResponse({
        ok: true,
        members: (data || []).map((row) => ({
          id: row.id, display_name: row.display_name || null,
          username: row.username || null, created_at: row.created_at,
        })),
        page, page_size: limit, total_count: totalCount,
        total_pages: Math.max(1, Math.ceil(totalCount / limit)),
      });
    }

    if (body.action === "dashboard") {
      const [games, rewards, packages, admins, orders, redemptions, auditRows] = await Promise.all([
        admin.from("games")
          .select("id,slug,title,is_active,game_reward_rules(id,points_per_coin,per_run_coin_limit,daily_coin_limit,is_enabled,updated_at)")
          .order("title"),
        admin.from("rewards")
          .select("id,title,description,coin_cost,stock,is_active,reward_kind,discount_amount,minimum_purchase,valid_days,created_at")
          .order("created_at", { ascending: false }).limit(100),
        admin.from("coin_packages")
          .select("id,package_code,title,description,price_thb,paid_coins,bonus_coins,is_active,sort_order,updated_at")
          .order("sort_order").order("price_thb"),
        admin.from("coin_admins")
          .select("user_id,admin_role,created_at")
          .order("created_at"),
        admin.from("coin_orders").select("id", { count: "exact", head: true }),
        admin.from("reward_redemptions").select("id", { count: "exact", head: true }),
        admin.from("coin_admin_audit_logs")
          .select("id,action,target_type,target_id,details,created_at")
          .order("created_at", { ascending: false }).limit(15),
      ]);
      const queryError = games.error || rewards.error || packages.error || admins.error ||
        orders.error || redemptions.error || auditRows.error;
      if (queryError) throw queryError;

      const adminUsers = await Promise.all((admins.data || []).map(async (row) => {
        const { data } = await admin.auth.admin.getUserById(row.user_id);
        return {
          user_id: row.user_id,
          admin_role: row.admin_role,
          created_at: row.created_at,
          email: data?.user?.email || "",
        };
      }));

      return jsonResponse({
        ok: true,
        role: adminRow.admin_role,
        games: games.data || [],
        rewards: rewards.data || [],
        packages: packages.data || [],
        admins: adminUsers,
        metrics: {
          order_count: orders.count || 0,
          redemption_count: redemptions.count || 0,
          active_rewards: (rewards.data || []).filter((x) => x.is_active).length,
          active_packages: (packages.data || []).filter((x) => x.is_active).length,
        },
        audit: auditRows.data || [],
      });
    }

    if (body.action === "update_game_rule") {
      if (!isUuid(body.game_id)) return jsonResponse({ error: "invalid_game_id" }, 400);
      const points = integer(body.points_per_coin, 1, 100000);
      const perRun = integer(body.per_run_coin_limit, 1, 100);
      const daily = integer(body.daily_coin_limit, 1, 1000);
      if (points === null || perRun === null || daily === null || daily < perRun ||
          typeof body.is_enabled !== "boolean") {
        return jsonResponse({ error: "invalid_game_rule" }, 400);
      }
      const { data, error } = await admin.from("game_reward_rules")
        .upsert({
          game_id: body.game_id,
          points_per_coin: points,
          per_run_coin_limit: perRun,
          daily_coin_limit: daily,
          is_enabled: body.is_enabled,
          updated_at: new Date().toISOString(),
        }, { onConflict: "game_id" })
        .select("id,game_id,points_per_coin,per_run_coin_limit,daily_coin_limit,is_enabled,updated_at")
        .single();
      if (error) throw error;
      await audit("game_reward_rule_updated", "game", body.game_id, {
        points_per_coin: points, per_run_coin_limit: perRun,
        daily_coin_limit: daily, is_enabled: body.is_enabled,
      });
      return jsonResponse({ ok: true, rule: data });
    }

    if (body.action === "save_reward") {
      const id = body.id === undefined || body.id === null || body.id === "" ? null : body.id;
      if (id !== null && !isUuid(id)) return jsonResponse({ error: "invalid_reward_id" }, 400);
      const title = text(body.title, 120);
      const description = text(body.description, 1000) || null;
      const kind = body.reward_kind;
      const coinCost = integer(body.coin_cost, 1, 1000000);
      const minPurchase = money(body.minimum_purchase ?? 0, 0, 1000000);
      const validDays = integer(body.valid_days ?? 30, 1, 365);
      const stock = body.stock === "" || body.stock === null || body.stock === undefined
        ? null : integer(body.stock, 0, 100000);
      const discount = kind === "discount_fixed" ? money(body.discount_amount, 0.01, 1000000) : null;
      if (!title || coinCost === null || minPurchase === null || validDays === null ||
          (stock === null && body.stock !== "" && body.stock !== null && body.stock !== undefined) ||
          !["item", "discount_fixed"].includes(kind) ||
          (kind === "discount_fixed" && discount === null)) {
        return jsonResponse({ error: "invalid_reward" }, 400);
      }
      const values = {
        title, description, reward_kind: kind, coin_cost: coinCost,
        discount_amount: discount, minimum_purchase: minPurchase,
        valid_days: validDays, stock,
        is_active: body.is_active === true,
      };
      const result = id
        ? await admin.from("rewards").update(values).eq("id", id).select("*").single()
        : await admin.from("rewards").insert(values).select("*").single();
      if (result.error) throw result.error;
      await audit(id ? "reward_updated" : "reward_created", "reward", result.data.id, {
        title, reward_kind: kind, coin_cost: coinCost, is_active: values.is_active,
      });
      return jsonResponse({ ok: true, reward: result.data });
    }

    if (body.action === "toggle_reward") {
      if (!isUuid(body.reward_id) || typeof body.is_active !== "boolean") {
        return jsonResponse({ error: "invalid_reward_status" }, 400);
      }
      const { data, error } = await admin.from("rewards")
        .update({ is_active: body.is_active })
        .eq("id", body.reward_id)
        .select("id,title,is_active")
        .single();
      if (error) throw error;
      await audit("reward_status_changed", "reward", data.id, { is_active: data.is_active });
      return jsonResponse({ ok: true, reward: data });
    }

    if (body.action === "save_package") {
      const id = body.id === undefined || body.id === null || body.id === "" ? null : body.id;
      if (id !== null && !isUuid(id)) return jsonResponse({ error: "invalid_package_id" }, 400);
      const code = text(body.package_code, 40).toLowerCase();
      const title = text(body.title, 120);
      const description = text(body.description, 1000) || null;
      const price = money(body.price_thb, 0.01, 100000);
      const paidCoins = integer(body.paid_coins, 1, 1000000);
      const bonusCoins = integer(body.bonus_coins ?? 0, 0, 1000000);
      if (!/^[a-z0-9][a-z0-9-]{2,39}$/.test(code) || !title || price === null ||
          paidCoins === null || bonusCoins === null) {
        return jsonResponse({ error: "invalid_package" }, 400);
      }
      const values = {
        package_code: code, title, description, price_thb: price,
        paid_coins: paidCoins, bonus_coins: bonusCoins,
        is_active: false,
        updated_at: new Date().toISOString(),
      };
      const result = id
        ? await admin.from("coin_packages").update(values).eq("id", id).select("*").single()
        : await admin.from("coin_packages").insert(values).select("*").single();
      if (result.error) throw result.error;
      await audit(id ? "coin_package_updated_inactive" : "coin_package_created_inactive", "coin_package", result.data.id, {
        package_code: code, price_thb: price, paid_coins: paidCoins, bonus_coins: bonusCoins,
        is_active: false,
      });
      return jsonResponse({ ok: true, package: result.data, note: "Package saved inactive; payment provider is not configured." });
    }

    if (body.action === "find_member") {
      const email = text(body.email, 254).toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return jsonResponse({ error: "invalid_email" }, 400);
      }
      for (let page = 1; page <= 20; page++) {
        const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
        if (error) throw error;
        const found = (data.users || []).find((item) => (item.email || "").toLowerCase() === email);
        if (found) {
          const { data: profile } = await admin.from("profiles")
            .select("display_name,username").eq("id", found.id).maybeSingle();
          return jsonResponse({
            ok: true,
            member: {
              user_id: found.id,
              email: found.email,
              display_name: profile?.display_name || profile?.username || "",
            },
          });
        }
        if (!data.users || data.users.length < 1000) break;
      }
      return jsonResponse({ error: "member_not_found" }, 404);
    }

    if (body.action === "set_admin_role") {
      const userId = body.user_id;
      const role = body.admin_role;
      if (!isUuid(userId) || !["owner", "finance", "moderator", "none"].includes(role)) {
        return jsonResponse({ error: "invalid_admin_role" }, 400);
      }
      if (role === "none") {
        const { count, error: countError } = await admin.from("coin_admins")
          .select("user_id", { count: "exact", head: true }).eq("admin_role", "owner");
        if (countError) throw countError;
        const { data: existing, error: existingError } = await admin.from("coin_admins")
          .select("admin_role").eq("user_id", userId).maybeSingle();
        if (existingError) throw existingError;
        if (existing?.admin_role === "owner" && (count || 0) <= 1) {
          return jsonResponse({ error: "last_owner_cannot_be_removed" }, 409);
        }
        const { error } = await admin.from("coin_admins").delete().eq("user_id", userId);
        if (error) throw error;
        await audit("admin_role_removed", "coin_admin", userId, {});
        return jsonResponse({ ok: true });
      }

      const { data: target, error: targetError } = await admin.auth.admin.getUserById(userId);
      if (targetError || !target?.user) return jsonResponse({ error: "member_not_found" }, 404);
      const { data, error } = await admin.from("coin_admins")
        .upsert({ user_id: userId, admin_role: role }, { onConflict: "user_id" })
        .select("user_id,admin_role,created_at")
        .single();
      if (error) throw error;
      await audit("admin_role_assigned", "coin_admin", userId, { admin_role: role });
      return jsonResponse({ ok: true, admin: data, email: target.user.email || "" });
    }

    return jsonResponse({ error: "unknown_action" }, 400);
  } catch (error) {
    console.error("apes-admin error:", error instanceof Error ? error.message : "unknown");
    return jsonResponse({ error: "server_error" }, 500);
  }
});