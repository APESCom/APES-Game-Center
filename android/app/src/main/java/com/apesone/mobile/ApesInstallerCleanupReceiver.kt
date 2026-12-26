package com.apesone.mobile

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log

/**
 * Runs after Android has successfully replaced this app package.
 * At this point the APK used by Package Installer is no longer needed.
 */
class ApesInstallerCleanupReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent?) {
        if (intent?.action != Intent.ACTION_MY_PACKAGE_REPLACED) return
        try {
            ApesInstallerDownloads.removePreviousDownloads(context)
        } catch (error: Exception) {
            Log.w("APES_INSTALL_CLEANUP", "Post-update APK cleanup failed", error)
        }
    }
}
