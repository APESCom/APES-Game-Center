# APES Messenger — Background Incoming Call Push

## What is implemented in this branch

- assets/apes-call-push.js registers and revokes browser Push subscriptions through the authenticated Edge Function.
- assets/apes-messenger.js records a short-lived call invitation before broadcasting the existing Realtime invite. A recipient-scoped Realtime listener watches ringing call-session inserts across all accepted direct chats, independently of the selected conversation, and recovers a missed invitation after the app opens or a push is tapped.
- sw.js renders a privacy-safe incoming-call notification and opens the matching Messenger conversation. It never answers a call or turns on microphone/camera automatically.
- supabase/functions/apes-call-push/ authenticates the caller, derives the recipient from the accepted direct conversation membership, stores the 90-second call state, and sends Web Push to the recipient's registered devices.
- supabase/migrations/20261218104500_apes_messenger_background_call_push.sql creates the private subscription and short-lived call-session tables. Both tables have RLS enabled, no client policies, and service-role-only grants.
- scripts/generate-apes-vapid-keys.ts creates a VAPID key pair locally without writing the private key into the repository.

Existing foreground Realtime/WebRTC signaling is retained. If the push service is not configured or unavailable, the existing foreground call path continues; background delivery will not work until the server setup below is completed.

## Production setup status

The database migration `apes_messenger_background_call_push` is applied, the Edge Function `apes-call-push` is deployed and ACTIVE with JWT verification enabled, and the website source is merged into `main`. The remaining required setup for background delivery is configuring the VAPID secrets below. The deployed Edge Function intentionally returns `web_push_not_configured` until all three secrets are present.

1. Generate a VAPID key pair locally on a trusted machine with Node.js 18+ (no npm package install required):

   ~~~sh
   node scripts/generate-apes-vapid-keys.mjs
   ~~~

   The output contains `publicKey`, `privateKey`, and `subject`. Keep the private key private. Do not paste it into source code, commit it, or send it in chat. The original Deno generator is also retained for environments that already use Deno.

2. In Supabase Dashboard, open the APES project, then Edge Functions → Secrets. Add:

   - WEB_PUSH_PUBLIC_KEY — the generated publicKey
   - WEB_PUSH_PRIVATE_KEY — the generated privateKey
   - WEB_PUSH_SUBJECT — https://apesone.com

   Supabase automatically injects its publishable/secret API key sets into Edge Functions. The function reads the secret server-side; no service-role key is shipped to the browser.

3. Save all three secrets, then reload Messenger and enable “อนุญาตรับสายแม้ไม่ได้เปิด APES” in the notification panel on every device that should receive calls. Do not rerun the migration or redeploy the function; those production steps are already complete.

4. Test the account-wide Realtime incoming-call listener with two signed-in devices, including while the recipient is viewing a different conversation. Then test Web Push after enabling subscriptions.

## Device setup and platform limits

- Android: use a supported HTTPS browser, grant notification permission, then tap “อนุญาตรับสายแม้ไม่ได้เปิด APES” inside the notification panel. Both an installed PWA and supported browser-only usage can use Web Push.
- iPhone/iPad: Web Push requires iOS/iPadOS 16.4 or later and APES added to the Home Screen and launched from its Home Screen icon. A normal Safari tab does not receive the same background Web Push capability.
- The notification wakes the app and opens the conversation. The user must tap “รับสาย” while the app is open; Web Push does not keep a web page's WebRTC audio session alive in the background and does not bypass microphone/camera permission.

## Verification still required

- Configure and verify the VAPID secrets and successful device subscriptions.
- Test push registration, renewal/revocation, valid and invalid conversation members, expiry, duplicate calls, multi-device delivery, and stale endpoint cleanup.
- Test real Android Chrome and iPhone Home Screen installs with foreground, background, screen locked, offline, denied permission, and expired-call scenarios.
- Verify that existing foreground audio/video calls still connect. STUN is currently configured; TURN remains a separate network-reliability improvement.

## Security notes

- The browser never supplies an arbitrary callee ID; the server derives the other member from the accepted two-person direct conversation.
- The Edge Function validates the caller's Supabase session and conversation membership before creating a call session.
- Subscription endpoints are constrained to HTTPS push-service hostnames and can only be registered to one APES account at a time.
- Push payloads avoid member names and message content. The conversation deep link contains only the conversation and short-lived call IDs.
- The migration denies all browser access to push-subscription rows. Call-session writes remain server-only; authenticated users can SELECT only their own unexpired ringing incoming sessions so Supabase Realtime can deliver an INSERT event while another chat is open.


## Native Android incoming-call experience

The web/PWA implementation can show a Web Push notification with notification actions and can show the HTML call dialog after Messenger opens. The Web Notifications API does not expose a custom notification-sound URI, Android CallStyle notification, or Android full-screen intent. Therefore it cannot guarantee the APES MP3 melody or a full-screen incoming-call UI while the website is backgrounded or closed.

For that requirement, APES needs a native Android client (or an Android host with native notification code) using an Android notification channel configured with the APES ringtone, `Notification.CallStyle.forIncomingCall`, and a full-screen intent where Android grants it. It also needs a native-capable background push transport such as Firebase Cloud Messaging with server credentials. These native credentials and a signed Android app are not present in this repository, so the PWA must not be described as providing the native call experience.
