package com.globalscope.app

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL

data class Story(val videoId: String, val title: String, val outlet: String, val published: String)

/** Reads the same data files the website uses. Call from a background thread. */
object NewsRepo {
    private const val MAX_STORIES = 25

    fun site(): String = BuildConfig.SITE_URL.let { if (it.endsWith("/")) it else "$it/" }

    fun get(url: String, timeoutMs: Int = 15000): String {
        val c = URL(url).openConnection() as HttpURLConnection
        c.connectTimeout = timeoutMs
        c.readTimeout = timeoutMs
        c.setRequestProperty("Cache-Control", "no-cache")
        try {
            if (c.responseCode != 200) throw IllegalStateException("HTTP ${c.responseCode}")
            return c.inputStream.bufferedReader().use { it.readText() }
        } finally { c.disconnect() }
    }

    private fun sectionUrl(ctx: Context): String {
        val key = Prefs.key(ctx)
        return when (Prefs.section(ctx)) {
            "national" -> "${site()}data/national/$key.json"
            "local" -> "${site()}data/local/$key.json"
            else -> "${site()}data/global.json"
        }
    }

    private fun cacheFile(ctx: Context) = File(ctx.cacheDir, "widget.json")

    /** Downloads the newest stories for the chosen section and saves them. */
    fun refresh(ctx: Context): Boolean = try {
        val json = get(sectionUrl(ctx))
        JSONObject(json) // make sure it's valid before saving
        cacheFile(ctx).writeText(json)
        true
    } catch (e: Exception) { false }

    /**
     * The top headlines: every outlet's newest story in rank order,
     * then every outlet's second story, and so on.
     */
    fun cached(ctx: Context): List<Story> {
        val f = cacheFile(ctx)
        if (!f.exists()) return emptyList()
        return try {
            val outlets = JSONObject(f.readText()).optJSONArray("outlets") ?: JSONArray()
            val out = ArrayList<Story>()
            var round = 0
            var added = true
            while (added && out.size < MAX_STORIES) {
                added = false
                for (i in 0 until outlets.length()) {
                    val o = outlets.getJSONObject(i)
                    val stories = o.optJSONArray("stories") ?: continue
                    if (round < stories.length()) {
                        val s = stories.getJSONObject(round)
                        out.add(Story(s.optString("id"), s.optString("title"), s.optString("outlet", o.optString("name")), s.optString("published")))
                        added = true
                        if (out.size >= MAX_STORIES) break
                    }
                }
                round++
            }
            out
        } catch (e: Exception) { emptyList() }
    }

    fun updatedAt(ctx: Context): Long = cacheFile(ctx).let { if (it.exists()) it.lastModified() else 0L }

    fun thumbnail(videoId: String): Bitmap? = try {
        val c = URL("https://i.ytimg.com/vi/$videoId/mqdefault.jpg").openConnection() as HttpURLConnection
        c.connectTimeout = 10000; c.readTimeout = 10000
        val bmp = c.inputStream.use { BitmapFactory.decodeStream(it) }
        c.disconnect()
        bmp?.let { Bitmap.createScaledBitmap(it, 240, 135, true) }
    } catch (e: Exception) { null }

    /** "12m", "3h", "2d" */
    fun ago(iso: String): String = try {
        val t = java.time.OffsetDateTime.parse(iso).toInstant().toEpochMilli()
        val m = ((System.currentTimeMillis() - t) / 60000).coerceAtLeast(1)
        when { m < 60 -> "${m}m"; m < 1440 -> "${m / 60}h"; else -> "${m / 1440}d" }
    } catch (e: Exception) { "" }
}
