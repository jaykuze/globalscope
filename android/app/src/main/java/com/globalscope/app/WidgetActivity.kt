package com.globalscope.app

import android.app.Activity
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.widget.AdapterView
import android.widget.ArrayAdapter
import android.widget.Button
import android.widget.LinearLayout
import android.widget.RadioButton
import android.widget.RadioGroup
import android.widget.ScrollView
import android.widget.Spinner
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import com.android.billingclient.api.BillingClient
import com.android.billingclient.api.BillingClientStateListener
import com.android.billingclient.api.BillingFlowParams
import com.android.billingclient.api.BillingResult
import com.android.billingclient.api.ProductDetails
import com.android.billingclient.api.Purchase
import com.android.billingclient.api.QueryProductDetailsParams
import org.json.JSONObject
import kotlin.concurrent.thread

/** Widget settings (which news to show) and the widget unlock: monthly, yearly or lifetime. */
class WidgetActivity : AppCompatActivity() {
    private lateinit var billing: BillingClient
    private lateinit var status: TextView
    private lateinit var monthlyBtn: Button
    private lateinit var yearlyBtn: Button
    private lateinit var lifetimeBtn: Button
    private var subDetails: ProductDetails? = null
    private var lifetimeDetails: ProductDetails? = null

    private val dp get() = resources.displayMetrics.density
    private fun px(v: Int) = (v * dp).toInt()

    // Countries and local areas, loaded from the website's outlets.json
    private val countries = ArrayList<Pair<String, String>>()   // code to name
    private val markets = ArrayList<Pair<String, String>>()     // id to "City, ST"

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        // When opened while placing a widget, keep the widget even if the person backs out
        val widgetId = intent?.extras?.getInt(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID)
            ?: AppWidgetManager.INVALID_APPWIDGET_ID
        if (widgetId != AppWidgetManager.INVALID_APPWIDGET_ID) {
            setResult(Activity.RESULT_OK, Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId))
        }

        val col = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(px(20), px(28), px(20), px(32))
        }
        val scroll = ScrollView(this).apply { setBackgroundColor(Color.rgb(7, 10, 20)); fitsSystemWindows = true; addView(col) }
        setContentView(scroll)

        fun heading(t: String, size: Float = 26f) = TextView(this).apply {
            text = t; textSize = size; setTextColor(Color.WHITE); typeface = Typeface.DEFAULT_BOLD
            setPadding(0, px(18), 0, px(6))
        }
        fun body(t: String) = TextView(this).apply {
            text = t; textSize = 15f; setTextColor(Color.rgb(179, 188, 205)); setPadding(0, 0, 0, px(8))
        }
        fun bigButton(t: String, red: Boolean) = Button(this).apply {
            text = t; isAllCaps = false; textSize = 16f; setTextColor(Color.WHITE)
            setBackgroundResource(if (red) R.drawable.pill_red else R.drawable.pill_outline)
            layoutParams = LinearLayout.LayoutParams(MATCH_PARENT, px(52)).apply { topMargin = px(10) }
        }

        col.addView(heading(getString(R.string.widget_name), 30f))
        status = body("")
        status.setTextColor(Color.WHITE)
        status.textSize = 17f
        col.addView(status)

        // ---- What the widget shows ----
        col.addView(heading("What should the widget show?", 20f))
        val group = RadioGroup(this)
        val rGlobal = RadioButton(this).apply { text = "Global"; id = View.generateViewId(); setTextColor(Color.WHITE) }
        val rNational = RadioButton(this).apply { text = "National"; id = View.generateViewId(); setTextColor(Color.WHITE) }
        val rLocal = RadioButton(this).apply { text = "Local"; id = View.generateViewId(); setTextColor(Color.WHITE) }
        group.addView(rGlobal); group.addView(rNational); group.addView(rLocal)
        col.addView(group)
        val countrySpin = Spinner(this)
        val marketSpin = Spinner(this)
        col.addView(countrySpin, LinearLayout.LayoutParams(MATCH_PARENT, px(52)))
        col.addView(marketSpin, LinearLayout.LayoutParams(MATCH_PARENT, px(52)))
        val save = bigButton("Save widget settings", false)
        col.addView(save)

        when (Prefs.section(this)) {
            "national" -> rNational.isChecked = true
            "local" -> rLocal.isChecked = true
            else -> rGlobal.isChecked = true
        }
        fun syncSpinners() {
            countrySpin.visibility = if (rNational.isChecked) View.VISIBLE else View.GONE
            marketSpin.visibility = if (rLocal.isChecked) View.VISIBLE else View.GONE
        }
        group.setOnCheckedChangeListener { _, _ -> syncSpinners() }
        syncSpinners()

        thread {
            try {
                val cfg = JSONObject(NewsRepo.get("${NewsRepo.site()}outlets.json"))
                val c = cfg.getJSONObject("countries")
                c.keys().forEach { code -> countries.add(code to c.getJSONObject(code).getString("name")) }
                val loc = cfg.getJSONArray("local")
                for (i in 0 until loc.length()) {
                    val m = loc.getJSONObject(i)
                    val label = "${m.getString("city")}, ${m.getString("state")}"
                    markets.add(slug(label) to label)
                }
                markets.sortBy { it.second }
            } catch (e: Exception) { }
            runOnUiThread {
                countrySpin.adapter = adapter(countries.map { it.second })
                marketSpin.adapter = adapter(markets.map { it.second })
                val key = Prefs.key(this)
                countries.indexOfFirst { it.first == key }.takeIf { it >= 0 }?.let { countrySpin.setSelection(it) }
                markets.indexOfFirst { it.first == key }.takeIf { it >= 0 }?.let { marketSpin.setSelection(it) }
                if (countries.isEmpty()) Toast.makeText(this, "Couldn't load countries. Check your connection.", Toast.LENGTH_LONG).show()
            }
        }

        save.setOnClickListener {
            when {
                rNational.isChecked && countrySpin.selectedItemPosition != AdapterView.INVALID_POSITION && countries.isNotEmpty() -> {
                    val (code, name) = countries[countrySpin.selectedItemPosition]
                    Prefs.setChoice(this, "national", code, name)
                }
                rLocal.isChecked && marketSpin.selectedItemPosition != AdapterView.INVALID_POSITION && markets.isNotEmpty() -> {
                    val (id, label) = markets[marketSpin.selectedItemPosition]
                    Prefs.setChoice(this, "local", id, label)
                }
                else -> Prefs.setChoice(this, "global", "", "Global")
            }
            StoriesWidget.redrawAll(this)
            StoriesWidget.refreshNow(this)
            Toast.makeText(this, "Saved. Your widget will update in a moment.", Toast.LENGTH_SHORT).show()
            if (widgetId != AppWidgetManager.INVALID_APPWIDGET_ID) finish()
        }

        // ---- Unlock ----
        col.addView(heading("Unlock the widget", 20f))
        col.addView(body("The app and website are free. The home-screen widget is free for your first ${Prefs.TRIAL_DAYS} days, then choose a plan to keep it. It refreshes with the newest stories every 30 minutes."))
        monthlyBtn = bigButton("Monthly", true).also { col.addView(it) }
        yearlyBtn = bigButton("Yearly", true).also { col.addView(it) }
        lifetimeBtn = bigButton("Lifetime", true).also { col.addView(it) }
        listOf(monthlyBtn, yearlyBtn, lifetimeBtn).forEach { it.isEnabled = false }
        val restore = bigButton("Restore purchases", false).also { col.addView(it) }
        col.addView(body("Subscriptions renew automatically until cancelled. Cancel anytime in Google Play → Payments & subscriptions.").apply { textSize = 13f; setPadding(0, px(12), 0, 0) })
        val manage = bigButton("Manage subscription", false).also { col.addView(it) }

        // ---- Add to home screen ----
        val mgr = getSystemService(AppWidgetManager::class.java)
        if (mgr != null && mgr.isRequestPinAppWidgetSupported) {
            val pin = bigButton("Add the widget to my home screen", false)
            col.addView(pin)
            pin.setOnClickListener { mgr.requestPinAppWidget(ComponentName(this, StoriesWidget::class.java), null, null) }
        } else {
            col.addView(body("To add the widget: touch and hold an empty spot on your home screen, tap Widgets, then find Global Scope."))
        }

        monthlyBtn.setOnClickListener { buySub(Store.PLAN_MONTHLY) }
        yearlyBtn.setOnClickListener { buySub(Store.PLAN_YEARLY) }
        lifetimeBtn.setOnClickListener { buyLifetime() }
        restore.setOnClickListener { checkOwned(showToast = true) }
        manage.setOnClickListener {
            val url = "https://play.google.com/store/account/subscriptions?sku=${Store.SUB_ID}&package=$packageName"
            try { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))) } catch (e: Exception) { }
        }

        billing = Store.newClient(this) { result, purchases -> onPurchases(result, purchases) }
        billing.startConnection(object : BillingClientStateListener {
            override fun onBillingSetupFinished(r: BillingResult) {
                if (r.responseCode == BillingClient.BillingResponseCode.OK) {
                    loadProducts()
                    checkOwned(showToast = false)
                } else runOnUiThread { status.text = statusText() + "\n(Google Play isn't available right now.)" }
            }
            override fun onBillingServiceDisconnected() {}
        })
        status.text = statusText()
    }

    override fun onDestroy() {
        super.onDestroy()
        try { billing.endConnection() } catch (e: Exception) { }
    }

    private fun adapter(items: List<String>) =
        ArrayAdapter(this, android.R.layout.simple_spinner_dropdown_item, items)

    private fun slug(s: String) = java.text.Normalizer.normalize(s.lowercase(), java.text.Normalizer.Form.NFKD)
        .replace(Regex("[^\\w]+"), "-").trim('-')

    private fun statusText(): String {
        val left = Prefs.trialDaysLeft(this)
        return when {
            Prefs.isPro(this) -> "✓ Widget unlocked. Thank you!"
            left > 0 -> "Free trial: $left day${if (left == 1) "" else "s"} left."
            else -> "Your free ${Prefs.TRIAL_DAYS} days are over. Pick a plan below to keep the widget."
        }
    }

    private fun loadProducts() {
        val products = listOf(
            QueryProductDetailsParams.Product.newBuilder().setProductId(Store.SUB_ID).setProductType(BillingClient.ProductType.SUBS).build()
        )
        billing.queryProductDetailsAsync(QueryProductDetailsParams.newBuilder().setProductList(products).build()) { r, res ->
            if (r.responseCode == BillingClient.BillingResponseCode.OK) subDetails = res.productDetailsList.firstOrNull()
            runOnUiThread { showPrices() }
        }
        val one = listOf(
            QueryProductDetailsParams.Product.newBuilder().setProductId(Store.LIFETIME_ID).setProductType(BillingClient.ProductType.INAPP).build()
        )
        billing.queryProductDetailsAsync(QueryProductDetailsParams.newBuilder().setProductList(one).build()) { r, res ->
            if (r.responseCode == BillingClient.BillingResponseCode.OK) lifetimeDetails = res.productDetailsList.firstOrNull()
            runOnUiThread { showPrices() }
        }
    }

    private fun planOffer(plan: String): ProductDetails.SubscriptionOfferDetails? =
        subDetails?.subscriptionOfferDetails?.filter { it.basePlanId == plan }
            ?.minByOrNull { it.offerId?.length ?: 0 }

    private fun showPrices() {
        fun subPrice(plan: String) = planOffer(plan)?.pricingPhases?.pricingPhaseList?.lastOrNull()?.formattedPrice
        subPrice(Store.PLAN_MONTHLY)?.let { monthlyBtn.text = "$it / month"; monthlyBtn.isEnabled = true }
        subPrice(Store.PLAN_YEARLY)?.let { yearlyBtn.text = "$it / year"; yearlyBtn.isEnabled = true }
        @Suppress("DEPRECATION")
        lifetimeDetails?.oneTimePurchaseOfferDetails?.formattedPrice?.let { lifetimeBtn.text = "$it once — lifetime"; lifetimeBtn.isEnabled = true }
    }

    private fun buySub(plan: String) {
        val pd = subDetails ?: return
        val offer = planOffer(plan) ?: return
        val params = BillingFlowParams.ProductDetailsParams.newBuilder()
            .setProductDetails(pd).setOfferToken(offer.offerToken).build()
        billing.launchBillingFlow(this, BillingFlowParams.newBuilder().setProductDetailsParamsList(listOf(params)).build())
    }

    private fun buyLifetime() {
        val pd = lifetimeDetails ?: return
        val params = BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(pd).build()
        billing.launchBillingFlow(this, BillingFlowParams.newBuilder().setProductDetailsParamsList(listOf(params)).build())
    }

    private fun onPurchases(r: BillingResult, purchases: List<Purchase>?) {
        if (r.responseCode == BillingClient.BillingResponseCode.OK && purchases != null) {
            var got = false
            for (p in purchases) {
                if (Store.owns(p)) { got = true; Store.acknowledge(billing, p) }
                else if (p.purchaseState == Purchase.PurchaseState.PENDING) {
                    runOnUiThread { Toast.makeText(this, "Payment pending. The widget unlocks once it goes through.", Toast.LENGTH_LONG).show() }
                }
            }
            if (got) {
                Prefs.setPro(this, true)
                StoriesWidget.redrawAll(this)
                StoriesWidget.refreshNow(this)
                runOnUiThread { status.text = statusText() }
            }
        } else if (r.responseCode == BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED) {
            checkOwned(showToast = true)
        }
    }

    private fun checkOwned(showToast: Boolean) {
        Store.checkOwned(billing, this) { owned ->
            StoriesWidget.redrawAll(applicationContext)
            runOnUiThread {
                status.text = statusText()
                if (showToast) Toast.makeText(this, if (owned) "Purchase restored." else "No purchase found on this Google account.", Toast.LENGTH_SHORT).show()
            }
        }
    }
}
