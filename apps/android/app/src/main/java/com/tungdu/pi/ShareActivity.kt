package com.tungdu.pi

import android.app.Activity
import android.content.Intent
import android.content.res.Configuration
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Bundle
import android.text.TextUtils
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.view.WindowInsets
import android.view.inputmethod.EditorInfo
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.ImageButton
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import java.net.HttpURLConnection
import java.net.URL
import org.json.JSONObject

/**
 * What is shared from another app, as a sheet over it: a line to add, and Send sends it to Alfred (Assistants' share route)
 * while the person stays where they were. Pictures and files, and a link to Pi itself, go on to the app.
 *
 * The sheet is as tall as what was shared: a link is a row over the message box, long words grow it up to the status bar,
 * then scroll. In Studio's look (`packages/studio/tokens.module.css`), as the iPhone's share sheet is.
 */
class ShareActivity : Activity() {
    private val address get() = getSharedPreferences("pi", MODE_PRIVATE).getString("address", null)
        ?.let { Uri.parse(it) }?.let { "${it.scheme}://${it.authority}" }

    private val dark get() = resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK == Configuration.UI_MODE_NIGHT_YES
    // Studio's colours: the ground, the panes on it, ink, second ink and one hairline.
    private fun pick(light: String, dark: String) = Color.parseColor(if (this.dark) dark else light)
    private val ink get() = pick("#161615", "#F3F3F1")
    private val faint get() = pick("#595955", "#A1A19D")
    private val sheetColor get() = pick("#F1F1EF", "#0B0B0C")
    private val cardColor get() = pick("#FFFFFF", "#151517")
    private val hair get() = pick("#12161614", "#13FFFFFF")

    private lateinit var shared: String
    private lateinit var field: EditText
    private lateinit var send: ImageButton
    private var sending = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val text = intent.getStringExtra(Intent.EXTRA_TEXT)?.trim() ?: ""
        val subject = intent.getStringExtra(Intent.EXTRA_SUBJECT)?.trim()?.takeIf { it.isNotEmpty() && !text.contains(it) }
        val link = Regex("https?://\\S+").find(text)?.value
        val home = address?.let { Uri.parse(it).host }
        val files = intent.hasExtra(Intent.EXTRA_STREAM)
        if (address == null || files || (link != null && text == link && Uri.parse(link).host == home)) return toApp()
        shared = listOfNotNull(subject, text.takeIf { it.isNotEmpty() }).joinToString("\n")
        Shortcuts.offerAlfred(this)
        setContentView(sheet(subject ?: link?.let { Uri.parse(it).host?.removePrefix("www.") }, text, link))
        field.requestFocus()
    }

    private fun dp(value: Int) = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, value.toFloat(), resources.displayMetrics).toInt()

    private fun round(color: Int, radius: Int, top: Boolean = false, edge: Boolean = false) = GradientDrawable().apply {
        setColor(color)
        val r = dp(radius).toFloat()
        cornerRadii = if (top) floatArrayOf(r, r, r, r, 0f, 0f, 0f, 0f) else FloatArray(8) { r }
        if (edge) setStroke(1, hair)
    }

    private fun icon(res: Int, tint: Int, size: Int, onClick: () -> Unit) = ImageButton(this).apply {
        setImageResource(res)
        setColorFilter(tint)
        background = null
        layoutParams = LinearLayout.LayoutParams(dp(size), dp(size))
        setOnClickListener { onClick() }
    }

    private fun sheet(title: String?, text: String, link: String?): View {
        val root = FrameLayout(this)
        // A press above the sheet puts it away, as the share sheet's own do.
        root.setOnClickListener { finish() }
        val sheet = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = round(sheetColor, 24, top = true)
            setPadding(dp(12), dp(4), dp(12), dp(8))
            isClickable = true
        }
        root.addView(sheet, FrameLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT, Gravity.BOTTOM))
        root.setOnApplyWindowInsetsListener { _, insets ->
            val bottom = insets.getInsets(WindowInsets.Type.ime() or WindowInsets.Type.navigationBars()).bottom
            sheet.setPadding(dp(12), dp(4), dp(12), dp(8) + bottom)
            // Long words grow the sheet up to the status bar, and no further.
            root.setPadding(0, insets.getInsets(WindowInsets.Type.statusBars()).top + dp(8), 0, 0)
            insets
        }

        val head = LinearLayout(this).apply { gravity = Gravity.CENTER_VERTICAL }
        head.addView(icon(R.drawable.ic_close, faint, 44) { finish() })
        head.addView(TextView(this).apply {
            this.text = "Alfred"
            setTextColor(ink)
            textSize = 16f
            typeface = Typeface.create(Typeface.DEFAULT, 600, false)
            gravity = Gravity.CENTER
        }, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
        head.addView(icon(R.drawable.ic_open, faint, 44) { toApp() })
        sheet.addView(head)

        if (text.isNotEmpty()) {
            val card = LinearLayout(this).apply { setPadding(dp(12), dp(12), dp(12), dp(12)) }
            if (link != null) card.addView(ImageView(this).apply {
                setImageResource(R.drawable.ic_link)
                setColorFilter(faint)
            }, LinearLayout.LayoutParams(dp(20), dp(20)).apply { marginEnd = dp(12) })
            val words = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
            if (title != null) words.addView(TextView(this).apply {
                this.text = title
                setTextColor(ink)
                textSize = 14f
                typeface = Typeface.create(Typeface.DEFAULT, 500, false)
                maxLines = 1
                ellipsize = TextUtils.TruncateAt.END
            })
            words.addView(TextView(this).apply {
                this.text = text
                setTextColor(faint)
                textSize = 14f
            })
            card.addView(words, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
            // All of what was shared; with a weight, the card gives way when the sheet reaches the top, and scrolls.
            val scroll = ScrollView(this).apply {
                background = round(cardColor, 14, edge = true)
                clipToOutline = true
            }
            scroll.addView(card)
            sheet.addView(scroll, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT, 1f).apply { topMargin = dp(4) })
        }

        val box = LinearLayout(this).apply {
            gravity = Gravity.CENTER_VERTICAL
            background = round(cardColor, 20, edge = true)
            setPadding(dp(12), dp(6), dp(6), dp(6))
        }
        field = EditText(this).apply {
            hint = "Message"
            setHintTextColor(faint)
            setTextColor(ink)
            textSize = 16f
            background = null
            maxLines = 5
            imeOptions = EditorInfo.IME_FLAG_NO_ENTER_ACTION
        }
        box.addView(field, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
        send = ImageButton(this).apply {
            setImageResource(R.drawable.ic_send)
            setColorFilter(pick("#FFFFFF", "#161615"))
            background = round(ink, 18)
            setOnClickListener { send() }
        }
        box.addView(send, LinearLayout.LayoutParams(dp(36), dp(36)))
        sheet.addView(box, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply { topMargin = dp(8) })
        return root
    }

    private fun send() {
        if (sending) return
        val line = field.text.toString().trim()
        val message = listOf(line, shared).filter { it.isNotEmpty() }.joinToString("\n\n")
        if (message.isEmpty()) return
        val origin = address ?: return toApp()
        sending = true
        send.alpha = 0.4f
        Thread {
            val status = runCatching {
                val connection = URL("$origin/x/tung.assistants/share").openConnection() as HttpURLConnection
                connection.requestMethod = "POST"
                connection.doOutput = true
                connection.connectTimeout = 15_000
                connection.readTimeout = 30_000
                connection.setRequestProperty("Content-Type", "application/json")
                connection.setRequestProperty("Origin", origin)
                getSharedPreferences("pi", MODE_PRIVATE).getString("token", null)?.takeIf { it.isNotEmpty() }
                    ?.let { connection.setRequestProperty("Authorization", "Bearer $it") }
                connection.outputStream.use { it.write(JSONObject().put("text", message).toString().toByteArray()) }
                connection.responseCode.also { connection.disconnect() }
            }.getOrDefault(0)
            runOnUiThread {
                sending = false
                send.alpha = 1f
                when (status) {
                    200 -> {
                        Toast.makeText(this, "Sent to Alfred", Toast.LENGTH_SHORT).show()
                        finish()
                    }
                    401, 403 -> {
                        Toast.makeText(this, "Opening Pi once: the next share sends by itself", Toast.LENGTH_LONG).show()
                        toApp()
                    }
                    else -> Toast.makeText(this, "Couldn't send it. Try again.", Toast.LENGTH_LONG).show()
                }
            }
        }.start()
    }

    /** Opens the app with what was shared, where Alfred's popup takes it (or a link to Pi opens). */
    private fun toApp() {
        val line = if (::field.isInitialized) field.text.toString().trim() else ""
        val forward = Intent(intent)
        if (line.isNotEmpty()) forward.putExtra(Intent.EXTRA_TEXT, listOf(line, shared).filter { it.isNotEmpty() }.joinToString("\n\n"))
        startActivity(forward.setClass(this, MainActivity::class.java)
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK))
        finish()
    }
}
