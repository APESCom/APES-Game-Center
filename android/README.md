# APES Android Native Incoming Calls

Native Android host for APES Messenger using Firebase Cloud Messaging (FCM), a dedicated Android media-playback foreground service, and the APES ringtone.

## Integration

- Firebase app configuration: `android/app/google-services.json`, package `com.apesone.mobile`, Firebase project `apes-one`.
- Android obtains and locally stores its FCM installation token.
- The WebView exposes the token and a ringtone-stop command to the APES website through the native JavaScript bridge.
- After sign-in, `assets/apes-call-push.js` registers the token through the authenticated `apes-call-push` Edge Function.
- The private `apes_fcm_tokens` table is defined by migration `20261219131729_apes_android_fcm_tokens.sql`; RLS is enabled and client roles have no table privileges.
- The Edge Function signs a short-lived OAuth assertion with the Firebase service-account private key and sends high-priority, data-only FCM messages. Existing Web Push delivery remains available for browser/PWA installs.
- High-priority incoming-call messages start `ApesRingtoneService` as a `mediaPlayback` foreground service. It plays the APES MP3 up to 8 complete rounds and stops immediately when the call is accepted, rejected, or ended.
- The notification channel used by the foreground service is silent so Android does not play a second one-shot channel sound over the ringtone. A separate one-shot notification channel is used only as a fallback when Android does not allow the foreground service to start.
- Native Accept / Reject notification actions open the corresponding Messenger call and stop the ringtone. Accept / Reject actions inside the WebView stop the same native service through the bridge.
- The Firebase service-account JSON is never stored in this repository. Keep `FCM_SERVICE_ACCOUNT_JSON` in Supabase Secrets only.

## Supabase production status

- Migration `20261219131729_apes_android_fcm_tokens` has been applied to Supabase production.
- `apes-call-push` Edge Function has been deployed with JWT verification enabled.
- Table RLS was checked: `anon` and `authenticated` have no direct table access; server-side `service_role` access is allowed.
- The secret value cannot be read back through the management API. Confirm it is configured in Supabase Dashboard → Edge Functions → Secrets, using the exact name `FCM_SERVICE_ACCOUNT_JSON`. Never paste its value into GitHub, browser code, logs, or chat.

## Build

A GitHub Actions workflow builds the debug APK using JDK 17 and Gradle 8.9 on Android source changes and pull requests. The release workflow builds and publishes the signed APK when Android source changes are merged to `main`, provided the persistent signing secrets are available.

The workflow verifies that `google-services.json` belongs to Firebase project `apes-one` and package `com.apesone.mobile`, builds `assembleDebug`, and uploads `app-debug.apk` as the artifact `apes-android-debug-apk` for 14 days.

For a local build, use JDK 17, Android SDK 35, and Gradle 8.9:

```bash
gradle -p android assembleDebug
```

The APES MP3 is stored as base64 text and materialized into `res/raw/apes_messenger_ringtone.mp3` by a Gradle task before Android resource processing.

## Android behavior and limitations

- Android 8+ uses notification channel `apes_incoming_calls_v3` for the foreground-service notification. A new channel ID avoids inheriting the old one-shot notification sound setting.
- Android 13+ requires notification permission for the normal call notification.
- Android 12+ restricts background foreground-service starts; a high-priority FCM message is an allowed start case. If FCM downgrades delivery priority, APES displays the fallback notification instead of attempting a disallowed foreground-service start.
- Android 14+ requires the foreground-service type and its matching permission; APES declares `mediaPlayback` and `FOREGROUND_SERVICE_MEDIA_PLAYBACK`.
- Do Not Disturb, silent mode, channel settings, battery restrictions, network availability, and force-stop behavior vary by device manufacturer.
- This WebView host does not yet provide native WebRTC audio routing or Android Telecom integration for an ongoing call. Call media still uses the existing APES web calling implementation.
- Browser/PWA Web Push notifications remain governed by browser and OS notification behavior; repeatable background ringtone playback is provided by the native Android APK.

## Release gates

- Confirm `FCM_SERVICE_ACCOUNT_JSON` is configured in Supabase Secrets without exposing its value.
- Build debug APK successfully in CI.
- Install the updated APK on physical Android devices and confirm automatic FCM token registration after sign-in.
- Test incoming calls from a second APES account/device: foreground, background, locked screen, app process swiped away, denied notification permission, DND, expired call, duplicate push, Accept, and Reject.
- Confirm the APES melody plays up to 8 rounds and stops immediately on Accept, Reject, or remote call end.
- Confirm the notification exposes call actions rather than media-player controls.
- Build/sign a release APK or AAB only after debug build and physical-device tests pass.

The native Android APK is separate from the browser/PWA installation and requires physical-device verification for end-to-end call delivery.
