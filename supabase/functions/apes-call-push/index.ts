import { createClient } from "npm:@supabase/supabase-js@2.120.1";
import { sendNotification, setVapidDetails } from "npm:web-push@4.0.0";
import { createPrivateKey, createPublicKey } from "node:crypto";
import { Buffer } from "node:buffer";
import { SignJWT, importPKCS8 } from "jose";

function derLength(length: number): Buffer {
  if (length < 0x80) return Buffer.from([length]);
  if (length <= 0xff) return Buffer.from([0x81, length]);
  return Buffer.from([0x82, (length >> 8) & 0xff, length & 0xff]);
}

function derValue(tag: number, value: Uint8Array): Buffer {
  return Buffer.concat([Buffer.from([tag]), derLength(value.length), Buffer.from(value)]);
}

function deriveVapidPublicKey(privateKey: string): string {
  const privateBytes = Buffer.from(privateKey.trim(), "base64url");
  if (privateBytes.length !== 32) throw new Error("vapid_private_key_invalid_length");

  // Build a SEC1 P-256 private-key structure. Node's crypto derives the matching
  // public point from the private scalar; the private scalar is never logged or returned.
  const prime256v1Oid = Buffer.from([0x2a, 0x86, 0x48, 0xce, 0x3d, 0x03, 0x01, 0x07]);
  const curveParameters = derValue(0xa0, derValue(0x06, prime256v1Oid));
  const sec1 = derValue(0x30, Buffer.concat([
    derValue(0x02, Buffer.from([0x01])),
    derValue(0x04, privateBytes),
    curveParameters,
  ]));
  const privateKeyObject = createPrivateKey({ key: sec1, format: "der", type: "sec1" });
  const publicJwk = createPublicKey(privateKeyObject).export({ format: "jwk" }) as {
    crv?: string; x?: string; y?: string;
  };
  if (publicJwk.crv !== "P-256" || !publicJwk.x || !publicJwk.y) {
    throw new Error("vapid_public_key_derivation_failed");
  }
  const uncompressed = Buffer.concat([
    Buffer.from([0x04]),
    Buffer.from(publicJwk.x, "base64url"),
    Buffer.from(publicJwk.y, "base64url"),
  ]);
  if (uncompressed.length !== 65) throw new Error("vapid_public_key_invalid_length");
  return uncompressed.toString("base64url");
}

function getVapidKeyMaterial(): { publicKey: string; privateKey: string; subject: string; configuredKeyMatches: boolean } {
  const configuredPublicKey = Deno.env.get("WEB_PUSH_PUBLIC_KEY");
  const privateKey = Deno.env.get("WEB_PUSH_PRIVATE_KEY");
  const subject = Deno.env.get("WEB_PUSH_SUBJECT");
  if (!configuredPublicKey || !privateKey || !subject) throw new Error("web_push_not_configured");

  const publicKey = deriveVapidPublicKey(privateKey);
  const configuredBytes = Buffer.from(configuredPublicKey.trim(), "base64url");
  const derivedBytes = Buffer.from(publicKey, "base64url");
  const configuredKeyMatches = configuredBytes.length === derivedBytes.length &&
    configuredBytes.equals(derivedBytes);
  if (!configuredKeyMatches) {
    console.warn("APES VAPID public/private key mismatch; using the public key derived from the private key.", {
      configuredKeyMatches: false,
    });
  }
  return { publicKey, privateKey, subject, configuredKeyMatches };
}

const ALLOWED_ORIGINS = new Set([
  "https://apesone.com",
  "https://www.apesone.com",
  "https://apescom.github.io",
]);

const corsHeaders = (origin: string | null) => ({
  "Access-Control-Allow-Origin": origin && ALLOWED_ORIGINS.has(origin) ? origin : "https://apesone.com",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Max-Age": "86400",
  "Vary": "Origin",
});

function json(status: number, body: Record<string, unknown>, origin: string | null) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(origin), "Content-Type": "application/json; charset=utf-8" },
  });
}

function envJson(name: string): Record<string, string> {
  try {
    const value = Deno.env.get(name);
    return value ? JSON.parse(value) : {};
  } catch {
    return {};
  }
}

function getPublishableKey(): string | null {
  const keys = envJson("SUPABASE_PUBLISHABLE_KEYS");
  return keys.default || Deno.env.get("SUPABASE_ANON_KEY") || null;
}

function getSecretKey(): string | null {
  const keys = envJson("SUPABASE_SECRET_KEYS");
  return keys.default || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || null;
}


let cachedFcmToken: string | null = null;
let cachedFcmTokenExpiresAt = 0;

function fcmConfigured(): boolean {
  return !!Deno.env.get("FCM_SERVICE_ACCOUNT_JSON");
}

function readFcmServiceAccount(): { project_id: string; client_email: string; private_key: string } {
  const raw = Deno.env.get("FCM_SERVICE_ACCOUNT_JSON");
  if (!raw) throw new Error("fcm_service_account_not_configured");
  let account: any;
  try { account = JSON.parse(raw); } catch { throw new Error("fcm_service_account_invalid_json"); }
  if (account.project_id !== "apes-one" || typeof account.client_email !== "string" ||
      typeof account.private_key !== "string" || !account.private_key.includes("PRIVATE KEY")) {
    throw new Error("fcm_service_account_invalid_fields");
  }
  return account;
}

async function getFcmAccessToken(): Promise<string> {
  if (cachedFcmToken && Date.now() < cachedFcmTokenExpiresAt - 60_000) return cachedFcmToken;
  const account = readFcmServiceAccount();
  const key = await importPKCS8(account.private_key, "RS256");
  const now = Math.floor(Date.now() / 1000);
  const assertion = await new SignJWT({
    scope: "https://www.googleapis.com/auth/firebase.messaging",
  }).setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setIssuer(account.client_email)
    .setSubject(account.client_email)
    .setAudience("https://oauth2.googleapis.com/token")
    .setIssuedAt(now)
    .setExpirationTime(now + 3600)
    .sign(key);
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || typeof payload.access_token !== "string") {
    console.error("APES FCM OAuth failed:", { status: response.status, error: String(payload.error || "oauth_failed") });
    throw new Error("fcm_oauth_failed");
  }
  cachedFcmToken = payload.access_token;
  cachedFcmTokenExpiresAt = Date.now() + Math.max(60, Number(payload.expires_in) || 3600) * 1000;
  return cachedFcmToken;
}

async function sendFcmDataMessage(token: string, data: Record<string, string>, accessToken: string) {
  const account = readFcmServiceAccount();
  const response = await fetch("https://fcm.googleapis.com/v1/projects/" +
    encodeURIComponent(account.project_id) + "/messages:send", {
    method: "POST",
    headers: { Authorization: "Bearer " + accessToken, "Content-Type": "application/json" },
    body: JSON.stringify({
      message: {
        token,
        data,
        android: { priority: "HIGH", ttl: "90s" },
      },
    }),
  });
  const payload = await response.json().catch(() => ({}));
  const errorCode = String(payload?.error?.details?.find?.((item: any) =>
    item?.["@type"]?.includes("FcmError"))?.errorCode || payload?.error?.status || "");
  return { ok: response.ok, status: response.status, errorCode };
}

function pushConfigured(): boolean {
  return !!(
    Deno.env.get("WEB_PUSH_PUBLIC_KEY") &&
    Deno.env.get("WEB_PUSH_PRIVATE_KEY") &&
    Deno.env.get("WEB_PUSH_SUBJECT")
  );
}

function configurePush() {
  const vapid = getVapidKeyMaterial();
  setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey);
}

function validUuid(value: unknown): value is string {
  return typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function isAllowedPushEndpoint(value: string): boolean {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || url.port) return false;
    const host = url.hostname.toLowerCase();
    return host === "fcm.googleapis.com" ||
      host.endsWith(".fcm.googleapis.com") ||
      host === "updates.push.services.mozilla.com" ||
      host.endsWith(".push.services.mozilla.com") ||
      host === "web.push.apple.com" ||
      host.endsWith(".push.apple.com") ||
      host.endsWith(".notify.windows.com");
  } catch {
    return false;
  }
}

function validSubscription(value: any): boolean {
  return !!value &&
    typeof value.endpoint === "string" &&
    value.endpoint.length <= 4096 &&
    isAllowedPushEndpoint(value.endpoint) &&
    typeof value.keys?.p256dh === "string" &&
    value.keys.p256dh.length >= 16 &&
    value.keys.p256dh.length <= 512 &&
    typeof value.keys?.auth === "string" &&
    value.keys.auth.length >= 8 &&
    value.keys.auth.length <= 256;
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("Origin");
  if (req.method === "OPTIONS") {
    if (origin && !ALLOWED_ORIGINS.has(origin)) return new Response("origin_not_allowed", { status: 403 });
    return new Response("ok", { headers: corsHeaders(origin) });
  }
  if (req.method !== "POST") return json(405, { error: "method_not_allowed" }, origin);
  if (origin && !ALLOWED_ORIGINS.has(origin)) return json(403, { error: "origin_not_allowed" }, origin);

  const authorization = req.headers.get("Authorization") || "";
  if (!authorization.startsWith("Bearer ")) return json(401, { error: "authentication_required" }, origin);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const publishableKey = getPublishableKey();
  const secretKey = getSecretKey();
  if (!supabaseUrl || !publishableKey || !secretKey) {
    return json(503, { error: "server_environment_not_configured" }, origin);
  }

  const userClient = createClient(supabaseUrl, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: authorization } },
  });
  const { data: authData, error: authError } = await userClient.auth.getUser(authorization.slice(7));
  const user = authData?.user;
  if (authError || !user) return json(401, { error: "invalid_or_expired_session" }, origin);

  const admin = createClient(supabaseUrl, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const body = await req.json().catch(() => null);
  if (!body || typeof body.action !== "string") return json(400, { error: "invalid_request" }, origin);

  try {
    if (body.action === "config") {
      if (!pushConfigured()) return json(503, { error: "web_push_not_configured" }, origin);
      try {
        const vapid = getVapidKeyMaterial();
        return json(200, { publicKey: vapid.publicKey, keyPairMatches: vapid.configuredKeyMatches }, origin);
      } catch (error) {
        console.error("APES VAPID key validation failed:", String((error as Error)?.message || "unknown"));
        return json(503, { error: "web_push_key_invalid" }, origin);
      }
    }

    if (body.action === "status") {
      const endpoint = typeof body.endpoint === "string" ? body.endpoint : "";
      if (!endpoint || endpoint.length > 4096 || !isAllowedPushEndpoint(endpoint)) {
        return json(400, { error: "invalid_push_endpoint" }, origin);
      }
      const { data: registration, error } = await admin
        .from("apes_push_subscriptions")
        .select("id")
        .eq("user_id", user.id)
        .eq("endpoint", endpoint)
        .maybeSingle();
      if (error) throw error;
      return json(200, { enabled: !!registration }, origin);
    }

    if (body.action === "subscribe") {
      if (!pushConfigured()) return json(503, { error: "web_push_not_configured" }, origin);
      const sub = body.subscription;
      if (!validSubscription(sub)) return json(400, { error: "invalid_push_subscription" }, origin);

      const { data: existing, error: lookupError } = await admin
        .from("apes_push_subscriptions")
        .select("user_id")
        .eq("endpoint", sub.endpoint)
        .maybeSingle();
      if (lookupError) throw lookupError;
      const subscriptionRecord = {
        user_id: user.id,
        endpoint: sub.endpoint,
        p256dh: sub.keys.p256dh,
        auth_key: sub.keys.auth,
        expiration_time: Number.isFinite(sub.expirationTime) ? new Date(sub.expirationTime).toISOString() : null,
        user_agent: String(body.userAgent || "").slice(0, 256) || null,
        updated_at: new Date().toISOString(),
      };
      // A browser PushSubscription belongs to the currently authenticated APES account.
      // Upsert by the globally unique endpoint atomically transfers ownership when this
      // browser signs into a different account, preventing stale notifications to the
      // previous account while never associating one endpoint with multiple accounts.
      if (!existing || existing.user_id !== user.id) {
        const { count, error: countError } = await admin.from("apes_push_subscriptions")
          .select("id", { count: "exact", head: true }).eq("user_id", user.id);
        if (countError) throw countError;
        if ((count || 0) >= 10) return json(429, { error: "device_subscription_limit_reached" }, origin);
      }

      const { error: saveError } = await admin.from("apes_push_subscriptions")
        .upsert(subscriptionRecord, { onConflict: "endpoint" });
      if (saveError) {
        if (saveError.code === "23505") return json(409, { error: "push_subscription_conflict_retry" }, origin);
        throw saveError;
      }
      return json(200, { ok: true }, origin);
    }

    if (body.action === "unsubscribe") {
      const endpoint = typeof body.endpoint === "string" ? body.endpoint : "";
      let query = admin.from("apes_push_subscriptions").delete().eq("user_id", user.id);
      if (endpoint) query = query.eq("endpoint", endpoint);
      const { error } = await query;
      if (error) throw error;
      return json(200, { ok: true }, origin);
    }


    if (body.action === "fcm_status") {
      const { count, error } = await admin.from("apes_fcm_tokens")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id)
        .eq("platform", "android");
      if (error) throw error;
      return json(200, { enabled: (count || 0) > 0, registeredDevices: count || 0 }, origin);
    }

    if (body.action === "register_fcm") {
      const token = typeof body.token === "string" ? body.token.trim() : "";
      if (token.length < 100 || token.length > 4096 || /\s/.test(token)) {
        return json(400, { error: "invalid_fcm_token" }, origin);
      }
      if (!fcmConfigured()) return json(503, { error: "fcm_service_account_not_configured" }, origin);
      // Validate the private key and Firebase OAuth exchange before storing a token.
      // This makes a broken secret visible during device registration, not only on the first call.
      try {
        await getFcmAccessToken();
      } catch (error) {
        console.error("APES FCM credential validation failed:", String((error as Error)?.message || "unknown"));
        return json(503, { error: "fcm_service_account_invalid" }, origin);
      }
      const { count, error: countError } = await admin.from("apes_fcm_tokens")
        .select("id", { count: "exact", head: true }).eq("user_id", user.id);
      if (countError) throw countError;
      const { data: existing, error: lookupError } = await admin.from("apes_fcm_tokens")
        .select("user_id").eq("token", token).maybeSingle();
      if (lookupError) throw lookupError;
      if ((!existing || existing.user_id !== user.id) && (count || 0) >= 10) {
        return json(429, { error: "fcm_device_limit_reached" }, origin);
      }
      const { error: saveError } = await admin.from("apes_fcm_tokens").upsert({
        user_id: user.id,
        token,
        platform: "android",
        device_label: String(body.deviceLabel || "APES Android").slice(0, 80),
        updated_at: new Date().toISOString(),
      }, { onConflict: "token" });
      if (saveError) throw saveError;
      return json(200, { ok: true, registered: true }, origin);
    }

    if (body.action === "unregister_fcm") {
      const token = typeof body.token === "string" ? body.token.trim() : "";
      if (token) {
        const { error } = await admin.from("apes_fcm_tokens").delete()
          .eq("user_id", user.id).eq("token", token);
        if (error) throw error;
      } else {
        const { error } = await admin.from("apes_fcm_tokens").delete().eq("user_id", user.id);
        if (error) throw error;
      }
      return json(200, { ok: true }, origin);
    }

    if (body.action === "start") {
      const conversationId = body.conversationId;
      const callId = body.callId;
      const kind = body.kind === "video" ? "video" : "audio";
      if (!validUuid(conversationId) || !validUuid(callId)) {
        return json(400, { error: "invalid_call_reference" }, origin);
      }

      const { data: conversation, error: conversationError } = await admin
        .from("apes_conversations")
        .select("id,conversation_type,request_status")
        .eq("id", conversationId)
        .maybeSingle();
      if (conversationError) throw conversationError;
      if (!conversation || conversation.conversation_type !== "direct" || conversation.request_status !== "accepted") {
        return json(403, { error: "accepted_direct_conversation_required" }, origin);
      }

      const { data: members, error: membersError } = await admin
        .from("apes_conversation_members")
        .select("user_id")
        .eq("conversation_id", conversationId);
      if (membersError) throw membersError;
      if (!members || members.length !== 2 || !members.some((member) => member.user_id === user.id)) {
        return json(403, { error: "conversation_membership_required" }, origin);
      }
      const calleeId = members.find((member) => member.user_id !== user.id)?.user_id;
      if (!calleeId) return json(409, { error: "call_recipient_not_found" }, origin);

      const activeWindow = new Date().toISOString();
      const { data: callerActive, error: callerActiveError } = await admin.from("apes_call_sessions")
        .select("call_id")
        .or("caller_id.eq." + user.id + ",callee_id.eq." + user.id)
        .in("status", ["ringing", "accepted"])
        .gt("expires_at", activeWindow)
        .limit(1);
      if (callerActiveError) throw callerActiveError;
      const { data: calleeActive, error: calleeActiveError } = await admin.from("apes_call_sessions")
        .select("call_id")
        .or("caller_id.eq." + calleeId + ",callee_id.eq." + calleeId)
        .in("status", ["ringing", "accepted"])
        .gt("expires_at", activeWindow)
        .limit(1);
      if (calleeActiveError) throw calleeActiveError;
      if (callerActive?.length || calleeActive?.length) {
        return json(409, { error: "caller_or_recipient_busy" }, origin);
      }

      const now = new Date();
      const rateWindow = new Date(now.getTime() - 60_000).toISOString();
      const { count: recentCalls, error: rateError } = await admin.from("apes_call_sessions")
        .select("call_id", { count: "exact", head: true })
        .eq("caller_id", user.id)
        .gte("created_at", rateWindow);
      if (rateError) throw rateError;
      if ((recentCalls || 0) >= 5) return json(429, { error: "call_rate_limit_reached" }, origin);

      const retentionCutoff = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();
      const { error: cleanupError } = await admin.from("apes_call_sessions").delete()
        .in("status", ["rejected", "ended", "expired"])
        .lt("created_at", retentionCutoff);
      if (cleanupError) throw cleanupError;

      const expiresAt = new Date(now.getTime() + 90_000).toISOString();
      const { error: expireError } = await admin.from("apes_call_sessions")
        .update({ status: "expired", finished_at: now.toISOString() })
        .eq("conversation_id", conversationId)
        .eq("status", "ringing")
        .lte("expires_at", now.toISOString());
      if (expireError) throw expireError;
      const { error: staleAcceptedError } = await admin.from("apes_call_sessions")
        .update({ status: "ended", finished_at: now.toISOString() })
        .eq("conversation_id", conversationId)
        .eq("status", "accepted")
        .lte("expires_at", now.toISOString());
      if (staleAcceptedError) throw staleAcceptedError;

      const { error: insertError } = await admin.from("apes_call_sessions").insert({
        call_id: callId,
        conversation_id: conversationId,
        caller_id: user.id,
        callee_id: calleeId,
        call_kind: kind,
        status: "ringing",
        created_at: now.toISOString(),
        expires_at: expiresAt,
      });
      if (insertError) {
        if (insertError.code === "23505") return json(409, { error: "call_already_ringing" }, origin);
        throw insertError;
      }

      // Native Android installs receive call alerts through FCM. Do not also send
      // browser Web Push to Android subscriptions for the same account: the duplicate
      // notification can interrupt the native APES ringtone. Keep desktop/iOS Web Push.
      const { data: fcmDevices, error: fcmLookupError } = await admin
        .from("apes_fcm_tokens").select("token").eq("user_id", calleeId);
      if (fcmLookupError) throw fcmLookupError;
      const hasNativeAndroid = !!fcmDevices?.length;

      const { data: subscriptions, error: subscriptionsError } = await admin
        .from("apes_push_subscriptions")
        .select("endpoint,p256dh,auth_key,user_agent")
        .eq("user_id", calleeId);
      if (subscriptionsError) throw subscriptionsError;
      const webPushTargets = (subscriptions || []).filter((subscription) =>
        !(hasNativeAndroid && /Android/i.test(String(subscription.user_agent || "")))
      );

      let delivered = 0;
      let stale = 0;
      let failed = 0;
      const failureCodes: Record<string, number> = {};
      const pushReady = pushConfigured();
      if (webPushTargets.length && pushReady) {
        configurePush();
        const targetUrl = "messenger.html?conversation=" +
          encodeURIComponent(conversationId) + "&incomingCall=" + encodeURIComponent(callId);
        const payload = JSON.stringify({
          type: "incoming_call",
          title: "สายเรียกเข้า APES",
          body: kind === "video" ? "มีสายวิดีโอเรียกเข้าจากสมาชิก APES" : "มีสายเสียงเรียกเข้าจากสมาชิก APES",
          url: targetUrl,
          callId,
          tag: "apes-call-" + callId,
        });
        const outcomes = await Promise.allSettled(webPushTargets.map(async (subscription) => {
          await sendNotification({
            endpoint: subscription.endpoint,
            keys: { p256dh: subscription.p256dh, auth: subscription.auth_key },
          }, payload, { TTL: 90, urgency: "high" });
        }));
        const staleEndpoints: string[] = [];
        outcomes.forEach((outcome, index) => {
          if (outcome.status === "fulfilled") delivered += 1;
          else {
            const statusCode = (outcome.reason as any)?.statusCode;
            if (statusCode === 404 || statusCode === 410) {
              stale += 1;
              staleEndpoints.push(webPushTargets[index].endpoint);
            } else {
              failed += 1;
              const code = String(statusCode || "unknown");
              failureCodes[code] = (failureCodes[code] || 0) + 1;
              const pushError = outcome.reason as any;
              const responseBody = typeof pushError?.body === "string"
                ? pushError.body.slice(0, 500)
                : "";
              console.warn("APES Web Push delivery failed:", {
                statusCode: code,
                statusText: String(pushError?.statusText || "").slice(0, 120),
                responseBody,
              });
            }
          }
        });
        if (staleEndpoints.length) {
          await admin.from("apes_push_subscriptions").delete()
            .eq("user_id", calleeId).in("endpoint", staleEndpoints);
        }
      }


      let fcmDelivered = 0;
      let fcmFailed = 0;
      let fcmStale = 0;
      const fcmReady = fcmConfigured();
      if (fcmReady && fcmDevices?.length) {
        try {
          const accessToken = await getFcmAccessToken();
          const { data: callerProfile } = await admin.from("profiles")
            .select("display_name").eq("id", user.id).maybeSingle();
          const data = {
            type: "apes_incoming_call",
            callId,
            conversationId,
            callerName: String(callerProfile?.display_name || "สมาชิก APES").slice(0, 80),
            callKind: kind,
            expiresAt,
          };
          const results = await Promise.all(fcmDevices.map(async (device) => {
            try {
              const result = await sendFcmDataMessage(device.token, data, accessToken);
              if (result.ok) return { token: device.token, status: "delivered" };
              if (result.errorCode === "UNREGISTERED" || result.status === 404) {
                return { token: device.token, status: "stale" };
              }
              console.warn("APES FCM delivery failed:", { status: result.status, errorCode: result.errorCode });
              return { token: device.token, status: "failed" };
            } catch (error) {
              console.warn("APES FCM delivery exception:", String((error as Error)?.message || "unknown"));
              return { token: device.token, status: "failed" };
            }
          }));
          const staleTokens: string[] = [];
          for (const result of results) {
            if (result.status === "delivered") fcmDelivered++;
            else if (result.status === "stale") { fcmStale++; staleTokens.push(result.token); }
            else fcmFailed++;
          }
          if (staleTokens.length) {
            await admin.from("apes_fcm_tokens").delete().eq("user_id", calleeId).in("token", staleTokens);
          }
        } catch (error) {
          fcmFailed = fcmDevices.length;
          console.error("APES FCM setup failed:", String((error as Error)?.message || "unknown"));
        }
      }

      console.info("APES Web Push delivery summary", {
        callId,
        devices: webPushTargets.length + (fcmDevices?.length || 0),
        pushConfigured: pushReady || fcmReady,
        webPushDevices: webPushTargets.length,
        webPushDelivered: delivered,
        delivered: delivered + fcmDelivered,
        stale,
        failed,
        failureCodes,
        fcmDevices: fcmDevices?.length || 0,
        fcmConfigured: fcmReady,
        fcmDelivered,
        fcmStale,
        fcmFailed,
      });
      return json(200, {
        ok: true,
        callId,
        expiresAt,
        devices: (subscriptions?.length || 0) + (fcmDevices?.length || 0),
        pushConfigured: pushReady || fcmReady,
        webPushDevices: subscriptions?.length || 0,
        webPushDelivered: delivered,
        delivered: delivered + fcmDelivered,
        stale: stale + fcmStale,
        failed: failed + fcmFailed,
        failureCodes,
        fcmDevices: fcmDevices?.length || 0,
        fcmConfigured: fcmReady,
        fcmDelivered,
        fcmStale,
        fcmFailed,
      }, origin);
    }

    if (body.action === "incoming") {
      const conversationId = body.conversationId;
      const callId = body.callId;
      if (conversationId !== undefined && conversationId !== null && !validUuid(conversationId)) {
        return json(400, { error: "invalid_conversation_id" }, origin);
      }
      if (callId !== undefined && callId !== null && !validUuid(callId)) {
        return json(400, { error: "invalid_call_id" }, origin);
      }
      const now = new Date().toISOString();
      let incomingQuery = admin.from("apes_call_sessions")
        .select("call_id,conversation_id,caller_id,callee_id,call_kind,status,expires_at")
        .eq("callee_id", user.id)
        .eq("status", "ringing")
        .gt("expires_at", now);
      if (conversationId) incomingQuery = incomingQuery.eq("conversation_id", conversationId);
      if (callId) incomingQuery = incomingQuery.eq("call_id", callId);
      const { data: session, error } = await incomingQuery
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      if (!session) return json(200, { incoming: null }, origin);
      const { data: caller } = await admin.from("profiles")
        .select("display_name")
        .eq("id", session.caller_id)
        .maybeSingle();
      return json(200, {
        incoming: {
          callId: session.call_id,
          conversationId: session.conversation_id,
          from: session.caller_id,
          kind: session.call_kind,
          displayName: caller?.display_name || "สมาชิก APES",
          expiresAt: session.expires_at,
        },
      }, origin);
    }

    if (body.action === "finish") {
      const callId = body.callId;
      const event = body.event;
      if (!validUuid(callId) || !["accept", "reject", "end", "expire"].includes(event)) {
        return json(400, { error: "invalid_call_finish" }, origin);
      }
      const { data: session, error: readError } = await admin.from("apes_call_sessions")
        .select("call_id,conversation_id,caller_id,callee_id,status,expires_at")
        .eq("call_id", callId)
        .maybeSingle();
      if (readError) throw readError;
      if (!session || ![session.caller_id, session.callee_id].includes(user.id)) {
        return json(404, { error: "call_session_not_found" }, origin);
      }
      if (session.status === "accepted" && event === "accept") return json(200, { ok: true, status: "accepted" }, origin);
      if (["rejected", "ended", "expired"].includes(session.status)) {
        return json(200, { ok: true, status: session.status }, origin);
      }
      const now = new Date();
      if (new Date(session.expires_at).getTime() <= now.getTime() && session.status === "ringing") {
        await admin.from("apes_call_sessions").update({ status: "expired", finished_at: now.toISOString() })
          .eq("call_id", callId).eq("status", "ringing");
        return json(410, { error: "call_expired" }, origin);
      }
      if ((event === "accept" || event === "reject") && user.id !== session.callee_id) {
        return json(403, { error: "only_recipient_can_answer" }, origin);
      }
      if (event === "expire" && user.id !== session.caller_id) {
        return json(403, { error: "only_caller_can_expire" }, origin);
      }
      if (event === "end" && ![session.caller_id, session.callee_id].includes(user.id)) {
        return json(403, { error: "call_participant_required" }, origin);
      }

      const nextStatus = event === "accept" ? "accepted" :
        event === "reject" ? "rejected" :
        event === "expire" ? "expired" : "ended";
      let update = admin.from("apes_call_sessions").update({
        status: nextStatus,
        accepted_at: event === "accept" ? now.toISOString() : undefined,
        expires_at: event === "accept" ? new Date(now.getTime() + 4 * 60 * 60 * 1000).toISOString() : undefined,
        finished_at: event === "accept" ? null : now.toISOString(),
      }).eq("call_id", callId).eq("status", session.status);
      if (session.status === "ringing") update = update.gt("expires_at", now.toISOString());
      const { data: updated, error: updateError } = await update.select("status").maybeSingle();
      if (updateError) throw updateError;
      if (!updated) return json(409, { error: "call_state_changed" }, origin);
      // Tell the other participant's Android installs to dismiss a stale ringing notification.
      if (fcmConfigured()) {
        const otherUserId = session.caller_id === user.id ? session.callee_id : session.caller_id;
        try {
          const { data: otherDevices, error: deviceError } = await admin.from("apes_fcm_tokens")
            .select("token").eq("user_id", otherUserId);
          if (deviceError) throw deviceError;
          if (otherDevices?.length) {
            const accessToken = await getFcmAccessToken();
            await Promise.all(otherDevices.map((device) =>
              sendFcmDataMessage(device.token, {
                type: "apes_call_ended",
                callId,
                conversationId: session.conversation_id || "",
              }, accessToken).catch((error) => {
                console.warn("APES FCM call-dismiss delivery failed:", String((error as Error)?.message || "unknown"));
              })
            ));
          }
        } catch (error) {
          console.warn("APES FCM call-dismiss setup failed:", String((error as Error)?.message || "unknown"));
        }
      }
      return json(200, { ok: true, status: updated.status }, origin);
    }

    return json(400, { error: "unknown_action" }, origin);
  } catch (error) {
    console.error("apes-call-push:", error);
    return json(500, { error: "call_push_internal_error" }, origin);
  }
});
