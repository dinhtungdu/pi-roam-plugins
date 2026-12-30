package com.tungdu.pi

import android.app.Activity
import android.content.Intent
import android.content.res.Configuration
import android.graphics.Color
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
import android.widget.TextView
import android.widget.Toast
import java.net.HttpURLConnection
import java.net.URL
import org.json.JSONObject

/**
 * What is shared from another app, as a sheet over it: a line to add, and Send sends it to Alfred (Assistants' share route)
 * while the person stays where they were. Pictures and files, and a link to Pi itself, go on to the app.
 */
class ShareActivity : Activity() {
    private val address get() = getSharedPreferences("pi", MODE_PRIVATE).getString("address", null)
        ?.let { Uri.parse(it) }?.let { "${it.scheme}://${it.authority}" }

    private val dark get() = resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK == Configuration.UI_MODE_NIGHT_YES
    private val ink get() = if (dark) Color.WHITE else Color.parseColor("#111111")
    private val faint get() = if (dark) Color.parseColor("#A0A0A0") else Color.parseColor("#6B6B6B")
    private val sheetColor get() = if (dark) Color.parseColor("#1C1C1E") else Color.WHITE
    private val cardColor get() = if (dark) Color.parseColor("#2C2C2E") else Color.parseColor("#F2F2F2")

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
        setContentView(sheet(subject ?: link?.let { Uri.parse(it).host?.removePrefix("www.") }, text))
        field.requestFocus()
    }

    private fun dp(value: Int) = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, value.toFloat(), resources.displayMetrics).toInt()

    private fun round(color: Int, radius: Int, top: Boolean = false) = GradientDrawable().apply {
        setColor(color)
        val r = dp(radius).toFloat()
        cornerRadii = if (top) floatArrayOf(r, r, r, r, 0f, 0f, 0f, 0f) else FloatArray(8) { r }
    }

    private fun icon(res: Int, tint: Int, size: Int, onClick: () -> Unit) = ImageButton(this).apply {
        setImageResource(res)
        setColorFilter(tint)
        background = null
        layoutParams = LinearLayout.LayoutParams(dp(size), dp(size))
        setOnClickListener { onClick() }
    }

    private fun sheet(title: String?, text: String): View {
        val root = FrameLayout(this)
        // A press above the sheet puts it away, as the share sheet's own do.
        root.setOnClickListener { finish() }
        val sheet = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = round(sheetColor, 24, top = true)
            setPadding(dp(16), dp(8), dp(16), dp(12))
            isClickable = true
        }
        root.addView(sheet, FrameLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT, Gravity.BOTTOM))
        root.setOnApplyWindowInsetsListener { _, insets ->
            val bottom = insets.getInsets(WindowInsets.Type.ime() or WindowInsets.Type.navigationBars()).bottom
            sheet.setPadding(dp(16), dp(8), dp(16), dp(12) + bottom)
            insets
        }

        val head = LinearLayout(this).apply { gravity = Gravity.CENTER_VERTICAL }
        head.addView(icon(R.drawable.ic_close, ink, 44) { finish() })
        head.addView(TextView(this).apply {
            this.text = "Alfred"
            setTextColor(ink)
            textSize = 18f
            gravity = Gravity.CENTER
        }, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
        head.addView(icon(R.drawable.ic_open, ink, 44) { toApp() })
        sheet.addView(head)

        if (text.isNotEmpty()) {
            val card = LinearLayout(this).apply {
                gravity = Gravity.CENTER_VERTICAL
                background = round(cardColor, 14)
                setPadding(dp(14), dp(12), dp(14), dp(12))
            }
            card.addView(ImageView(this).apply {
                setImageResource(R.drawable.ic_link)
                setColorFilter(faint)
            }, LinearLayout.LayoutParams(dp(22), dp(22)).apply { marginEnd = dp(12) })
            val words = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
            if (title != null) words.addView(TextView(this).apply {
                this.text = title
                setTextColor(ink)
                textSize = 15f
                maxLines = 1
                ellipsize = TextUtils.TruncateAt.END
            })
            words.addView(TextView(this).apply {
                this.text = text
                setTextColor(faint)
                textSize = 13f
                maxLines = 3
                ellipsize = TextUtils.TruncateAt.END
            })
            card.addView(words, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
            sheet.addView(card, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply { topMargin = dp(12) })
        }

        val box = LinearLayout(this).apply {
            gravity = Gravity.CENTER_VERTICAL
            background = GradientDrawable().apply {
                setColor(sheetColor)
                cornerRadius = dp(24).toFloat()
                setStroke(dp(1), if (dark) Color.parseColor("#3A3A3C") else Color.parseColor("#DDDDDD"))
            }
            setPadding(dp(16), dp(4), dp(6), dp(4))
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
            setColorFilter(if (dark) Color.BLACK else Color.WHITE)
            background = round(ink, 20)
            setOnClickListener { send() }
        }
        box.addView(send, LinearLayout.LayoutParams(dp(40), dp(40)))
        sheet.addView(box, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply { topMargin = dp(12) })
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
