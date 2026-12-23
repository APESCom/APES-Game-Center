package com.apesone.mobile

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat

internal object ApesCallNotification {
    const val RINGING_CHANNEL_ID = "apes_incoming_calls_v3"
    private const val FALLBACK_CHANNEL_ID = "apes_incoming_calls_fallback_v1"

    fun ensureChannels(context: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return

        val manager = context.getSystemService(NotificationManager::class.java)
        val ringtoneUri = Uri.parse(
            "android.resource://" + context.packageName + "/" + R.raw.apes_messenger_ringtone
        )
        val ringtoneAttributes = AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build()

        if (manager.getNotificationChannel(RINGING_CHANNEL_ID) == null) {
            val silentChannel = NotificationChannel(
                RINGING_CHANNEL_ID,
                "สายเรียกเข้า APES",
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = "การแจ้งเตือนสายเรียกเข้า โดยเสียงเรียกเข้าจะเล่นผ่านระบบ APES"
                setSound(null, null)
                enableVibration(true)
                vibrationPattern = longArrayOf(0, 500, 250, 500, 250, 800)
                lockscreenVisibility = Notification.VISIBILITY_PUBLIC
            }
            manager.createNotificationChannel(silentChannel)
        }

        if (manager.getNotificationChannel(FALLBACK_CHANNEL_ID) == null) {
            val fallbackChannel = NotificationChannel(
                FALLBACK_CHANNEL_ID,
                "สายเรียกเข้า APES (สำรอง)",
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = "เสียงแจ้งเตือนสำรอง เมื่อ Android ไม่อนุญาตให้เริ่มระบบเสียงเรียกเข้า"
                setSound(ringtoneUri, ringtoneAttributes)
                enableVibration(true)
                vibrationPattern = longArrayOf(0, 500, 250, 500, 250, 800)
                lockscreenVisibility = Notification.VISIBILITY_PUBLIC
            }
            manager.createNotificationChannel(fallbackChannel)
        }
    }

    fun notificationId(callId: String): Int = callId.hashCode()

    fun build(
        context: Context,
        callId: String,
        conversationId: String,
        callerName: String,
        callKind: String,
        useFallbackSound: Boolean
    ): Notification {
        val channelId = if (useFallbackSound) FALLBACK_CHANNEL_ID else RINGING_CHANNEL_ID
        return NotificationCompat.Builder(context, channelId)
            .setSmallIcon(R.drawable.ic_apes_notification)
            .setContentTitle("สายเรียกเข้าจาก " + callerName)
            .setContentText(
                if (callKind == "video") "สายวิดีโอเรียกเข้า" else "สายเสียงเรียกเข้า"
            )
            .setCategory(NotificationCompat.CATEGORY_CALL)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setOngoing(true)
            .setAutoCancel(false)
            .setTimeoutAfter(90_000L)
            .setContentIntent(callIntent(context, callId, conversationId, null))
            .addAction(0, "รับสาย", callIntent(context, callId, conversationId, "accept"))
            .addAction(0, "ปฏิเสธ", callIntent(context, callId, conversationId, "reject"))
            .setFullScreenIntent(callIntent(context, callId, conversationId, null), true)
            .build()
    }

    private fun callIntent(
        context: Context,
        callId: String,
        conversationId: String,
        action: String?
    ): PendingIntent {
        val intent = Intent(context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or
                Intent.FLAG_ACTIVITY_CLEAR_TOP or
                Intent.FLAG_ACTIVITY_SINGLE_TOP
            putExtra("callId", callId)
            putExtra("conversationId", conversationId)
            if (action != null) putExtra("callAction", action)
        }
        val requestCode = notificationId(callId) * 31 + (action?.hashCode() ?: 0)
        return PendingIntent.getActivity(
            context,
            requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
    }
}
