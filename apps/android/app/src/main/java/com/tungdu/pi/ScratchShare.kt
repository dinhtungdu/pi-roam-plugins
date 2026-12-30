package com.tungdu.pi

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.provider.OpenableColumns
import android.widget.Toast
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import org.json.JSONObject

/**
 * **Scratch** in the share sheet: what is shared goes straight into Scratch's list on Pi (`packages/scratch`), text by its add
 * route, each file by its file route, signed in as the page is. Nothing is shown but a toast; the person stays where they were.
 */
class ScratchShare : Activity() {
    private val prefs get() = getSharedPreferences("pi", MODE_PRIVATE)
    private val address get() = prefs.getString("address", null)?.let { Uri.parse(it) }?.let { "${it.scheme}://${it.authority}" }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val origin = address ?: return toApp()
        val text = listOfNotNull(
            intent.getStringExtra(Intent.EXTRA_SUBJECT)?.trim()?.takeIf { it.isNotEmpty() },
            intent.getStringExtra(Intent.EXTRA_TEXT)?.trim()?.takeIf { it.isNotEmpty() },
        ).distinct().let { parts -> if (parts.size == 2 && parts[1].contains(parts[0])) listOf(parts[1]) else parts }.joinToString("\n")
        val files = if (intent.action == Intent.ACTION_SEND_MULTIPLE) intent.getParcelableArrayListExtra<Uri>(Intent.EXTRA_STREAM) ?: arrayListOf()
        else listOfNotNull(intent.getParcelableExtra<Uri>(Intent.EXTRA_STREAM))
        if (text.isEmpty() && files.isEmpty()) return finish()
        Thread {
            val statuses = files.map { send(origin, it) } + if (files.isEmpty()) listOf(sendText(origin, text)) else emptyList()
            runOnUiThread {
                when {
                    statuses.all { it == 200 } -> {
                        Toast.makeText(this, "Added to Scratch", Toast.LENGTH_SHORT).show()
                        finish()
                    }
                    statuses.any { it == 401 || it == 403 } -> {
                        Toast.makeText(this, "Opening Pi once: the next share adds by itself", Toast.LENGTH_LONG).show()
                        toApp()
                    }
                    else -> {
                        Toast.makeText(this, "Couldn't add it to Scratch. Try again.", Toast.LENGTH_LONG).show()
                        finish()
                    }
                }
            }
        }.start()
    }

    private fun connect(url: String, origin: String, type: String) = (URL(url).openConnection() as HttpURLConnection).apply {
        requestMethod = "POST"
        doOutput = true
        connectTimeout = 15_000
        readTimeout = 120_000
        setRequestProperty("Content-Type", type)
        setRequestProperty("Origin", origin)
        prefs.getString("token", null)?.takeIf { it.isNotEmpty() }?.let { setRequestProperty("Authorization", "Bearer $it") }
    }

    private fun sendText(origin: String, text: String): Int = runCatching {
        val connection = connect("$origin/x/tung.scratch/add", origin, "application/json")
        connection.outputStream.use { it.write(JSONObject().put("text", text).put("from", "Android").toString().toByteArray()) }
        connection.responseCode.also { connection.disconnect() }
    }.getOrDefault(0)

    private fun send(origin: String, uri: Uri): Int = runCatching {
        val name = contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use {
            if (it.moveToFirst()) it.getString(0) else null
        } ?: uri.lastPathSegment ?: "File"
        val type = contentResolver.getType(uri) ?: "application/octet-stream"
        val query = "name=${URLEncoder.encode(name, "UTF-8")}&from=Android"
        val connection = connect("$origin/x/tung.scratch/file?$query", origin, type)
        connection.setChunkedStreamingMode(64 * 1024)
        contentResolver.openInputStream(uri)?.use { input -> connection.outputStream.use { input.copyTo(it) } }
        connection.responseCode.also { connection.disconnect() }
    }.getOrDefault(0)

    /** Pi opens, so its page signs in and hands the app its token for the next share. */
    private fun toApp() {
        startActivity(Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        finish()
    }
}
