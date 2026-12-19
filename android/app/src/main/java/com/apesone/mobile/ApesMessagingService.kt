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
  val d = message.data
  if (d["type"] != "apes_incoming_call") return
  val callId = d["callId"] ?: return
  val conversationId = d["conversationId"] ?: return
  createChannel()
  val open = Intent(this, MainActivity::class.java).apply {
   flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
   putExtra("callId", callId); putExtra("conversationId", conversationId)
  }
  val pi = PendingIntent.getActivity(this, callId.hashCode(), open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  val n = NotificationCompat.Builder(this, CHANNEL_ID)
   .setSmallIcon(R.drawable.ic_apes_notification).setContentTitle("สายเรียกเข้าจากเพื่อนใน APES")
   .setContentText(d["callerName"] ?: "มีคนกำลังโทรหาคุณ")
   .setCategory(NotificationCompat.CATEGORY_CALL).setPriority(NotificationCompat.PRIORITY_MAX)
   .setVisibility(NotificationCompat.VISIBILITY_PUBLIC).setOngoing(true).setAutoCancel(false)
   .setContentIntent(pi).addAction(0, "เปิดเพื่อรับสาย", pi).setFullScreenIntent(pi, true).build()
  NotificationManagerCompat.from(this).notify(callId.hashCode(), n)
 }
 private fun createChannel() {
  if (Build.VERSION.SDK_INT < 26) return
  val manager = getSystemService(NotificationManager::class.java)
  if (manager.getNotificationChannel(CHANNEL_ID) != null) return
  val sound = Uri.parse("android.resource://$packageName/${R.raw.apes_messenger_ringtone}")
  val attrs = AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build()
  val channel = NotificationChannel(CHANNEL_ID, "สายเรียกเข้า APES", NotificationManager.IMPORTANCE_HIGH).apply {
   description = "เสียงเมโลดีเฉพาะสำหรับสายเรียกเข้า APES"
   setSound(sound, attrs); enableVibration(true); vibrationPattern = longArrayOf(0,500,250,500,250,800)
   lockscreenVisibility = Notification.VISIBILITY_PUBLIC
  }
  manager.createNotificationChannel(channel)
 }
 override fun onNewToken(token: String) {
  // Integration point: register token with authenticated APES native-device endpoint.
  // Do not log FCM tokens.
 }
 companion object { const val CHANNEL_ID = "apes_incoming_calls_v1" }
}
