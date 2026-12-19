package com.globalscope.app

import android.Manifest
import android.annotation.SuppressLint
import android.content.pm.PackageManager
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.view.Gravity
import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.webkit.PermissionRequest
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.FrameLayout
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import com.android.billingclient.api.BillingClient
import com.android.billingclient.api.BillingClientStateListener
import com.android.billingclient.api.BillingResult

/** The free part: the Global Scope website, full screen. */
class MainActivity : AppCompatActivity() {
    private lateinit var web: WebView
    private lateinit var root: FrameLayout
    private var pendingPermission: PermissionRequest? = null
    private var fullView: View? = null
    private lateinit var chrome: WebChromeClient
    private var fullCallback: WebChromeClient.CustomViewCallback? = null
    private val askCamera = registerForActivityResult(androidx.activity.result.contract.ActivityResultContracts.RequestMultiplePermissions()) { grants ->
        val req = pendingPermission ?: return@registerForActivityResult
        pendingPermission = null
        val ok = mutableListOf<String>()
        if (grants[Manifest.permission.CAMERA] == true || has(Manifest.permission.CAMERA)) req.resources.filter { it == PermissionRequest.RESOURCE_VIDEO_CAPTURE }.forEach { ok += it }
        if (grants[Manifest.permission.RECORD_AUDIO] == true || has(Manifest.permission.RECORD_AUDIO)) req.resources.filter { it == PermissionRequest.RESOURCE_AUDIO_CAPTURE }.forEach { ok += it }
        if (ok.isEmpty()) req.deny() else req.grant(ok.toTypedArray())
    }
    private fun has(p: String) = ContextCompat.checkSelfPermission(this, p) == PackageManager.PERMISSION_GRANTED

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        root = FrameLayout(this)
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
        // Going live in the chat (camera + microphone, only for the Global Scope site and only after the person
        // says yes), and full-screen videos
        chrome = object : WebChromeClient() {
            override fun onPermissionRequest(request: PermissionRequest) {
                runOnUiThread {
                    if (request.origin.host != siteHost) { request.deny(); return@runOnUiThread }
                    val need = mutableListOf<String>()
                    if (PermissionRequest.RESOURCE_VIDEO_CAPTURE in request.resources) need += Manifest.permission.CAMERA
                    if (PermissionRequest.RESOURCE_AUDIO_CAPTURE in request.resources) need += Manifest.permission.RECORD_AUDIO
                    if (need.isEmpty()) { request.deny(); return@runOnUiThread }
                    pendingPermission?.deny()
                    pendingPermission = request
                    askCamera.launch(need.toTypedArray())
                }
            }
            override fun onShowCustomView(view: View, callback: CustomViewCallback) {
                fullView?.let { onHideCustomView() }
                fullView = view; fullCallback = callback
                root.addView(view, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
                WindowInsetsControllerCompat(window, root).apply {
                    hide(WindowInsetsCompat.Type.systemBars())
                    systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                }
            }
            override fun onHideCustomView() {
                fullView?.let { root.removeView(it) }
                fullView = null
                fullCallback?.onCustomViewHidden(); fullCallback = null
                WindowInsetsControllerCompat(window, root).show(WindowInsetsCompat.Type.systemBars())
            }
        }
        web.webChromeClient = chrome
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
        lp.setMargins(40, 0, 0, (100 * resources.displayMetrics.density).toInt())   // above the chat ticker and the Feedback button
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
                if (fullView != null) chrome.onHideCustomView()
                else if (web.canGoBack()) web.goBack() else { isEnabled = false; onBackPressedDispatcher.onBackPressed() }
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
