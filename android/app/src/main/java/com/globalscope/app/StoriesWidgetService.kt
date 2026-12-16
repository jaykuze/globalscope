package com.globalscope.app

import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.net.Uri
import android.widget.RemoteViews
import android.widget.RemoteViewsService

/** Supplies the rows of the widget's story list. */
class StoriesWidgetService : RemoteViewsService() {
    override fun onGetViewFactory(intent: Intent): RemoteViewsFactory = Factory(applicationContext)

    private class Factory(private val ctx: Context) : RemoteViewsFactory {
        private var stories: List<Story> = emptyList()
        private val thumbs = HashMap<String, Bitmap?>()

        override fun onCreate() {}

        override fun onDataSetChanged() {
            if (!Prefs.widgetUnlocked(ctx)) { stories = emptyList(); return }
            var list = NewsRepo.cached(ctx)
            if (list.isEmpty() && NewsRepo.refresh(ctx)) list = NewsRepo.cached(ctx)
            stories = list
            val keep = list.map { it.videoId }.toSet()
            thumbs.keys.retainAll(keep)
            for (s in list) if (!thumbs.containsKey(s.videoId)) thumbs[s.videoId] = NewsRepo.thumbnail(s.videoId)
        }

        override fun onDestroy() { thumbs.clear() }
        override fun getCount(): Int = stories.size

        override fun getViewAt(position: Int): RemoteViews {
            val rv = RemoteViews(ctx.packageName, R.layout.widget_item)
            val s = stories.getOrNull(position) ?: return rv
            rv.setTextViewText(R.id.title, s.title)
            val ago = NewsRepo.ago(s.published)
            rv.setTextViewText(R.id.meta, if (ago.isEmpty()) s.outlet else "${s.outlet} · $ago")
            val bmp = thumbs[s.videoId]
            if (bmp != null) rv.setImageViewBitmap(R.id.thumb, bmp)
            else rv.setImageViewResource(R.id.thumb, R.drawable.thumb_placeholder)
            val fill = Intent().setData(Uri.parse("https://www.youtube.com/watch?v=${s.videoId}"))
            rv.setOnClickFillInIntent(R.id.row, fill)
            return rv
        }

        override fun getLoadingView(): RemoteViews? = null
        override fun getViewTypeCount(): Int = 1
        override fun getItemId(position: Int): Long = stories.getOrNull(position)?.videoId?.hashCode()?.toLong() ?: position.toLong()
        override fun hasStableIds(): Boolean = true
    }
}
