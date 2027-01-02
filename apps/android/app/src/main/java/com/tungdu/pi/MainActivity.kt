package com.tungdu.pi

import android.Manifest
import android.app.PendingIntent
import android.app.NotificationManager
import android.app.NotificationChannel
import android.app.Notification
import android.widget.Toast
import android.webkit.MimeTypeMap
import android.webkit.URLUtil
import android.util.Base64
import android.provider.MediaStore
import android.os.Environment
import android.content.ContentValues
import android.app.DownloadManager
import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.content.res.Configuration
import android.view.View
import android.view.WindowInsetsController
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
import android.content.ClipboardManager
import android.provider.OpenableColumns
import org.json.JSONArray
import org.json.JSONObject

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
        Crashes.start(this)
        web = WebView(this)
        // Pi draws edge to edge, under the status and navigation bars, in its own colours: it keeps its header and tab bar
        // clear of them by --safe-area-inset-* and its header by --titlebar-area-y, which the app sets. Only the keyboard pads the frame (a WebView ignores
        // its own padding), and while it is open the bottom inset is the keyboard's.
        val frame = FrameLayout(this).apply { addView(web) }
        setContentView(frame)
        barsFollowTheme()
        frame.setOnApplyWindowInsetsListener { view, insets ->
            val ime = insets.getInsets(WindowInsets.Type.ime())
            val bars = insets.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout())
            view.setPadding(0, 0, 0, ime.bottom)
            val d = resources.displayMetrics.density
            safeArea = "top:${bars.top / d}px;right:${bars.right / d}px;bottom:${if (ime.bottom > 0) 0f else bars.bottom / d}px;left:${bars.left / d}px"
            web.evaluateJavascript(setSafeArea(), null)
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
                view.evaluateJavascript(CATCH_DOWNLOADS, null)
                view.evaluateJavascript(setSafeArea(), null)
            }

            override fun onPageFinished(view: WebView, url: String?) {
                view.evaluateJavascript(KEEP_SIGN_IN, null)
                view.evaluateJavascript(WATCH_MIC, null)
                view.evaluateJavascript(CATCH_DOWNLOADS, null)
                view.evaluateJavascript(setSafeArea(), null)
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

            @JavascriptInterface
            fun save(name: String, mime: String, base64: String) = saveDownload(name, mime, Base64.decode(base64, Base64.DEFAULT))

            /** What is copied, by its kind and when, without reading it: Android shows its "pasted" note only for a read. */
            @JavascriptInterface
            fun clip(): String {
                val about = clipboard.primaryClipDescription ?: return ""
                val kinds = (0 until about.mimeTypeCount).map { about.getMimeType(it) }
                return "${kinds.firstOrNull { !it.startsWith("text/") } ?: "text"}:${about.timestamp}"
            }

            /** What is copied: its text, and files (a copied picture) as base64. */
            @JavascriptInterface
            fun paste(): String = pasteClip().toString()

            /** What was shared to the app from another, once, as `paste` gives it: Assistants puts it in Alfred's message box. */
            /** The page's sign-in (Pi keeps it in `localStorage`, no cookie), for the share sheet to send with. */
            @JavascriptInterface
            fun signedIn(token: String) = prefs.edit().putString("token", token).apply()

            @JavascriptInterface
            fun shared(): String = (shared ?: "").also { shared = null }
        }, "PiRoamApp")
        // The page looks again when something is copied while the app is in front, or when it comes back to the front.
        clipboard.addPrimaryClipChangedListener { tellClip() }
        // A link the page doesn't catch, such as an address answered as an attachment: Android's downloader, signed in.
        web.setDownloadListener { url, userAgent, disposition, mime, _ ->
            if (!url.startsWith("http")) return@setDownloadListener
            val name = URLUtil.guessFileName(url, disposition, mime)
            val request = DownloadManager.Request(Uri.parse(url))
                .addRequestHeader("Cookie", CookieManager.getInstance().getCookie(url) ?: "")
                .addRequestHeader("User-Agent", userAgent)
                .setMimeType(mime)
                .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                .setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, name)
            getSystemService(DownloadManager::class.java).enqueue(request)
            Toast.makeText(this, "Downloading $name", Toast.LENGTH_SHORT).show()
        }

        Shortcuts.offerAlfred(this)
        if (savedInstanceState != null) web.restoreState(savedInstanceState)
        else if (address == null) askAddress(null) else web.loadUrl(address!!)
        handle(intent)
    }

    private val clipboard get() = getSystemService(ClipboardManager::class.java)

    private fun tellClip() = runOnUiThread { web.evaluateJavascript("dispatchEvent(new Event('piroamclipboard'))", null) }

    // Android lets an app read the clipboard only while its window has the focus.
    // The app is light or dark as the phone is (its theme, which the page follows too); the app stays open when that changes.
    override fun onConfigurationChanged(config: Configuration) {
        super.onConfigurationChanged(config)
        barsFollowTheme()
    }

    /** Dark icons in the status and navigation bars while the phone is light, light ones while it is dark. */
    private fun barsFollowTheme() {
        val light = resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK != Configuration.UI_MODE_NIGHT_YES
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            val both = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS or WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
            window.insetsController?.setSystemBarsAppearance(if (light) both else 0, both)
        } else {
            @Suppress("DEPRECATION")
            window.decorView.systemUiVisibility = if (light) View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR or View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR else 0
        }
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) tellClip() else web.evaluateJavascript(KEEP_SIGN_IN, null)
    }

    /** What the page is yet to take of what was shared. */
    private var shared: String? = null

    // A link to Pi itself, such as a sign-in link, opens in the app, so its cookie lands here; anything else goes to Alfred.
    private fun share(intent: Intent) {
        val text = intent.getStringExtra(Intent.EXTRA_TEXT) ?: ""
        val link = Regex("https?://\\S+").find(text)?.value
        val home = address?.let { Uri.parse(it).host }
        if (link != null && (home == null || Uri.parse(link).host == home) && text.trim() == link) return open(link)
        @Suppress("DEPRECATION")
        val uris = if (intent.action == Intent.ACTION_SEND_MULTIPLE) intent.getParcelableArrayListExtra<Uri>(Intent.EXTRA_STREAM) ?: arrayListOf()
        else listOfNotNull(intent.getParcelableExtra<Uri>(Intent.EXTRA_STREAM))
        val files = JSONArray()
        uris.forEach { uri -> fileOf(uri, contentResolver.getType(uri) ?: intent.type ?: "application/octet-stream")?.let { files.put(it) } }
        val subject = intent.getStringExtra(Intent.EXTRA_SUBJECT)?.takeIf { it.isNotBlank() && !text.contains(it) }
        val words = listOfNotNull(subject, text.takeIf { it.isNotBlank() }).joinToString("\n")
        if (words.isEmpty() && files.length() == 0) return
        shared = JSONObject().put("text", words).put("files", files).toString()
        web.evaluateJavascript("dispatchEvent(new Event('piroamshare'))", null)
    }

    private fun fileOf(uri: Uri, mime: String): JSONObject? {
        val bytes = runCatching { contentResolver.openInputStream(uri)?.use { it.readBytes() } }.getOrNull() ?: return null
        val name = runCatching {
            contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use {
                if (it.moveToFirst()) it.getString(0) else null
            }
        }.getOrNull() ?: "Shared.${MimeTypeMap.getSingleton().getExtensionFromMimeType(mime) ?: "bin"}"
        return JSONObject().put("name", name).put("mime", mime).put("data", Base64.encodeToString(bytes, Base64.NO_WRAP))
    }

    private fun pasteClip(): JSONObject {
        val clip = clipboard.primaryClip ?: return JSONObject()
        val text = StringBuilder()
        val files = JSONArray()
        for (i in 0 until clip.itemCount) {
            val item = clip.getItemAt(i)
            val uri = item.uri
            val mime = uri?.let { contentResolver.getType(it) }
            if (uri != null && mime != null && !mime.startsWith("text/")) fileOf(uri, mime)?.let { files.put(it) }
            else text.append(item.coerceToText(this))
        }
        return JSONObject().put("text", text.toString()).put("files", files)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handle(intent)
    }

    private fun handle(intent: Intent?) {
        when (intent?.action) {
            ACTION_ADDRESS -> askAddress(null)
            ACTION_SCRATCH -> address?.let { web.loadUrl("$it/?app=tung.scratch.app") }
            Intent.ACTION_SEND, Intent.ACTION_SEND_MULTIPLE -> share(intent)
            Intent.ACTION_VIEW -> intent.dataString?.let { open(it) }
        }
    }

    private fun hasMic() = checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED

    private fun grant(request: PermissionRequest) {
        val audio = request.resources.filter { it == PermissionRequest.RESOURCE_AUDIO_CAPTURE }
        if (audio.isEmpty()) request.deny() else request.grant(audio.toTypedArray())
    }

    private var micOn = false
    private var safeArea = ""

    private fun setSafeArea() = """(() => {
  const s = document.documentElement.style
  for (const side of "$safeArea".split(";").filter(Boolean)) {
    const [name, value] = side.split(":")
    s.setProperty("--safe-area-inset-" + name, value)
    // Pi's header moves down by the titlebar area's top, as in its other apps; its height and width keep Pi's own.
    if (name === "top") s.setProperty("--titlebar-area-y", value)
  }
})()"""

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

    /** Saves a file the page downloads into Downloads, where Files and other apps find it, and offers to open it. */
    private fun saveDownload(name: String, mime: String, bytes: ByteArray) {
        // The page's blob often has no type: then the name's extension says it, so Android keeps the extension last when
        // it numbers a second copy ("a (2).apk") and knows which app opens it.
        val byName = MimeTypeMap.getSingleton().getMimeTypeFromExtension(name.substringAfterLast('.', "").lowercase())
        val type = mime.takeUnless { it.isBlank() || it == "application/octet-stream" } ?: byName ?: "application/octet-stream"
        val saved = runCatching {
            val values = ContentValues().apply {
                put(MediaStore.Downloads.DISPLAY_NAME, name.ifBlank { "download" })
                put(MediaStore.Downloads.MIME_TYPE, type)
            }
            val uri = contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)!!
            contentResolver.openOutputStream(uri)!!.use { it.write(bytes) }
            uri
        }.getOrNull()
        if (saved == null) {
            runOnUiThread { Toast.makeText(this, "Couldn't save $name", Toast.LENGTH_SHORT).show() }
            return
        }
        // As Chrome does: a notification that the file is in Downloads, which opens it when pressed.
        val manager = getSystemService(NotificationManager::class.java)
        manager.createNotificationChannel(NotificationChannel("downloads", "Downloads", NotificationManager.IMPORTANCE_DEFAULT))
        val view = Intent(Intent.ACTION_VIEW).setDataAndType(saved, type).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        val id = (System.currentTimeMillis() % Int.MAX_VALUE).toInt()
        manager.notify(id, Notification.Builder(this, "downloads")
            .setSmallIcon(android.R.drawable.stat_sys_download_done)
            .setContentTitle(name)
            .setContentText("Downloaded")
            .setAutoCancel(true)
            .setContentIntent(PendingIntent.getActivity(this, id, view, PendingIntent.FLAG_IMMUTABLE))
            .addAction(Notification.Action.Builder(null, "Open", PendingIntent.getActivity(this, id, view, PendingIntent.FLAG_IMMUTABLE)).build())
            .addAction(Notification.Action.Builder(null, "Show in Files", PendingIntent.getActivity(
                this, id + 1,
                Intent(DownloadManager.ACTION_VIEW_DOWNLOADS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                PendingIntent.FLAG_IMMUTABLE,
            )).build())
            .build())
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
            // Several picked come in clipData, which parseResult ignores: it returns only the first.
            val clip = data?.clipData
            val picked = if (result == RESULT_OK && clip != null && clip.itemCount > 0) {
                Array(clip.itemCount) { clip.getItemAt(it).uri }
            } else WebChromeClient.FileChooserParams.parseResult(result, data)
            fileCallback?.onReceiveValue(picked)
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
        /** The app's icon held: Scratch (`packages/scratch`). */
        const val ACTION_SCRATCH = "com.tungdu.pi.SCRATCH"

        // A link with a download name, clicked by a person or by the page's code, is fetched in the page (signed in, and
        // blob: addresses only the page can read) and handed to the app to save: a WebView saves nothing by itself.
        private const val CATCH_DOWNLOADS = """(() => {
  if (window.__piRoamDownloads || !window.PiRoamApp) return
  window.__piRoamDownloads = true
  const save = async (link) => {
    const answer = await fetch(link.href, { credentials: "include" })
    const blob = await answer.blob()
    const name = link.download || decodeURIComponent(new URL(link.href, location.href).pathname.split("/").pop() || "download")
    const data = await new Promise((done) => {
      const reader = new FileReader()
      reader.onload = () => done(String(reader.result).split(",")[1] || "")
      reader.readAsDataURL(blob)
    })
    PiRoamApp.save(name, blob.type, data)
  }
  const catches = (link) => link instanceof HTMLAnchorElement && link.hasAttribute("download") && link.href
  const click = HTMLAnchorElement.prototype.click
  HTMLAnchorElement.prototype.click = function () {
    if (catches(this)) save(this).catch(() => click.call(this))
    else click.call(this)
  }
  document.addEventListener("click", (event) => {
    const link = event.target instanceof Element && event.target.closest("a")
    if (!catches(link)) return
    event.preventDefault()
    save(link).catch(() => {})
  }, true)
})()"""

        private const val KEEP_SIGN_IN = "window.PiRoamApp && PiRoamApp.signedIn(localStorage.getItem('pi.sign-in') || '')"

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
