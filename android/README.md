# APES Android Native Incoming Calls

Native Android host for APES Messenger using Firebase Cloud Messaging (FCM) and the APES ringtone in a dedicated Android notification channel.

## Integration implemented in this branch

- Firebase app configuration is stored at `android/app/google-services.json` for package `com.apesone.mobile`.
- Android obtains and locally stores its FCM installation token.
- The WebView exposes the token only to the APES website through the `ApesNative` JavaScript bridge.
- After a member signs in, `assets/apes-call-push.js` registers the token through the authenticated `apes-call-push` Edge Function.
- The new private `apes_fcm_tokens` table is defined in migration `20261219140000_apes_android_fcm_tokens.sql`; RLS is enabled and client roles have no table privileges.
- The Edge Function signs a short-lived OAuth assertion with the Firebase service-account private key and sends high-priority, data-only FCM messages. The existing Web Push delivery remains available for browser/PWA installs.
- Native notification Accept / Reject actions open the exact Messenger call and pass the action into the existing authenticated call-session lifecycle.
- The Firebase service-account JSON is not stored in this repository.

## Required Supabase release order

1. Confirm the Edge Function secret named `FCM_SERVICE_ACCOUNT_JSON` is configured. Its value must never be copied into GitHub, Android resources, browser code, logs, or chat.
2. Apply migration `supabase/migrations/20261219140000_apes_android_fcm_tokens.sql`.
3. Deploy the updated `supabase/functions/apes-call-push` function only after the migration is applied.
4. Sign in to APES from the Android app. The app should register the FCM token automatically; there is no separate manual token-entry step.
5. Trigger a test call from a second APES account/device and inspect the sanitized delivery counts in the call response/logs.

The branch is not deployed to production. The updated Edge Function source and migration are committed to the draft PR only.

## Build

Open the `android/` directory in Android Studio with JDK 17 and Android SDK 35 installed, allow Gradle sync to complete, then build the `app` debug variant.

The APES MP3 is stored as base64 text and materialized into `res/raw/apes_messenger_ringtone.mp3` by the Gradle task during resource processing.

## Android behavior and limitations

- Android 8+ uses notification channel `apes_incoming_calls_v1`. Channel sound cannot be changed after the channel is created; reinstalling the app or creating a new channel may be required if a device has already cached a previous channel configuration.
- Android 13+ requires notification permission.
- Android 14+ may restrict full-screen intent access. A high-priority notification and channel ringtone can still be delivered, but full-screen presentation depends on OS permission and device policy.
- DND, silent mode, channel settings, battery restrictions, network availability, and force-stop behavior vary by device manufacturer.
- This WebView host does not yet provide native WebRTC audio routing or Android Telecom integration for an ongoing call. The actual call media still uses the existing APES web calling implementation.

## Release gates

- Apply the migration and deploy the updated Edge Function after verifying the secret is configured.
- Build debug and release APK/AAB successfully in Android Studio.
- Test with two physical Android devices: foreground, background, locked screen, app process swiped away, permission denied, DND, expired call, duplicate push, and Accept / Reject.
- Confirm the APES melody plays from the native notification channel and the notification exposes call actions rather than media-player controls.
- Sign and distribute only after ART review.
