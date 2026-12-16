package com.globalscope.app

import android.content.Context
import androidx.work.Worker
import androidx.work.WorkerParameters

/** Runs every 15 minutes: checks the subscription, fetches new stories, redraws the widget. */
class WidgetUpdateWorker(ctx: Context, params: WorkerParameters) : Worker(ctx, params) {
    override fun doWork(): Result {
        val ctx = applicationContext
        if (StoriesWidget.allIds(ctx).isEmpty()) return Result.success()
        if (Prefs.trialDaysLeft(ctx) == 0) Store.refreshBlocking(ctx)
        if (Prefs.widgetUnlocked(ctx)) NewsRepo.refresh(ctx)
        StoriesWidget.redrawAll(ctx)
        return Result.success()
    }
}
