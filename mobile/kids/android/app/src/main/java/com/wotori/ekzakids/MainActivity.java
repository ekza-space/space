package com.wotori.ekzakids;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.res.AssetManager;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.WindowInsets;
import android.webkit.CookieManager;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.window.OnBackInvokedDispatcher;

import com.wotori.midikeys.WebMidiBridge;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Collections;

public final class MainActivity extends Activity {
    private static final String HOME = "https://kids.invalid/index.html";
    private WebView lessons;
    private WebMidiBridge midi;

    @SuppressLint("SetJavaScriptEnabled") // Bundled lessons only. No network or unrestricted JS interface.
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        FrameLayout screen = new FrameLayout(this);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            screen.setOnApplyWindowInsetsListener((view, insets) -> {
                android.graphics.Insets edges = insets.getInsets(
                    WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                view.setPadding(edges.left, edges.top, edges.right, edges.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        lessons = new WebView(this);
        screen.addView(lessons);
        setContentView(screen);

        CookieManager.getInstance().setAcceptCookie(false);
        lessons.setDownloadListener((url, agent, disposition, mime, size) -> {});
        lessons.setOnLongClickListener(view -> true);
        WebSettings settings = lessons.getSettings();
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setBlockNetworkLoads(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setDomStorageEnabled(true);
        settings.setJavaScriptEnabled(true);
        midi = new WebMidiBridge(lessons, HOME);
        lessons.setWebViewClient(new Library(getAssets(), midi));
        lessons.loadUrl(HOME);

        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::goBack);
        }
    }

    private void goBack() {
        lessons.evaluateJavascript("typeof window.kidsBack === 'function' && window.kidsBack()", handled -> {
            if (!"true".equals(handled) && !isDestroyed()) finish();
        });
    }

    @SuppressLint("GestureBackNavigation") // The platform dispatcher above handles API 33+.
    @SuppressWarnings("deprecation") // API 26–32
    @Override public void onBackPressed() {
        goBack();
    }

    @Override protected void onPause() {
        midi.pause();
        lessons.onPause();
        super.onPause();
    }

    @Override protected void onResume() {
        super.onResume();
        lessons.onResume();
        midi.resume();
    }

    @Override protected void onDestroy() {
        midi.destroy();
        ((FrameLayout) lessons.getParent()).removeView(lessons);
        lessons.destroy();
        super.onDestroy();
    }

    // Only the entry point, its hash updates and sandboxed srcdoc lessons can navigate.
    // Always return a response, including for errors. Null would delegate to the network.
    private static final class Library extends WebViewClient {
        private final AssetManager assets;
        private final WebMidiBridge midi;
        Library(AssetManager assets, WebMidiBridge midi) {
            this.assets = assets;
            this.midi = midi;
        }

        @Override public void onPageStarted(WebView view, String url, Bitmap icon) {
            midi.stop();
        }

        @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            if (request.isForMainFrame()) {
                return !HOME.equals(url.buildUpon().fragment(null).build().toString());
            }
            return !"about:srcdoc".equals(url.toString()) && !"about:blank".equals(url.toString());
        }

        @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            String path = url.getPath();
            if ("GET".equals(request.getMethod()) && "https".equals(url.getScheme())
                    && "kids.invalid".equals(url.getAuthority()) && path != null
                    && path.startsWith("/") && !path.contains("..") && !path.contains("\\")) {
                try {
                    return new WebResourceResponse(mime(path), null, assets.open(path.substring(1)));
                } catch (IOException ignored) { /* Missing local resource */ }
            }
            return new WebResourceResponse("text/plain", "utf-8", 404, "Unavailable",
                Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
        }

        private static String mime(String path) {
            if (path.endsWith(".js") || path.endsWith(".mjs")) return "text/javascript";
            if (path.endsWith(".html")) return "text/html";
            if (path.endsWith(".css")) return "text/css";
            if (path.endsWith(".json")) return "application/json";
            if (path.endsWith(".svg")) return "image/svg+xml";
            if (path.endsWith(".woff2")) return "font/woff2";
            if (path.endsWith(".webp")) return "image/webp";
            String type = java.net.URLConnection.guessContentTypeFromName(path);
            return type == null ? "application/octet-stream" : type;
        }
    }
}
