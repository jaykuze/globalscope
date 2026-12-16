package com.globalscope.app

import android.content.Context
import com.android.billingclient.api.AcknowledgePurchaseParams
import com.android.billingclient.api.BillingClient
import com.android.billingclient.api.BillingClientStateListener
import com.android.billingclient.api.BillingResult
import com.android.billingclient.api.PendingPurchasesParams
import com.android.billingclient.api.Purchase
import com.android.billingclient.api.PurchasesUpdatedListener
import com.android.billingclient.api.QueryPurchasesParams
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/**
 * Google Play products (create these with the same IDs in Play Console):
 *  - Subscription "widget_pro" with base plans "monthly" ($5) and "yearly" ($50)
 *  - One-time product "widget_lifetime" ($75)
 */
object Store {
    const val SUB_ID = "widget_pro"
    const val PLAN_MONTHLY = "monthly"
    const val PLAN_YEARLY = "yearly"
    const val LIFETIME_ID = "widget_lifetime"

    fun newClient(ctx: Context, listener: PurchasesUpdatedListener): BillingClient =
        BillingClient.newBuilder(ctx.applicationContext)
            .setListener(listener)
            .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
            .build()

    fun owns(p: Purchase): Boolean =
        p.purchaseState == Purchase.PurchaseState.PURCHASED &&
            (p.products.contains(SUB_ID) || p.products.contains(LIFETIME_ID))

    /** Confirms a purchase with Google; unconfirmed purchases are refunded after 3 days. */
    fun acknowledge(client: BillingClient, p: Purchase) {
        if (p.purchaseState == Purchase.PurchaseState.PURCHASED && !p.isAcknowledged) {
            client.acknowledgePurchase(
                AcknowledgePurchaseParams.newBuilder().setPurchaseToken(p.purchaseToken).build()
            ) { }
        }
    }

    /** Asks Google Play what this person owns and saves the answer. */
    fun checkOwned(client: BillingClient, ctx: Context, done: (Boolean) -> Unit) {
        var owned = false
        var pending = 2
        val finish = {
            pending--
            if (pending == 0) {
                Prefs.setPro(ctx, owned)
                done(owned)
            }
        }
        for (type in listOf(BillingClient.ProductType.SUBS, BillingClient.ProductType.INAPP)) {
            client.queryPurchasesAsync(QueryPurchasesParams.newBuilder().setProductType(type).build()) { r, list ->
                if (r.responseCode == BillingClient.BillingResponseCode.OK) {
                    for (p in list) {
                        if (owns(p)) { owned = true; acknowledge(client, p) }
                    }
                } else if (Prefs.isPro(ctx)) {
                    owned = true // couldn't reach Google Play: keep what we knew
                }
                finish()
            }
        }
    }

    /** Background check used by the widget updater. Waits up to 20 seconds. */
    fun refreshBlocking(ctx: Context) {
        val latch = CountDownLatch(1)
        val client = newClient(ctx) { _, _ -> }
        client.startConnection(object : BillingClientStateListener {
            override fun onBillingSetupFinished(result: BillingResult) {
                if (result.responseCode == BillingClient.BillingResponseCode.OK) {
                    checkOwned(client, ctx) { latch.countDown() }
                } else latch.countDown()
            }
            override fun onBillingServiceDisconnected() { latch.countDown() }
        })
        latch.await(20, TimeUnit.SECONDS)
        try { client.endConnection() } catch (e: Exception) { }
    }
}
