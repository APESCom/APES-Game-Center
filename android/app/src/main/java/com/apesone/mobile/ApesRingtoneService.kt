package com.apesone.mobile

import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.net.Uri
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.util.Log
import androidx.core.app.NotificationManagerCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat

class ApesRingtoneService : Service() {
    private val mainHandler = Handler(Looper.getMainLooper())
    private var activeCallId: String? = null
    private var ringtonePlayer: MediaPlayer? = null
    private var playedRounds = 0
    private var isForeground = false

    override fun onCreate() {
        super.onCreate()
        runningInstance = this
        ApesCallNotification.ensureChannels(this)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action != ACTION_START) {
            stopSelf(startId)
            return START_NOT_STICKY
        }

        val callId = intent.getStringExtra(EXTRA_CALL_ID)?.takeIf { it.isNotBlank() }
        val conversationId = intent.getStringExtra(EXTRA_CONVERSATION_ID)?.takeIf { it.isNotBlank() }
        if (callId == null || conversationId == null) {
            stopSelf(startId)
            return START_NOT_STICKY
        }

        if (hasRecentStop(this, callId)) {
            NotificationManagerCompat.from(this)
                .cancel(ApesCallNotification.notificationId(callId))
            stopSelf(startId)
            return START_NOT_STICKY
        }

        if (activeCallId == callId && ringtonePlayer != null) {
            return START_NOT_STICKY
        }

        val previousCallId = activeCallId
        releasePlayer()
        if (previousCallId != null) {
            if (isForeground) {
                stopForeground(STOP_FOREGROUND_REMOVE)
                isForeground = false
            }
            NotificationManagerCompat.from(this)
                .cancel(ApesCallNotification.notificationId(previousCallId))
        }

        activeCallId = callId
        playedRounds = 1

        val notification = ApesCallNotification.build(
            this,
            callId,
            conversationId,
            intent.getStringExtra(EXTRA_CALLER_NAME) ?: "สมาชิก APES",
            intent.getStringExtra(EXTRA_CALL_KIND) ?: "audio",
            useFallbackSound = false
        )

        try {
            ServiceCompat.startForeground(
                this,
                ApesCallNotification.notificationId(callId),
                notification,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
            )
            isForeground = true
        } catch (error: Exception) {
            Log.w(TAG, "Could not start the APES ringing foreground service", error)
            showFallbackNotification(
                callId,
                conversationId,
                intent.getStringExtra(EXTRA_CALLER_NAME) ?: "สมาชิก APES",
                intent.getStringExtra(EXTRA_CALL_KIND) ?: "audio"
            )
            activeCallId = null
            stopSelf(startId)
            return START_NOT_STICKY
        }

        startRingtone(callId)
        return START_NOT_STICKY
    }

    private fun startRingtone(callId: String) {
        val player = MediaPlayer()
        ringtonePlayer = player

        try {
            val attributes = AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build()

            player.setAudioAttributes(attributes)
            player.setOnPreparedListener { prepared ->
                if (activeCallId != callId) {
                    releasePlayer()
                    return@setOnPreparedListener
                }
                prepared.setVolume(1f, 1f)
                prepared.start()
            }
            player.setOnCompletionListener { completed ->
                if (activeCallId != callId) return@setOnCompletionListener

                if (playedRounds >= MAX_RING_ROUNDS) {
                    finishRinging(keepNotification = true)
                    return@setOnCompletionListener
                }

                playedRounds += 1
                try {
                    completed.seekTo(0)
                    completed.start()
                } catch (error: Exception) {
                    Log.w(TAG, "Could not replay the APES ringtone", error)
                    finishRinging(keepNotification = true)
                }
            }
            player.setOnErrorListener { _, what, extra ->
                Log.w(TAG, "APES ringtone playback failed: what=$what extra=$extra")
                if (activeCallId == callId) finishRinging(keepNotification = true)
                true
            }

            val ringtoneUri = Uri.parse(
                "android.resource://" + packageName + "/" + R.raw.apes_messenger_ringtone
            )
            player.setDataSource(this, ringtoneUri)
            player.prepareAsync()
        } catch (error: Exception) {
            Log.w(TAG, "Could not prepare the APES ringtone", error)
            finishRinging(keepNotification = true)
        }
    }

    private fun showFallbackNotification(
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
        } catch (error: SecurityException) {
            Log.w(TAG, "APES notification permission is unavailable", error)
        }
    }

    private fun stopForCall(callId: String) {
        if (activeCallId == callId) finishRinging(keepNotification = false)
    }

    private fun finishRinging(keepNotification: Boolean) {
        val finishedCallId = activeCallId
        if (finishedCallId != null) markCallStopped(this, finishedCallId)
        releasePlayer()

        if (isForeground) {
            stopForeground(
                if (keepNotification) STOP_FOREGROUND_DETACH else STOP_FOREGROUND_REMOVE
            )
            isForeground = false
        }

        if (!keepNotification && finishedCallId != null) {
            NotificationManagerCompat.from(this)
                .cancel(ApesCallNotification.notificationId(finishedCallId))
        }

        activeCallId = null
        stopSelf()
    }

    private fun releasePlayer() {
        val player = ringtonePlayer ?: return
        ringtonePlayer = null
        player.setOnPreparedListener(null)
        player.setOnCompletionListener(null)
        player.setOnErrorListener(null)
        runCatching { player.stop() }
        runCatching { player.release() }
    }

    override fun onDestroy() {
        releasePlayer()
        if (runningInstance === this) runningInstance = null
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    companion object {
        private const val TAG = "APES_RINGTONE"
        private const val ACTION_START = "com.apesone.mobile.action.START_RINGTONE"
        private const val EXTRA_CALL_ID = "callId"
        private const val EXTRA_CONVERSATION_ID = "conversationId"
        private const val EXTRA_CALLER_NAME = "callerName"
        private const val EXTRA_CALL_KIND = "callKind"
        private const val MAX_RING_ROUNDS = 8
        private const val STOPPED_CALLS_PREFS = "apes_ringtone_service"
        private const val STOPPED_CALL_PREFIX = "stopped_call_"
        private const val STOPPED_CALL_TTL_MS = 120_000L

        @Volatile
        private var runningInstance: ApesRingtoneService? = null

        fun start(
            context: Context,
            callId: String,
            conversationId: String,
            callerName: String,
            callKind: String
        ) {
            val intent = Intent(context, ApesRingtoneService::class.java).apply {
                action = ACTION_START
                putExtra(EXTRA_CALL_ID, callId)
                putExtra(EXTRA_CONVERSATION_ID, conversationId)
                putExtra(EXTRA_CALLER_NAME, callerName)
                putExtra(EXTRA_CALL_KIND, callKind)
            }
            ContextCompat.startForegroundService(context, intent)
        }

        fun stop(context: Context, callId: String) {
            if (callId.isBlank()) return
            markCallStopped(context, callId)
            NotificationManagerCompat.from(context)
                .cancel(ApesCallNotification.notificationId(callId))
            val instance = runningInstance
            if (instance != null) {
                instance.mainHandler.post { instance.stopForCall(callId) }
            }
        }

        private fun stoppedCallKey(callId: String): String = STOPPED_CALL_PREFIX + callId

        private fun hasRecentStop(context: Context, callId: String): Boolean {
            val preferences = context.getSharedPreferences(STOPPED_CALLS_PREFS, Context.MODE_PRIVATE)
            val key = stoppedCallKey(callId)
            val stoppedUntil = preferences.getLong(key, 0L)
            if (stoppedUntil > System.currentTimeMillis()) return true
            if (stoppedUntil != 0L) preferences.edit().remove(key).apply()
            return false
        }

        private fun markCallStopped(context: Context, callId: String) {
            val preferences = context.getSharedPreferences(STOPPED_CALLS_PREFS, Context.MODE_PRIVATE)
            val now = System.currentTimeMillis()
            val editor = preferences.edit()
                .putLong(stoppedCallKey(callId), now + STOPPED_CALL_TTL_MS)

            preferences.all.forEach { (key, value) ->
                if (
                    key.startsWith(STOPPED_CALL_PREFIX) &&
                    (value as? Long ?: 0L) <= now
                ) {
                    editor.remove(key)
                }
            }
            editor.apply()
        }
    }
}
