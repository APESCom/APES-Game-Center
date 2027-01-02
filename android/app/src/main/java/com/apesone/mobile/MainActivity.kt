package com.apesone.mobile

import android.Manifest
import android.app.Activity
import android.app.DownloadManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.os.Handler
import android.os.Looper
import android.webkit.JavascriptInterface
import android.webkit.PermissionRequest
import android.webkit.WebChromeClient
import android.webkit.ValueCallback
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import com.google.firebase.messaging.FirebaseMessaging

open class MainActivity : Activity() {
 companion object {
  const val ACTION_FCM_TOKEN_REFRESHED = "com.apesone.mobile.FCM_TOKEN_REFRESHED"
 }
 private lateinit var web: WebView
 private var pendingWebPermissionRequest: PermissionRequest? = null
 private var pendingFileChooser: ValueCallback<Array<Uri>>? = null
 private val FILE_CHOOSER_REQUEST_CODE = 703
 private var tokenReceiverRegistered = false
 private var pendingInstallDownloadId = -1L
 private var lastMainFrameUrl: String? = null
 private var mainFrameRetryCount = 0
 private var pendingMainFrameRetry: Runnable? = null
 private val mainFrameRetryHandler = Handler(Looper.getMainLooper())

 private fun cancelPendingMainFrameRetry() {
  pendingMainFrameRetry?.let(mainFrameRetryHandler::removeCallbacks)
  pendingMainFrameRetry = null
 }

 private fun retryMainFrameLoad(view: WebView, failedUrl: String, reason: String) {
  val uri = runCatching { Uri.parse(failedUrl) }.getOrNull() ?: return
  if (uri.scheme != "https" || uri.host !in setOf("apesone.com", "www.apesone.com")) return
  if (pendingMainFrameRetry != null) return
  if (mainFrameRetryCount >= 2) {
   android.util.Log.w("APES_WEBVIEW", "Home page load failed after retries: $reason")
   return
  }

  mainFrameRetryCount += 1
  val retryNumber = mainFrameRetryCount
  val delayMs = 900L * retryNumber
  android.util.Log.w("APES_WEBVIEW", "Main-frame load failed; retry $retryNumber/2 in ${delayMs}ms: $reason")
  val retry = Runnable {
   pendingMainFrameRetry = null
   if (!::web.isInitialized || view !== web || isFinishing || isDestroyed || view.url != failedUrl) return@Runnable
   view.loadUrl(failedUrl, mapOf("Cache-Control" to "no-cache"))
  }
  pendingMainFrameRetry = retry
  mainFrameRetryHandler.postDelayed(retry, delayMs)
 }
 private var installReceiverRegistered = false
 private val installDownloadReceiver = object : BroadcastReceiver() {
  override fun onReceive(context: Context?, intent: Intent?) {
   val id = intent?.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1L) ?: -1L
   if (id == pendingInstallDownloadId) openDownloadedApk(id)
  }
 }
 private val tokenRefreshReceiver = object : BroadcastReceiver() {
  override fun onReceive(context: Context?, intent: Intent?) { syncFcmToken() }
 }

 inner class ApesBridge {
  @JavascriptInterface
  fun installApk(url: String) { runOnUiThread { downloadAndInstallApk(url) } }

  @JavascriptInterface
  fun openChatApp() {
   runOnUiThread {
    startActivity(Intent(this@MainActivity, ChatActivity::class.java))
   }
  }

  @JavascriptInterface
  fun openExternalBrowser(url: String) {
   val uri = try { Uri.parse(url) } catch (_: Exception) { return }
   if (
    uri.scheme != "https" ||
    uri.host !in setOf("apesone.com", "www.apesone.com") ||
    uri.path !in setOf("/messenger.html", "/chat/index.html")
   ) return

   runOnUiThread {
    try {
     startActivity(Intent(Intent.ACTION_VIEW, uri))
    } catch (error: Exception) {
     android.util.Log.e("APES_INSTALL", "Could not open APES CHAT in the external browser", error)
    }
   }
  }

  @JavascriptInterface
  fun stopIncomingRingtone(callId: String) {
   if (callId.isNotBlank()) ApesRingtoneService.stop(this@MainActivity, callId)
  }

  @JavascriptInterface
  fun getFcmToken(): String =
   getSharedPreferences("apes_native", MODE_PRIVATE).getString("fcm_token", "") ?: ""

  @JavascriptInterface
  fun getAppVersionName(): String =
   runCatching { packageManager.getPackageInfo(packageName, 0).versionName ?: "" }.getOrDefault("")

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

   override fun onPageStarted(view: WebView, url: String, favicon: android.graphics.Bitmap?) {
    if (url != lastMainFrameUrl) {
     cancelPendingMainFrameRetry()
     lastMainFrameUrl = url
     mainFrameRetryCount = 0
    }
   }

   override fun onPageFinished(view: WebView, url: String) {
    if (pendingMainFrameRetry == null) mainFrameRetryCount = 0
    view.evaluateJavascript("window.dispatchEvent(new Event('apes:native-ready'))", null)
   }

   override fun onReceivedError(
    view: WebView,
    request: WebResourceRequest,
    error: android.webkit.WebResourceError
   ) {
    if (request.isForMainFrame) {
     retryMainFrameLoad(view, request.url.toString(), error.description?.toString() ?: "network error ${error.errorCode}")
    }
   }

   override fun onReceivedHttpError(
    view: WebView,
    request: WebResourceRequest,
    errorResponse: android.webkit.WebResourceResponse
   ) {
    if (request.isForMainFrame && errorResponse.statusCode >= 500) {
     retryMainFrameLoad(view, request.url.toString(), "HTTP ${errorResponse.statusCode}")
    }
   }
  }
  web.webChromeClient = object : WebChromeClient() {
   override fun onShowFileChooser(
    view: WebView,
    filePathCallback: ValueCallback<Array<Uri>>,
    fileChooserParams: WebChromeClient.FileChooserParams
   ): Boolean {
    // Android WebView does not open the system picker unless the host Activity
    // implements this callback. Complete any older request before replacing it.
    pendingFileChooser?.onReceiveValue(null)
    pendingFileChooser = filePathCallback
    return try {
     val intent = fileChooserParams.createIntent()
     startActivityForResult(intent, FILE_CHOOSER_REQUEST_CODE)
     true
    } catch (error: Exception) {
     pendingFileChooser?.onReceiveValue(null)
     pendingFileChooser = null
     android.util.Log.e("APES_FILE_PICKER", "Could not open the system file picker", error)
     false
    }
   }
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

  val hasCallIntent = !intent?.getStringExtra("callId").isNullOrBlank() &&
   !intent?.getStringExtra("conversationId").isNullOrBlank()
  if (hasCallIntent) {
   openCall(intent)
  } else {
   // The WebView is newly created above on every Activity recreation. Restore its
   // own saved navigation state when possible; otherwise always load the entry page.
   // Skipping loadUrl just because savedInstanceState exists leaves a blank WebView.
   val restored = savedInstanceState?.let { web.restoreState(it) } != null
   if (!restored) {
    val entryUrl = if (this is ChatActivity) {
     "https://apesone.com/chat/index.html?source=android-native-chat"
    } else {
     "https://apesone.com/index.html?source=android-native"
    }
    web.loadUrl(entryUrl)
   }
  }
 }

 override fun onSaveInstanceState(outState: Bundle) {
  if (::web.isInitialized) web.saveState(outState)
  super.onSaveInstanceState(outState)
 }

 override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
  super.onActivityResult(requestCode, resultCode, data)
  if (requestCode != FILE_CHOOSER_REQUEST_CODE) return
  val callback = pendingFileChooser ?: return
  pendingFileChooser = null
  val results = if (resultCode == RESULT_OK) {
   WebChromeClient.FileChooserParams.parseResult(resultCode, data)
  } else null
  callback.onReceiveValue(results)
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
  if (!installReceiverRegistered) {
   ContextCompat.registerReceiver(this, installDownloadReceiver, IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE), ContextCompat.RECEIVER_EXPORTED)
   installReceiverRegistered = true
  }
  if (!tokenReceiverRegistered) {
   ContextCompat.registerReceiver(
    this, tokenRefreshReceiver, IntentFilter(ACTION_FCM_TOKEN_REFRESHED),
    ContextCompat.RECEIVER_NOT_EXPORTED
   )
   tokenReceiverRegistered = true
  }
 }

 override fun onStop() {
  if (installReceiverRegistered) { unregisterReceiver(installDownloadReceiver); installReceiverRegistered = false }
  if (tokenReceiverRegistered) {
   unregisterReceiver(tokenRefreshReceiver)
   tokenReceiverRegistered = false
  }
  super.onStop()
 }

 override fun onResume() {
  super.onResume()
  syncFcmToken()
  if (pendingInstallDownloadId > 0 && Build.VERSION.SDK_INT >= 26 && packageManager.canRequestPackageInstalls()) openDownloadedApk(pendingInstallDownloadId)
 }


 private fun downloadAndInstallApk(url: String) {
  // Only download the exact official APES installer URL. This also prevents the
  // JavaScript bridge from being used to fetch arbitrary release assets.
  if (url.trim() != ApesInstallerDownloads.APK_DOWNLOAD_URL) return
  try {
   val manager = getSystemService(DOWNLOAD_SERVICE) as DownloadManager
   // Remove earlier APES installer records/files before creating the next one,
   // so repeat downloads do not create APES-ONE-Android (1).apk, (2).apk, etc.
   pendingInstallDownloadId = -1L
   ApesInstallerDownloads.removePreviousDownloads(this)
   val request = DownloadManager.Request(Uri.parse(ApesInstallerDownloads.APK_DOWNLOAD_URL))
    .setTitle("APES ONE + APES CHAT Android")
    .setDescription("ติดตั้งครั้งเดียว ได้ไอคอน APES ONE และ APES CHAT")
    .setMimeType("application/vnd.android.package-archive")
    .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
    .setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, "APES-ONE-Android.apk")
    .setAllowedOverMetered(true)
    .setAllowedOverRoaming(false)
   pendingInstallDownloadId = manager.enqueue(request)
  } catch (_: Exception) { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(ApesInstallerDownloads.APK_DOWNLOAD_URL))) }
 }

 private fun openDownloadedApk(id: Long) {
  val manager = getSystemService(DOWNLOAD_SERVICE) as DownloadManager
  val uri = manager.getUriForDownloadedFile(id) ?: return
  if (Build.VERSION.SDK_INT >= 26 && !packageManager.canRequestPackageInstalls()) {
   startActivity(Intent(android.provider.Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:$packageName")))
   return
  }
  val install = Intent(Intent.ACTION_VIEW).apply {
   setDataAndType(uri, "application/vnd.android.package-archive")
   addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
   addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
  }
  try { startActivity(install) } catch (_: Exception) { startActivity(Intent(DownloadManager.ACTION_VIEW_DOWNLOADS)) }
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
  val callAction = intent.getStringExtra("callAction")
  // Tapping the notification body only opens the call screen. Stop the ringtone
  // immediately only when the user explicitly accepts or rejects the call.
  if (callAction == "accept" || callAction == "reject") {
   ApesRingtoneService.stop(this, callId)
  }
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
