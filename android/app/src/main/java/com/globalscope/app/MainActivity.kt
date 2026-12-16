package com.globalscope.app

import android.annotation.SuppressLint
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.view.Gravity
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.FrameLayout
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import com.android.billingclient.api.BillingClient
import com.android.billingclient.api.BillingClientStateListener
import com.android.billingclient.api.BillingResult

/** The free part: the Global Scope website, full screen. */
class MainActivity : AppCompatActivity() {
    private lateinit var web: WebView

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val root = FrameLayout(this)
        root.setBackgroundColor(Color.rgb(3, 5, 12))

        web = WebView(this)
        web.setBackgroundColor(Color.rgb(3, 5, 12))
        web.settings.javaScriptEnabled = true
        web.settings.domStorageEnabled = true
        web.settings.mediaPlaybackRequiresUserGesture = false // muted previews
        val siteHost = Uri.parse(NewsRepo.site()).host
        web.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, req: WebResourceRequest): Boolean {
                if (req.url.host == siteHost) return false
                // Full videos and outlet websites open in YouTube or the browser
                try { startActivity(Intent(Intent.ACTION_VIEW, req.url)) } catch (e: Exception) { }
                return true
            }
        }
        root.addView(web, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))

        val widgetBtn = Button(this).apply {
            text = getString(R.string.get_widget)
            isAllCaps = false
            setTextColor(Color.WHITE)
            setBackgroundResource(R.drawable.pill_red)
            setPadding(48, 0, 48, 0)
            setOnClickListener { startActivity(Intent(this@MainActivity, WidgetActivity::class.java)) }
        }
        val lp = FrameLayout.LayoutParams(WRAP_CONTENT, (48 * resources.displayMetrics.density).toInt(), Gravity.BOTTOM or Gravity.START)
        lp.setMargins(40, 0, 0, 48)
        root.addView(widgetBtn, lp)

        ViewCompat.setOnApplyWindowInsetsListener(root) { v, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars())
            v.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            insets
        }
        setContentView(root)

        if (savedInstanceState != null) web.restoreState(savedInstanceState)
        else web.loadUrl(NewsRepo.site())

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (web.canGoBack()) web.goBack() else { isEnabled = false; onBackPressedDispatcher.onBackPressed() }
            }
        })
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        web.saveState(outState)
    }

    override fun onResume() {
        super.onResume()
        // Quietly re-check what the person owns, so the widget stays in step
        val client = Store.newClient(this) { _, _ -> }
        client.startConnection(object : BillingClientStateListener {
            override fun onBillingSetupFinished(r: BillingResult) {
                if (r.responseCode == BillingClient.BillingResponseCode.OK) {
                    Store.checkOwned(client, applicationContext) {
                        StoriesWidget.redrawAll(applicationContext)
                        client.endConnection()
                    }
                } else client.endConnection()
            }
            override fun onBillingServiceDisconnected() {}
        })
    }
}
