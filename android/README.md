# APES Android Native Incoming Calls (work in progress)

This is a native Android host for APES Messenger. It contains the existing APES ringtone and creates an Android notification channel named **สายเรียกเข้า APES** with `NotificationChannel.setSound()`. It receives high-priority FCM data messages and opens the exact Messenger call route.

## Important integration status

This branch is source code, **not a release-ready APK**. The native notification channel and FCM client are implemented, but the existing production backend currently sends Web Push only. Native FCM token registration and server-side FCM delivery have not yet been connected. Do not distribute this app or claim background native calls work until the checklist below is complete.

## Firebase setup

1. Create/register an Android app in the APES Firebase project with package name `com.apesone.mobile`.
2. Download `google-services.json` into `android/app/google-services.json`. Never commit this file if it contains project-specific identifiers your organization treats as private.
3. Enable Firebase Cloud Messaging HTTP v1.
4. Store the Firebase service-account credentials as Supabase Edge Function secrets; never place service-account JSON or private keys in Git.
5. Implement an authenticated native-device registration endpoint. The `onNewToken()` callback is intentionally a TODO until the endpoint exists.
6. Extend `apes-call-push` so it sends high-priority FCM data messages to registered native tokens with:
   - `type=apes_incoming_call`
   - `callId=<short-lived APES call session id>`
   - `conversationId=<authorized direct conversation id>`
   - `callerName=<privacy-safe display name>`
   The server must derive the recipient from the authenticated call/conversation membership, never trust a client-supplied recipient ID, and remove invalid tokens.
7. Ensure the call invitation remains short-lived and that accepting/rejecting is performed through the existing authenticated APES call-session flow.

## Build

Requires Android Studio / Android SDK 35 and JDK 17.

```bash
cd android
gradle :app:assembleDebug
```

The exact APES MP3 is stored as base64 text and materialized into `res/raw` during the Android resource build.

## Device behavior and caveats

- Android 8+ uses a persistent notification channel. Channel sound is immutable after creation; this app uses a new channel ID `apes_incoming_calls_v1`.
- Android 13+ requires the user to grant notification permission.
- Android 14+ may restrict full-screen intent access. A high-priority call notification and ringtone can still be shown, but the full-screen activity is subject to Android permission and policy eligibility.
- DND, silent mode, user channel settings, device vendor battery restrictions, and force-stop can affect delivery or sound.
- The initial notification action opens Messenger; final Accept/Reject integration must be wired to the current authenticated call-session actions before release.
- This WebView host does not yet provide native WebRTC audio routing or ongoing-call Telecom integration.

## Release gates

- Add Firebase config and FCM HTTP v1 credentials securely.
- Implement token registration, token refresh, token revocation and server FCM send.
- Implement native accept/reject actions and call cancellation notification updates.
- Build debug and release APK/AAB successfully.
- Test two real Android devices: app foreground, background, screen locked, process swiped away, permissions denied, DND, expired calls, duplicate pushes, and accept/reject.
- Verify the original APES melody plays from the Android notification channel with no HTML audio/media-player controls.
- Sign and distribute only after ART review.
