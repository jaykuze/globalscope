package com.globalscope.app

import android.content.Context
import android.content.SharedPreferences

/** Small saved settings: which news the widget shows, and whether it's paid for. */
object Prefs {
    const val TRIAL_DAYS = 30
    private const val DAY_MS = 24L * 60 * 60 * 1000

    fun of(ctx: Context): SharedPreferences =
        ctx.getSharedPreferences("globalscope", Context.MODE_PRIVATE)

    /** "global", "national" or "local" */
    fun section(ctx: Context): String = of(ctx).getString("section", "global") ?: "global"
    /** Country code (national) or market id (local) */
    fun key(ctx: Context): String = of(ctx).getString("key", "") ?: ""
    fun label(ctx: Context): String = of(ctx).getString("label", "Global") ?: "Global"

    fun setChoice(ctx: Context, section: String, key: String, label: String) {
        of(ctx).edit().putString("section", section).putString("key", key).putString("label", label).apply()
    }

    fun isPro(ctx: Context): Boolean = of(ctx).getBoolean("pro", false)
    fun setPro(ctx: Context, pro: Boolean) { of(ctx).edit().putBoolean("pro", pro).apply() }

    /** Days left in the free 30 days, counted from when the app was installed. */
    fun trialDaysLeft(ctx: Context): Int {
        val first = try {
            ctx.packageManager.getPackageInfo(ctx.packageName, 0).firstInstallTime
        } catch (e: Exception) { System.currentTimeMillis() }
        val used = ((System.currentTimeMillis() - first) / DAY_MS).toInt()
        return (TRIAL_DAYS - used).coerceAtLeast(0)
    }

    fun widgetUnlocked(ctx: Context): Boolean = isPro(ctx) || trialDaysLeft(ctx) > 0
}
