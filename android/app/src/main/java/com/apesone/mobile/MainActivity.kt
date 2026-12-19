package com.apesone.mobile

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import com.google.firebase.messaging.FirebaseMessaging

class MainActivity : Activity() {
 private lateinit var web: WebView

 inner class ApesBridge {
  @JavascriptInterface
  fun getFcmToken(): String =
   getSharedPreferences("apes_native", MODE_PRIVATE).getString("fcm_token", "") ?: ""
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
  web.webChromeClient = WebChromeClient()
  setContentView(web)

  FirebaseMessaging.getInstance().token.addOnSuccessListener { token ->
   getSharedPreferences("apes_native", MODE_PRIVATE).edit().putString("fcm_token", token).apply()
   if (::web.isInitialized) web.post {
    web.evaluateJavascript("window.dispatchEvent(new Event('apes:native-ready'))", null)
   }
  }

  openCall(intent)
  if (savedInstanceState == null && intent?.hasExtra("callId") != true) {
   web.loadUrl("https://apesone.com/index.html?source=android-native")
  }
 }

 override fun onResume() {
  super.onResume()
  if (::web.isInitialized) {
   FirebaseMessaging.getInstance().token.addOnSuccessListener { token ->
    val prefs = getSharedPreferences("apes_native", MODE_PRIVATE)
    if (prefs.getString("fcm_token", "") != token) {
     prefs.edit().putString("fcm_token", token).apply()
     web.post { web.evaluateJavascript("window.dispatchEvent(new Event('apes:native-ready'))", null) }
    }
   }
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
