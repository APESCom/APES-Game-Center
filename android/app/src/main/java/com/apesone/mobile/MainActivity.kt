package com.apesone.mobile
import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.webkit.WebChromeClient
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
class MainActivity : Activity() {
 private lateinit var web: WebView
 override fun onCreate(savedInstanceState: Bundle?) {
  super.onCreate(savedInstanceState)
  if (Build.VERSION.SDK_INT >= 33 && ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) ActivityCompat.requestPermissions(this, arrayOf(Manifest.permission.POST_NOTIFICATIONS), 701)
  web = WebView(this); web.settings.javaScriptEnabled = true; web.settings.domStorageEnabled = true
  web.webViewClient = WebViewClient(); web.webChromeClient = WebChromeClient(); setContentView(web)
  openCall(intent)
  if (savedInstanceState == null && intent?.hasExtra("callId") != true) web.loadUrl("https://apesone.com/index.html?source=android-native")
 }
 override fun onNewIntent(intent: Intent) { super.onNewIntent(intent); setIntent(intent); openCall(intent) }
 private fun openCall(i: Intent?) {
  val call = i?.getStringExtra("callId") ?: return
  val conversation = i.getStringExtra("conversationId") ?: return
  val url = Uri.parse("https://apesone.com/messenger.html?incomingCall=$call&conversation=$conversation")
  web.loadUrl(url.toString())
 }
}
