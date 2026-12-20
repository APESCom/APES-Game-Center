package com.apesone.mobile

import android.Manifest
import android.app.Activity
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.webkit.JavascriptInterface
import android.webkit.PermissionRequest
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import com.google.firebase.messaging.FirebaseMessaging

class MainActivity : Activity() {
 companion object {
  const val ACTION_FCM_TOKEN_REFRESHED = "com.apesone.mobile.FCM_TOKEN_REFRESHED"
 }
 private lateinit var web: WebView
 private var pendingWebPermissionRequest: PermissionRequest? = null
 private var tokenReceiverRegistered = false
 private val tokenRefreshReceiver = object : BroadcastReceiver() {
  override fun onReceive(context: Context?, intent: Intent?) { syncFcmToken() }
 }

 inner class ApesBridge {
  @JavascriptInterface
  fun getFcmToken(): String =
   getSharedPreferences("apes_native", MODE_PRIVATE).getString("fcm_token", "") ?: ""

  @JavascriptInterface
  fun areNotificationsEnabled(): Boolean =
   androidx.core.app.NotificationManagerCompat.from(this@MainActivity).areNotificationsEnabled()

  @JavascriptInterface
  fun requestNotificationPermission() {
   if (Build.VERSION.SDK_INT >= 33 &&
    ContextCompat.checkSelfPermission(this@MainActivity, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
   ) {
    runOnUiThread {
     ActivityCompat.requestPermissions(this@MainActivity, arrayOf(Manifest.permission.POST_NOTIFICATIONS), 701)
    }
   }
  }
 }

 override fun onCreate(savedInstanceState: Bundle?) {
  super.onCreate(savedInstanceState)
  if (Build.VERSION.SDK_INT >= 33 &&
   ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
  ) {
   ActivityCompat.requestPermissions(this, arrayOf(Manifest.permission.POST_NOTIFICATIONS), 701)
  }

  web = WebView(this)
  web.settings.javaScriptEnabled = true
  web.settings.domStorageEnabled = true
  web.settings.allowFileAccess = false
  web.settings.allowContentAccess = false
  web.settings.mediaPlaybackRequiresUserGesture = false
  web.addJavascriptInterface(ApesBridge(), "ApesNative")
  web.webViewClient = object : WebViewClient() {
   override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
    val uri = request.url
    if (uri.scheme == "https" && (uri.host == "apesone.com" || uri.host == "www.apesone.com")) return false
    return try {
     startActivity(Intent(Intent.ACTION_VIEW, uri))
     true
    } catch (_: Exception) { true }
   }

   override fun onPageFinished(view: WebView, url: String) {
    view.evaluateJavascript("window.dispatchEvent(new Event('apes:native-ready'))", null)
   }
  }
  web.webChromeClient = object : WebChromeClient() {
   override fun onPermissionRequest(request: PermissionRequest) {
    runOnUiThread {
     val origin = request.origin
     if (origin.scheme != "https" || origin.host !in setOf("apesone.com", "www.apesone.com")) {
      request.deny()
      return@runOnUiThread
     }

     val allowedResources = request.resources.filter { resource ->
      resource == PermissionRequest.RESOURCE_AUDIO_CAPTURE || resource == PermissionRequest.RESOURCE_VIDEO_CAPTURE
     }.toTypedArray()
     if (allowedResources.isEmpty()) {
      request.deny()
      return@runOnUiThread
     }

     val required = mutableListOf<String>()
     if (PermissionRequest.RESOURCE_AUDIO_CAPTURE in allowedResources &&
      ContextCompat.checkSelfPermission(this@MainActivity, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED
     ) required.add(Manifest.permission.RECORD_AUDIO)
     if (PermissionRequest.RESOURCE_VIDEO_CAPTURE in allowedResources &&
      ContextCompat.checkSelfPermission(this@MainActivity, Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED
     ) required.add(Manifest.permission.CAMERA)

     if (required.isEmpty()) {
      request.grant(allowedResources)
     } else {
      pendingWebPermissionRequest?.deny()
      pendingWebPermissionRequest = request
      ActivityCompat.requestPermissions(this@MainActivity, required.distinct().toTypedArray(), 702)
     }
    }
   }

   override fun onPermissionRequestCanceled(request: PermissionRequest) {
    if (pendingWebPermissionRequest === request) pendingWebPermissionRequest = null
   }
  }
  setContentView(web)

  syncFcmToken()

  openCall(intent)
  if (savedInstanceState == null && intent?.hasExtra("callId") != true) {
   web.loadUrl("https://apesone.com/index.html?source=android-native")
  }
 }

 override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
  super.onRequestPermissionsResult(requestCode, permissions, grantResults)
  if (requestCode != 702) return
  val request = pendingWebPermissionRequest ?: return
  pendingWebPermissionRequest = null
  val granted = request.resources.filter { resource ->
   when (resource) {
    PermissionRequest.RESOURCE_AUDIO_CAPTURE ->
     ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
    PermissionRequest.RESOURCE_VIDEO_CAPTURE ->
     ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
    else -> false
   }
  }.toTypedArray()
  if (granted.isNotEmpty()) request.grant(granted) else request.deny()
 }

 override fun onStart() {
  super.onStart()
  if (!tokenReceiverRegistered) {
   ContextCompat.registerReceiver(
    this, tokenRefreshReceiver, IntentFilter(ACTION_FCM_TOKEN_REFRESHED),
    ContextCompat.RECEIVER_NOT_EXPORTED
   )
   tokenReceiverRegistered = true
  }
 }

 override fun onStop() {
  if (tokenReceiverRegistered) {
   unregisterReceiver(tokenRefreshReceiver)
   tokenReceiverRegistered = false
  }
  super.onStop()
 }

 override fun onResume() {
  super.onResume()
  syncFcmToken()
 }

 private fun syncFcmToken() {
  if (!::web.isInitialized) return
  FirebaseMessaging.getInstance().token.addOnSuccessListener { token ->
   getSharedPreferences("apes_native", MODE_PRIVATE).edit().putString("fcm_token", token).apply()
   web.post { web.evaluateJavascript("window.dispatchEvent(new Event('apes:native-ready'))", null) }
  }
 }

 override fun onNewIntent(intent: Intent) {
  super.onNewIntent(intent)
  setIntent(intent)
  openCall(intent)
 }

 private fun openCall(intent: Intent?) {
  val callId = intent?.getStringExtra("callId") ?: return
  val conversationId = intent.getStringExtra("conversationId") ?: return
  androidx.core.app.NotificationManagerCompat.from(this).cancel(callId.hashCode())
  val callAction = intent.getStringExtra("callAction")
  val uri = Uri.parse("https://apesone.com/messenger.html")
   .buildUpon()
   .appendQueryParameter("incomingCall", callId)
   .appendQueryParameter("conversation", conversationId)
  if (callAction == "accept" || callAction == "reject") {
   uri.appendQueryParameter("callAction", callAction)
  }
  web.loadUrl(uri.build().toString())
 }
}
