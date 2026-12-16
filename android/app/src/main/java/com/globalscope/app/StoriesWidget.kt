package com.globalscope.app

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.view.View
import android.widget.RemoteViews
import androidx.work.Constraints
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import java.text.DateFormat
import java.util.Date
import java.util.concurrent.TimeUnit

/** The home-screen widget: a scrolling list of top headlines with thumbnails. */
class StoriesWidget : AppWidgetProvider() {

    override fun onUpdate(ctx: Context, mgr: AppWidgetManager, ids: IntArray) {
        draw(ctx, mgr, ids)
        schedule(ctx)
        refreshNow(ctx)
    }

    override fun onEnabled(ctx: Context) = schedule(ctx)

    override fun onDisabled(ctx: Context) {
        WorkManager.getInstance(ctx).cancelUniqueWork(PERIODIC)
    }

    companion object {
        private const val PERIODIC = "widget-refresh"
        private const val NOW = "widget-refresh-now"
        private val net = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()

        /** Keeps the widget updating every 15 minutes (the shortest Android allows), even when the app is closed. */
        fun schedule(ctx: Context) {
            val req = PeriodicWorkRequestBuilder<WidgetUpdateWorker>(15, TimeUnit.MINUTES).setConstraints(net).build()
            WorkManager.getInstance(ctx).enqueueUniquePeriodicWork(PERIODIC, ExistingPeriodicWorkPolicy.KEEP, req)
        }

        fun refreshNow(ctx: Context) {
            val req = OneTimeWorkRequestBuilder<WidgetUpdateWorker>().setConstraints(net).build()
            WorkManager.getInstance(ctx).enqueueUniqueWork(NOW, ExistingWorkPolicy.REPLACE, req)
        }

        fun allIds(ctx: Context): IntArray =
            AppWidgetManager.getInstance(ctx).getAppWidgetIds(ComponentName(ctx, StoriesWidget::class.java))

        /** Redraws every Global Scope widget on the home screen. */
        fun redrawAll(ctx: Context) {
            val mgr = AppWidgetManager.getInstance(ctx)
            val ids = allIds(ctx)
            if (ids.isEmpty()) return
            draw(ctx, mgr, ids)
            @Suppress("DEPRECATION")
            mgr.notifyAppWidgetViewDataChanged(ids, R.id.list)
        }

        private fun mutable(): Int =
            if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0

        fun draw(ctx: Context, mgr: AppWidgetManager, ids: IntArray) {
            val unlocked = Prefs.widgetUnlocked(ctx)
            for (id in ids) {
                val rv = RemoteViews(ctx.packageName, R.layout.widget_stories)
                rv.setTextViewText(R.id.section, Prefs.label(ctx))

                val openApp = PendingIntent.getActivity(
                    ctx, 1, Intent(ctx, MainActivity::class.java),
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )
                rv.setOnClickPendingIntent(R.id.header, openApp)

                if (unlocked) {
                    rv.setViewVisibility(R.id.locked, View.GONE)
                    rv.setViewVisibility(R.id.list, View.VISIBLE)
                    val svc = Intent(ctx, StoriesWidgetService::class.java).apply {
                        putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id)
                        data = Uri.parse(toUri(Intent.URI_INTENT_SCHEME))
                    }
                    @Suppress("DEPRECATION")
                    rv.setRemoteAdapter(R.id.list, svc)
                    rv.setEmptyView(R.id.list, R.id.empty)
                    // Tapping a story opens the full video (YouTube app or browser)
                    val template = PendingIntent.getActivity(
                        ctx, 2, Intent(Intent.ACTION_VIEW),
                        PendingIntent.FLAG_UPDATE_CURRENT or mutable()
                    )
                    rv.setPendingIntentTemplate(R.id.list, template)
                    val t = NewsRepo.updatedAt(ctx)
                    rv.setTextViewText(R.id.updated, if (t > 0) DateFormat.getTimeInstance(DateFormat.SHORT).format(Date(t)) else "")
                } else {
                    rv.setViewVisibility(R.id.list, View.GONE)
                    rv.setViewVisibility(R.id.empty, View.GONE)
                    rv.setViewVisibility(R.id.locked, View.VISIBLE)
                    rv.setTextViewText(R.id.updated, "")
                    val unlock = PendingIntent.getActivity(
                        ctx, 3, Intent(ctx, WidgetActivity::class.java),
                        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                    )
                    rv.setOnClickPendingIntent(R.id.locked, unlock)
                }
                mgr.updateAppWidget(id, rv)
            }
        }
    }
}
