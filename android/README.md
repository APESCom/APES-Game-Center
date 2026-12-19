# APES Android Native Incoming Calls

Native Android host for APES Messenger using Firebase Cloud Messaging (FCM) and the APES ringtone in a dedicated Android notification channel.

## Integration

- Firebase app configuration: `android/app/google-services.json`, package `com.apesone.mobile`, Firebase project `apes-one`.
- Android obtains and locally stores its FCM installation token.
- The WebView exposes the token to the APES website through the `ApesNative` JavaScript bridge.
- After sign-in, `assets/apes-call-push.js` registers the token through the authenticated `apes-call-push` Edge Function.
- The private `apes_fcm_tokens` table is defined by migration `20261219131729_apes_android_fcm_tokens.sql`; RLS is enabled and client roles have no table privileges.
- The Edge Function signs a short-lived OAuth assertion with the Firebase service-account private key and sends high-priority, data-only FCM messages. Existing Web Push delivery remains available for browser/PWA installs.
- Native Accept / Reject notification actions open the corresponding Messenger call and pass the action into the existing call-session lifecycle.
- The Firebase service-account JSON is never stored in this repository. Keep `FCM_SERVICE_ACCOUNT_JSON` in Supabase Secrets only.

## Supabase production status

- Migration `20261219131729_apes_android_fcm_tokens` has been applied to Supabase production.
- `apes-call-push` Edge Function version 16 has been deployed with JWT verification enabled.
- Table RLS was checked: `anon` and `authenticated` have no direct table access; server-side `service_role` access is allowed.
- The secret value cannot be read back through the management API. Confirm it is configured in Supabase Dashboard → Edge Functions → Secrets, using the exact name `FCM_SERVICE_ACCOUNT_JSON`. Never paste its value into GitHub, browser code, logs, or chat.

## Build

A GitHub Actions workflow builds the debug APK using JDK 17 and Gradle 8.9 whenever Android source changes are pushed to this branch, and on pull requests. It also supports manual `workflow_dispatch`.

The workflow verifies that `google-services.json` belongs to Firebase project `apes-one` and package `com.apesone.mobile`, builds `assembleDebug`, and uploads `app-debug.apk` as the artifact `apes-android-debug-apk` for 14 days.

For a local build, use JDK 17, Android SDK 35, and Gradle 8.9:
```bash
gradle -p android assembleDebug
```
The APES MP3 is stored as base64 text and materialized into `res/raw/apes_messenger_ringtone.mp3` by a Gradle task before Android resource processing.

## Android behavior and limitations

- Android 8+ uses notification channel `apes_incoming_calls_v2` (a fresh channel ID ensures the APES ringtone is configured on upgrades). Android does not allow an existing channel's sound to be changed programmatically after creation; a new channel ID or app reinstall may be needed if an earlier channel configuration was cached.
- Android 13+ requires notification permission. The native WebView requests microphone/camera runtime permissions only for the trusted APES HTTPS origin before granting WebRTC capture access.
- Android 14+ may restrict full-screen intent access. High-priority notification and channel ringtone delivery can still work, but full-screen presentation depends on OS permission and device policy.
- Do Not Disturb, silent mode, channel settings, battery restrictions, network availability, and force-stop behavior vary by device manufacturer.
- This WebView host does not yet provide native WebRTC audio routing or Android Telecom integration for an ongoing call. Call media still uses the existing APES web calling implementation.

## Release gates

- Confirm `FCM_SERVICE_ACCOUNT_JSON` is configured in Supabase Secrets without exposing its value.
- Build debug APK successfully in CI.
- Install on physical Android devices and confirm automatic FCM token registration after sign-in.
- Test incoming calls from a second APES account/device: foreground, background, locked screen, app process swiped away, denied notification permission, DND, expired call, duplicate push, Accept, and Reject.
- Confirm the APES melody plays from the native notification channel and the notification exposes call actions rather than media-player controls.
- Build/sign a release APK or AAB only after debug build and physical-device tests pass and ART approves distribution.

The native Android APK currently remains a debug/test build and is not a Play Store release. The production APES website now includes the FCM registration bridge; the website itself continues to run independently of this native APK.
