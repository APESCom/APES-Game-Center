# APES ONE Android app

## Distribution and security

The Android installer is distributed directly from the official APES website and the linked GitHub Release. The release workflow is designed to publish **release-signed APKs only**. It deliberately fails closed if the persistent signing-key secrets are missing; it must never silently fall back to a debug key.

Public verification instructions: https://apesone.com/android-security.html

### One-time release signing setup (ART / account owner)

1. Create a long-lived production keystore on a trusted, encrypted computer. Keep at least two offline backups in separate secure locations. Never commit the keystore, passwords, or private key to this repository, chat, issue, or build log.

   Example (run locally with JDK 17; choose a strong unique password and keep it safe):
   ```bash
   keytool -genkeypair -v -keystore apes-release.jks -alias apes-release -keyalg RSA -keysize 4096 -validity 10000
   ```

2. Record the SHA-256 certificate fingerprint:
   ```bash
   keytool -list -v -keystore apes-release.jks -alias apes-release
   ```
   This signing identity must remain unchanged for every future APK update. Losing it means existing installations cannot receive normal in-place updates.

3. In GitHub repository Settings → Secrets and variables → Actions, add these **repository Actions secrets**:
   - `APES_ANDROID_KEYSTORE_BASE64`: Base64-encoded bytes of `apes-release.jks` (PowerShell: `[Convert]::ToBase64String([IO.File]::ReadAllBytes(".\\apes-release.jks"))`; copy the output directly into the secret field).
   - `APES_ANDROID_KEYSTORE_PASSWORD`: keystore password.
   - `APES_ANDROID_KEY_ALIAS`: `apes-release` (or the alias chosen during key generation).
   - `APES_ANDROID_KEY_PASSWORD`: private-key password.

4. Do not upload the keystore as a repository file or GitHub Release asset. Restrict repository administration and Actions-secret access to trusted maintainers.

5. Before public distribution, use the same production key to register package `com.apesone.mobile` in Android Developer Console and complete the required developer identity verification. Follow Google's current official process. The APK signing key and Android developer identity registration are related but separate controls.

6. Only after secrets are configured, trigger the `Publish APES Android installer` workflow from the main branch. It builds `assembleRelease`, verifies the APK signature, and publishes the APK, file SHA-256, signer certificate SHA-256, and a verification summary. It does not publish a debug APK.

### Important release rules

- Never generate a new signing key for a routine update.
- Never ask users to disable Play Protect or bypass Android security warnings.
- If the signing key is lost or compromised, stop releases and follow a deliberate key-rotation/recovery plan; do not overwrite the existing signing identity casually.
- A matching file hash proves file integrity relative to the published checksum. A matching signer fingerprint proves continuity of the signing certificate. Neither alone guarantees that software is vulnerability-free.
- Android developer verification confirms developer identity and package ownership; it is not a malware review or a guarantee of safety.

## Build

CI uses JDK 17 and Gradle 8.9. The Android release build requires the four signing secrets above. For local development, use:

```bash
gradle -p android assembleDebug
```

The APES MP3 is stored as base64 text and materialized into `res/raw/apes_messenger_ringtone.mp3` by a Gradle task before Android resource processing.

## Android behavior and limitations

- Package: `com.apesone.mobile`.
- Android 8+ uses notification channel `apes_incoming_calls_v2`.
- Android 13+ requires notification permission.
- Android 14+ may restrict full-screen intent access. Full-screen presentation depends on OS permission and device policy.
- Do Not Disturb, silent mode, channel settings, battery restrictions, network availability, and force-stop behavior vary by device manufacturer.
- Call media still uses the existing APES WebView/WebRTC implementation; this is not a full native Telecom replacement.
- Physical-device testing is required before claiming incoming-call behavior works in every foreground/background/locked-screen state.
