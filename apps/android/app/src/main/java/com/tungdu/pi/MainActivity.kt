package com.tungdu.pi

import android.Manifest
import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Bundle
import android.view.WindowInsets
import android.widget.FrameLayout
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.PermissionRequest
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.EditText

/** Pi in a full-screen WebView that keeps running, and hearing, while the phone is locked. */
class MainActivity : Activity() {
    private lateinit var web: WebView
    private var pendingPermission: PermissionRequest? = null
    private var fileCallback: ValueCallback<Array<Uri>>? = null

    private val prefs get() = getSharedPreferences("pi", MODE_PRIVATE)
    // Only the origin: the first build saved whole links, sign-in links too, which are used up once opened.
    private val address get() = prefs.getString("address", null)?.let { Uri.parse(it) }?.let { "${it.scheme}://${it.authority}" }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        web = WebView(this)
        // Android 15 draws apps under the status bar, the navigation bar and the keyboard: keep the page clear of them.
        // A WebView ignores its own padding, so the frame around it takes it.
        val frame = FrameLayout(this).apply { addView(web) }
        setContentView(frame)
        frame.setOnApplyWindowInsetsListener { view, insets ->
            val bars = insets.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.ime() or WindowInsets.Type.displayCutout())
            view.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            WindowInsets.CONSUMED
        }
        CookieManager.getInstance().apply {
            setAcceptCookie(true)
            setAcceptThirdPartyCookies(web, true)
        }
        web.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            mediaPlaybackRequiresUserGesture = false
            allowFileAccess = false
        }
        // Keeps the page's renderer as important as the app while it isn't visible, so it isn't throttled or killed.
        web.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false)
        web.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val home = address?.let { Uri.parse(it).host }
                if (request.url.host == home) return false
                runCatching { startActivity(Intent(Intent.ACTION_VIEW, request.url)) }
                return true
            }

            override fun onPageStarted(view: WebView, url: String?, favicon: android.graphics.Bitmap?) {
                view.evaluateJavascript(WATCH_MIC, null)
            }

            override fun onPageFinished(view: WebView, url: String?) {
                view.evaluateJavascript(WATCH_MIC, null)
            }

            override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
                if (request.isForMainFrame) askAddress("Couldn't open it: ${error.description}")
            }
        }
        web.webChromeClient = object : WebChromeClient() {
            override fun onPermissionRequest(request: PermissionRequest) {
                runOnUiThread {
                    if (hasMic()) grant(request)
                    else {
                        pendingPermission = request
                        requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO), REQUEST_MIC)
                    }
                }
            }

            override fun onShowFileChooser(view: WebView, callback: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
                fileCallback?.onReceiveValue(null)
                fileCallback = callback
                return runCatching { startActivityForResult(params.createIntent(), REQUEST_FILE) }
                    .onFailure { fileCallback = null }.isSuccess
            }
        }

        val wanted = mutableListOf<String>()
        if (!hasMic()) wanted += Manifest.permission.RECORD_AUDIO
        if (checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            wanted += Manifest.permission.POST_NOTIFICATIONS
        }
        if (wanted.isNotEmpty()) requestPermissions(wanted.toTypedArray(), REQUEST_START)
        web.addJavascriptInterface(object {
            @JavascriptInterface
            fun mic(on: Boolean) = runOnUiThread { micOn = on; if (on) startVoice() else stopVoice() }
        }, "PiRoamApp")

        if (savedInstanceState != null) web.restoreState(savedInstanceState)
        else if (address == null) askAddress(null) else web.loadUrl(address!!)
        handle(intent)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handle(intent)
    }

    private fun handle(intent: Intent?) {
        when (intent?.action) {
            ACTION_ADDRESS -> askAddress(null)
            // A link shared to the app, such as a sign-in link, opens in it, so its cookie lands here.
            Intent.ACTION_SEND -> intent.getStringExtra(Intent.EXTRA_TEXT)?.let { open(it) }
            Intent.ACTION_VIEW -> intent.dataString?.let { open(it) }
        }
    }

    private fun hasMic() = checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED

    private fun grant(request: PermissionRequest) {
        val audio = request.resources.filter { it == PermissionRequest.RESOURCE_AUDIO_CAPTURE }
        if (audio.isEmpty()) request.deny() else request.grant(audio.toTypedArray())
    }

    private var micOn = false

    // Only while the page has the microphone. A foreground service of type microphone may only start while the app is
    // in front and may use the microphone, which it is when someone turns voice mode on.
    private fun startVoice() {
        if (micOn && hasMic()) startForegroundService(Intent(this, VoiceService::class.java))
    }

    private fun stopVoice() {
        stopService(Intent(this, VoiceService::class.java))
    }

    private fun askAddress(problem: String?) {
        val field = EditText(this).apply {
            setText(address ?: DEFAULT_ADDRESS)
            setSingleLine()
        }
        AlertDialog.Builder(this)
            .setTitle("Pi's address or a sign-in link")
            .apply { if (problem != null) setMessage(problem) }
            .setView(field)
            .setPositiveButton("Open") { _, _ -> open(field.text.toString()) }
            .setNegativeButton("Cancel", null)
            .show()
    }

    /** Opens any link of a Pi, a sign-in link too, and keeps only its origin as the address. */
    private fun open(text: String) {
        var url = Regex("https?://\\S+").find(text)?.value ?: text.trim()
        if (url.isEmpty()) return
        if (!url.contains("://")) url = "https://$url"
        val uri = Uri.parse(url)
        prefs.edit().putString("address", "${uri.scheme}://${uri.authority}").apply()
        web.loadUrl(url)
    }

    override fun onRequestPermissionsResult(code: Int, permissions: Array<out String>, results: IntArray) {
        if (code == REQUEST_START) startVoice()
        if (code == REQUEST_MIC) {
            pendingPermission?.let { if (hasMic()) grant(it) else it.deny() }
            pendingPermission = null
            startVoice()
        }
    }

    @Deprecated("Activity's own")
    override fun onActivityResult(code: Int, result: Int, data: Intent?) {
        if (code == REQUEST_FILE) {
            fileCallback?.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data))
            fileCallback = null
        } else super.onActivityResult(code, result, data)
    }

    @Deprecated("Activity's own")
    override fun onBackPressed() {
        if (web.canGoBack()) web.goBack() else moveTaskToBack(true)
    }

    override fun onSaveInstanceState(state: Bundle) {
        super.onSaveInstanceState(state)
        web.saveState(state)
    }

    // No web.onPause() or pauseTimers() on stop: the page keeps running while locked or in the background.

    override fun onDestroy() {
        stopService(Intent(this, VoiceService::class.java))
        web.destroy()
        super.onDestroy()
    }

    companion object {
        const val DEFAULT_ADDRESS = "https://kitchen.tungdu.com"
        const val ACTION_ADDRESS = "com.tungdu.pi.ADDRESS"

        // Tells the app whether the page holds a live microphone track.
        private const val WATCH_MIC = """(() => {
  const md = navigator.mediaDevices
  if (!md || md.__piRoam || !window.PiRoamApp) return
  md.__piRoam = true
  const live = new Set()
  const report = () => PiRoamApp.mic(live.size > 0)
  const get = md.getUserMedia.bind(md)
  md.getUserMedia = async (constraints) => {
    const stream = await get(constraints)
    for (const track of stream.getAudioTracks()) {
      live.add(track)
      const end = () => { if (live.delete(track)) report() }
      track.addEventListener('ended', end)
      const stop = track.stop.bind(track)
      track.stop = () => { stop(); end() }
    }
    report()
    return stream
  }
})()"""
        private const val REQUEST_START = 1
        private const val REQUEST_MIC = 2
        private const val REQUEST_FILE = 3
    }
}
