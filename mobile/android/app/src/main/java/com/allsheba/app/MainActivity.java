package com.allsheba.app;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Bitmap;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.Uri;
import android.os.Bundle;
import android.os.Message;
import android.webkit.CookieManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import androidx.activity.OnBackPressedCallback;
import androidx.core.splashscreen.SplashScreen;

import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebChromeClient;
import com.getcapacitor.BridgeWebViewClient;

import java.net.URISyntaxException;
import java.util.Locale;

/**
 * সেবা বাজার (allsheba.com) — Android app.
 *
 * A thin native wrapper around the live website:
 *
 *  - The bundled local page (www/index.html) shows the brand and hands over to
 *    https://allsheba.com/.
 *  - The live site is loaded directly by Chromium (NOT through Capacitor's
 *    Java HTML proxy), so gzip, caching, cookies, redirects and POST forms
 *    behave exactly as they do in the Chrome browser.
 *  - allsheba.com links stay inside the app; every other link (external sites,
 *    tel:, mailto:, WhatsApp, Google Maps, ...) opens in the matching app.
 *  - No connection → the branded offline page (www/offline.html) is shown and
 *    retries automatically once connectivity returns.
 *  - Hardware back walks the site's history and asks for a second press before
 *    leaving the app from the home page.
 */
public class MainActivity extends BridgeActivity {

    private static final String HOME_URL = "https://allsheba.com/";
    private static final String OFFLINE_PAGE = "/offline.html";
    private static final String LOCAL_HOST = "localhost";
    private static final long EXIT_CONFIRM_WINDOW_MS = 2000L;

    private long lastBackPress = 0L;
    private boolean offlineShown = false;
    private String lastFailedUrl = HOME_URL;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Android 12+ system splash / AndroidX SplashScreen compat: installs the
        // splash, then applies postSplashScreenTheme (AppTheme.NoActionBar).
        SplashScreen.installSplashScreen(this);
        super.onCreate(savedInstanceState);

        Bridge bridge = getBridge();
        if (bridge == null || bridge.getWebView() == null) {
            return;
        }

        WebView webView = bridge.getWebView();
        WebSettings settings = webView.getSettings();
        // The site relies on cookies (login, forms) and responsive meta viewport.
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setSupportMultipleWindows(true);
        CookieManager cookies = CookieManager.getInstance();
        cookies.setAcceptCookie(true);
        cookies.setAcceptThirdPartyCookies(webView, true);

        bridge.setWebViewClient(new SiteWebViewClient(bridge));
        webView.setWebChromeClient(new SiteWebChromeClient(bridge));

        getOnBackPressedDispatcher().addCallback(
            this,
            new OnBackPressedCallback(true) {
                @Override
                public void handleOnBackPressed() {
                    onBack();
                }
            }
        );
    }

    @Override
    public void onResume() {
        super.onResume();
        // If the user left the app on the offline screen and comes back with a
        // connection, retry automatically.
        Bridge bridge = getBridge();
        WebView webView = bridge != null ? bridge.getWebView() : null;
        if (webView != null && offlineShown && isNetworkAvailable()) {
            offlineShown = false;
            webView.loadUrl(lastFailedUrl);
        }
    }

    /** Back button: step through the site's history, otherwise confirm exit. */
    private void onBack() {
        Bridge bridge = getBridge();
        WebView webView = bridge != null ? bridge.getWebView() : null;
        if (webView != null) {
            String current = webView.getUrl();
            boolean onOfflinePage = current != null && current.contains(OFFLINE_PAGE);
            if (onOfflinePage) {
                // Retry instead of stepping back into a failed navigation.
                if (isNetworkAvailable()) {
                    offlineShown = false;
                    webView.loadUrl(lastFailedUrl);
                }
                return;
            }
            if (webView.canGoBack()) {
                webView.goBack();
                return;
            }
        }

        long now = System.currentTimeMillis();
        if (now - lastBackPress <= EXIT_CONFIRM_WINDOW_MS) {
            finish();
            return;
        }
        lastBackPress = now;
        Toast.makeText(this, R.string.press_back_again, Toast.LENGTH_SHORT).show();
    }

    /** Hosts that belong to the service itself and load inside the app. */
    private static boolean isSiteHost(String host) {
        if (host == null) {
            return false;
        }
        String h = host.toLowerCase(Locale.ROOT);
        return (
            h.equals("allsheba.com") ||
            h.endsWith(".allsheba.com") ||
            h.equals("ghatokbari.com") ||
            h.endsWith(".ghatokbari.com")
        );
    }

    private static boolean isLocalHost(String host) {
        if (host == null) {
            return false;
        }
        String h = host.toLowerCase(Locale.ROOT);
        return h.equals(LOCAL_HOST) || h.equals("127.0.0.1");
    }

    private boolean isNetworkAvailable() {
        ConnectivityManager cm = (ConnectivityManager) getSystemService(CONNECTIVITY_SERVICE);
        if (cm == null) {
            return true;
        }
        Network network = cm.getActiveNetwork();
        if (network == null) {
            return false;
        }
        NetworkCapabilities caps = cm.getNetworkCapabilities(network);
        return caps != null && caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET);
    }

    private String localBaseUrl() {
        Bridge bridge = getBridge();
        String base = bridge != null ? bridge.getLocalUrl() : null;
        if (base == null || base.isEmpty()) {
            base = "https://" + LOCAL_HOST;
        }
        while (base.endsWith("/")) {
            base = base.substring(0, base.length() - 1);
        }
        return base;
    }

    private void showOfflinePage(final WebView view, String failedUrl) {
        if (offlineShown) {
            return;
        }
        offlineShown = true;
        if (failedUrl != null && failedUrl.startsWith("https://")) {
            lastFailedUrl = failedUrl;
        }
        final String target = localBaseUrl() + OFFLINE_PAGE + "?retry=" + Uri.encode(lastFailedUrl);
        // Post so the load happens after the failed navigation has settled.
        view.post(() -> {
            if (!isFinishing() && !isDestroyed()) {
                view.loadUrl(target);
            }
        });
    }

    private void openExternally(Uri uri) {
        try {
            Intent intent;
            if ("intent".equalsIgnoreCase(uri.getScheme())) {
                intent = Intent.parseUri(uri.toString(), Intent.URI_INTENT_SCHEME);
            } else {
                intent = new Intent(Intent.ACTION_VIEW, uri);
            }
            startActivity(intent);
        } catch (ActivityNotFoundException | URISyntaxException e) {
            Toast.makeText(this, R.string.no_app_found, Toast.LENGTH_SHORT).show();
        }
    }

    /** Handle a URL that wants a new window/tab (window.open, target="_blank"). */
    private void openTargetUrl(Uri uri) {
        if (uri == null || uri.getScheme() == null) {
            return;
        }
        String scheme = uri.getScheme().toLowerCase(Locale.ROOT);
        if (("http".equals(scheme) || "https".equals(scheme)) && isSiteHost(uri.getHost())) {
            WebView webView = getBridge() != null ? getBridge().getWebView() : null;
            if (webView != null) {
                webView.loadUrl(uri.toString());
            }
            return;
        }
        openExternally(uri);
    }

    /**
     * Chrome client that keeps Capacitor's file-chooser / dialog support but
     * resolves popups (window.open / target="_blank") into the same WebView or
     * the matching external app, instead of silently dropping them.
     */
    private final class SiteWebChromeClient extends BridgeWebChromeClient {

        SiteWebChromeClient(Bridge bridge) {
            super(bridge);
        }

        @Override
        public boolean onCreateWindow(WebView view, boolean isDialog, boolean isUserGesture, Message resultMsg) {
            // Fast path: a tapped link exposes its URL through the hit-test result.
            WebView.HitTestResult hit = view.getHitTestResult();
            if (hit != null) {
                String extra = hit.getExtra();
                if (extra != null && !extra.isEmpty()) {
                    openTargetUrl(Uri.parse(extra));
                    return true;
                }
            }

            // Otherwise (window.open / target="_blank" from script) use a hidden
            // WebView just long enough to learn the target URL, then hand it off.
            final WebView probe = new WebView(MainActivity.this);
            probe.getSettings().setJavaScriptEnabled(true);
            final boolean[] handled = { false };
            final Runnable cleanup = () -> probe.post(probe::destroy);
            final java.util.function.Consumer<Uri> handle = target -> {
                if (handled[0]) {
                    return;
                }
                handled[0] = true;
                openTargetUrl(target);
                probe.postDelayed(cleanup, 50);
            };
            probe.setWebViewClient(
                new WebViewClient() {
                    @Override
                    public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest request) {
                        handle.accept(request.getUrl());
                        return true;
                    }

                    @Override
                    public boolean shouldOverrideUrlLoading(WebView v, String url) {
                        handle.accept(Uri.parse(url));
                        return true;
                    }

                    @Override
                    public void onPageStarted(WebView v, String url, android.graphics.Bitmap favicon) {
                        super.onPageStarted(v, url, favicon);
                        if (url != null && !url.isEmpty() && !url.startsWith("about:")) {
                            handle.accept(Uri.parse(url));
                        }
                    }
                }
            );
            // Safety net: never leave the hidden WebView alive if nothing loads.
            probe.postDelayed(
                () -> {
                    if (!handled[0]) {
                        handled[0] = true;
                        String pending = probe.getUrl();
                        if (pending != null && !pending.startsWith("about:")) {
                            openTargetUrl(Uri.parse(pending));
                        }
                    }
                    cleanup.run();
                },
                1500
            );
            WebView.WebViewTransport transport = (WebView.WebViewTransport) resultMsg.obj;
            transport.setWebView(probe);
            resultMsg.sendToTarget();
            return true;
        }
    }

    /**
     * WebView client for the live site.
     *
     * Capacitor's default client proxies any host in `server.allowNavigation`
     * through Java's HttpURLConnection, which can corrupt gzip-compressed HTML
     * and bypasses Chromium's cookie/cache stack. We keep `allowNavigation`
     * empty and decide navigation ourselves so Chromium loads allsheba.com
     * directly, while the bundled local pages still use Capacitor's asset server.
     */
    private final class SiteWebViewClient extends BridgeWebViewClient {

        SiteWebViewClient(Bridge bridge) {
            super(bridge);
        }

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            if (url != null && isSiteHost(url.getHost())) {
                // null → Chromium fetches page, assets and APIs natively.
                return null;
            }
            // Local app pages (loading / offline) are served from the APK.
            return super.shouldInterceptRequest(view, request);
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            // Never hijack iframes (maps, embeds, payment widgets …).
            if (!request.isForMainFrame()) {
                return false;
            }
            Uri uri = request.getUrl();
            if (uri == null || uri.getScheme() == null) {
                return false;
            }
            String scheme = uri.getScheme().toLowerCase(Locale.ROOT);

            if ("http".equals(scheme) || "https".equals(scheme)) {
                String host = uri.getHost();
                if (host == null) {
                    return false;
                }
                if (isLocalHost(host)) {
                    return false; // bundled loading / offline page
                }
                if (isSiteHost(host)) {
                    if ("http".equals(scheme)) {
                        // Upgrade insecure links to HTTPS inside the app.
                        view.loadUrl(uri.buildUpon().scheme("https").build().toString());
                        return true;
                    }
                    return false; // stay inside the app
                }
                openExternally(uri);
                return true;
            }

            if (
                "javascript".equals(scheme) ||
                "about".equals(scheme) ||
                "data".equals(scheme) ||
                "blob".equals(scheme)
            ) {
                return false;
            }

            // tel:, mailto:, sms:, whatsapp:, geo:, market:, intent:, ...
            openExternally(uri);
            return true;
        }

        @Override
        public void onPageStarted(WebView view, String url, Bitmap favicon) {
            super.onPageStarted(view, url, favicon);
            Uri uri = Uri.parse(url == null ? "" : url);
            if (isSiteHost(uri.getHost())) {
                offlineShown = false;
            }
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            if (request != null && request.isForMainFrame()) {
                Uri url = request.getUrl();
                if (url != null && isSiteHost(url.getHost())) {
                    // Main-frame network failure → branded offline page.
                    showOfflinePage(view, url.toString());
                    return;
                }
            }
            super.onReceivedError(view, request, error);
        }

        @Override
        public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse errorResponse) {
            if (request != null && request.getUrl() != null && isSiteHost(request.getUrl().getHost())) {
                // Real 404/500 pages from WordPress render as-is — never replace
                // them with the "you are offline" screen.
                return;
            }
            super.onReceivedHttpError(view, request, errorResponse);
        }
    }
}
