package com.apesone.mobile

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Intent
import android.media.AudioAttributes
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage

class ApesMessagingService : FirebaseMessagingService() {
 override fun onMessageReceived(message: RemoteMessage) {
  val data = message.data
  val callId = data["callId"] ?: return
  if (data["type"] == "apes_call_ended") {
   NotificationManagerCompat.from(this).cancel(callId.hashCode())
   return
  }
  if (data["type"] != "apes_incoming_call") return
  val conversationId = data["conversationId"] ?: return
  val callerName = data["callerName"] ?: "สมาชิก APES"
  createChannel()

  fun callIntent(action: String? = null): PendingIntent {
   val intent = Intent(this, MainActivity::class.java).apply {
    flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
    putExtra("callId", callId)
    putExtra("conversationId", conversationId)
    if (action != null) putExtra("callAction", action)
   }
   val requestCode = callId.hashCode() + (action?.hashCode() ?: 0)
   return PendingIntent.getActivity(
    this, requestCode, intent,
    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
   )
  }

  val notification = NotificationCompat.Builder(this, CHANNEL_ID)
   .setSmallIcon(R.drawable.ic_apes_notification)
   .setContentTitle("สายเรียกเข้าจาก $callerName")
   .setContentText(if (data["callKind"] == "video") "สายวิดีโอเรียกเข้า" else "สายเสียงเรียกเข้า")
   .setCategory(NotificationCompat.CATEGORY_CALL)
   .setPriority(NotificationCompat.PRIORITY_MAX)
   .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
   .setOngoing(true)
   .setAutoCancel(false)
   .setTimeoutAfter(90_000)
   .setContentIntent(callIntent())
   .addAction(0, "รับสาย", callIntent("accept"))
   .addAction(0, "ปฏิเสธ", callIntent("reject"))
   .setFullScreenIntent(callIntent(), true)
   .build()

  try {
   NotificationManagerCompat.from(this).notify(callId.hashCode(), notification)
  } catch (security: SecurityException) {
   // Android 13+ notification permission may have been denied by the user.
   android.util.Log.w("APES_CALL", "Notification permission unavailable")
  }
 }

 private fun createChannel() {
  if (Build.VERSION.SDK_INT < 26) return
  val manager = getSystemService(NotificationManager::class.java)
  if (manager.getNotificationChannel(CHANNEL_ID) != null) return
  val sound = Uri.parse("android.resource://$packageName/${R.raw.apes_messenger_ringtone}")
  val attributes = AudioAttributes.Builder()
   .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
   .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
   .build()
  val channel = NotificationChannel(
   CHANNEL_ID, "สายเรียกเข้า APES", NotificationManager.IMPORTANCE_HIGH
  ).apply {
   description = "เสียงเมโลดีเฉพาะสำหรับสายเรียกเข้า APES"
   setSound(sound, attributes)
   enableVibration(true)
   vibrationPattern = longArrayOf(0, 500, 250, 500, 250, 800)
   lockscreenVisibility = Notification.VISIBILITY_PUBLIC
  }
  manager.createNotificationChannel(channel)
 }

 override fun onNewToken(token: String) {
  getSharedPreferences("apes_native", MODE_PRIVATE).edit()
   .putString("fcm_token", token)
   .apply()
  sendBroadcast(Intent(MainActivity.ACTION_FCM_TOKEN_REFRESHED).setPackage(packageName))
  // The authenticated WebView registers this token with APES after sign-in.
 }

 companion object {
  const val CHANNEL_ID = "apes_incoming_calls_v2"
 }
}
