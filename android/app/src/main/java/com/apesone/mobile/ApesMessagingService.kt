package com.apesone.mobile

import android.content.Intent
import android.util.Log
import androidx.core.app.NotificationManagerCompat
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage

class ApesMessagingService : FirebaseMessagingService() {
    override fun onMessageReceived(message: RemoteMessage) {
        val data = message.data
        val callId = data["callId"] ?: return

        if (data["type"] == "apes_call_ended") {
            ApesRingtoneService.stop(this, callId)
            return
        }
        if (data["type"] != "apes_incoming_call") return

        val conversationId = data["conversationId"] ?: return
        val callerName = data["callerName"] ?: "สมาชิก APES"
        val callKind = data["callKind"] ?: "audio"
        ApesCallNotification.ensureChannels(this)

        // Android allows a background foreground-service launch for a high-priority
        // FCM message. If FCM downgrades the delivery, use the notification fallback.
        if (message.priority != RemoteMessage.PRIORITY_HIGH) {
            Log.w(TAG, "Incoming call FCM was not delivered at high priority; using notification fallback")
            showFallback(callId, conversationId, callerName, callKind)
            return
        }

        try {
            ApesRingtoneService.start(this, callId, conversationId, callerName, callKind)
        } catch (error: Exception) {
            Log.w(TAG, "Could not launch the APES ringtone service; using notification fallback", error)
            showFallback(callId, conversationId, callerName, callKind)
        }
    }

    private fun showFallback(
        callId: String,
        conversationId: String,
        callerName: String,
        callKind: String
    ) {
        try {
            NotificationManagerCompat.from(this).notify(
                ApesCallNotification.notificationId(callId),
                ApesCallNotification.build(
                    this,
                    callId,
                    conversationId,
                    callerName,
                    callKind,
                    useFallbackSound = true
                )
            )
        } catch (security: SecurityException) {
            Log.w(TAG, "APES notification permission is unavailable", security)
        }
    }

    override fun onNewToken(token: String) {
        getSharedPreferences("apes_native", MODE_PRIVATE).edit()
            .putString("fcm_token", token)
            .apply()
        sendBroadcast(Intent(MainActivity.ACTION_FCM_TOKEN_REFRESHED).setPackage(packageName))
        // The authenticated WebView registers this token with APES after sign-in.
    }

    companion object {
        private const val TAG = "APES_CALL"
    }
}
