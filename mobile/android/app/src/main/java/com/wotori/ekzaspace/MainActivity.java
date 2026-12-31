package com.wotori.ekzaspace;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.drawable.GradientDrawable;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.*;
import android.widget.*;
import android.window.OnBackInvokedDispatcher;

import java.io.ByteArrayInputStream;
import java.io.IOException;

import static android.view.ViewGroup.LayoutParams.*;

public final class MainActivity extends Activity {
    private WebView web;
    private FrameLayout stage;
    private Button retry;
    private Button offline;
    private TextView roomMenu;
    private LocalLibrary library;
    private LocalWorld local;
    private ProgressBar progress;
    private final SpaceLink links = new SpaceLink(BuildConfig.DEBUG, BuildConfig.EKZA_TEST_HOST);
    private final Handler checks = new Handler(Looper.getMainLooper());
    private String previousRoom;
    private boolean pagePending;
    private boolean active;
    private int attempt;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        if (Build.VERSION.SDK_INT >= 30) getWindow().setDecorFitsSystemWindows(false);
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams attrs = getWindow().getAttributes();
            attrs.layoutInDisplayCutoutMode = Build.VERSION.SDK_INT >= 30
                    ? WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
                    : WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(attrs);
        }
        stage = new FrameLayout(this);
        stage.setBackgroundColor(Color.BLACK);
        progress = new ProgressBar(this);
        stage.addView(progress, centered());
        retry = new Button(this);
        retry.setText(getString(R.string.retry));
        retry.setOnClickListener(v -> {
            if (local != null) enterLocal(local);
            else load(recovery());
        });
        stage.addView(retry, centered());

        offline = new Button(this);
        offline.setText(R.string.local_home);
        offline.setOnClickListener(v -> showLibrary());
        offline.setTranslationY(dp(60));
        stage.addView(offline, centered());

        roomMenu = new TextView(this);
        roomMenu.setText("⋮");
        roomMenu.setTextColor(Color.WHITE);
        roomMenu.setTextSize(22);
        roomMenu.setGravity(Gravity.CENTER);
        roomMenu.setContentDescription(getString(R.string.room_actions));
        roomMenu.setOnClickListener(v -> menu());
        roomMenu.setFocusable(true);
        GradientDrawable pill = new GradientDrawable();
        pill.setColor(0xc70a1c2e);
        pill.setCornerRadius(dp(14));
        roomMenu.setBackground(new android.graphics.drawable.InsetDrawable(pill, dp(18), 0, dp(4), 0));
        roomMenu.setPadding(dp(18), 0, dp(4), 0);
        stage.addView(roomMenu, new FrameLayout.LayoutParams(dp(48), dp(48), Gravity.END | Gravity.TOP));
        stage.addOnLayoutChangeListener((v, l, t, r, b, oldL, oldT, oldR, oldB) ->
                roomMenu.setTranslationY((b - t) * 0.29f - dp(24)));

        // Keep the scene edge-to-edge. Only the menu and game controls
        // need clearance from cutouts. Pass through insets to the WebView.
        if (Build.VERSION.SDK_INT >= 28) {
            stage.setOnApplyWindowInsetsListener((view, insets) -> {
                int right = insets.getDisplayCutout() == null ? 0 : insets.getDisplayCutout().getSafeInsetRight();
                roomMenu.setTranslationX(-right);
                return insets;
            });
        }
        setContentView(stage);
        hideSystemBars();
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::back);
        }
        String destination = state == null ? invitation(getIntent()) : null;
        if (destination != null) load(destination);
        else showLibrary();
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    @Override public void onConfigurationChanged(Configuration config) {
        super.onConfigurationChanged(config);
        if (library != null) showLibrary();
        hideSystemBars();
    }

    @Override public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused) hideSystemBars();
    }

    @SuppressWarnings("deprecation")
    private void hideSystemBars() {
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController controller = getWindow().getInsetsController();
            if (controller != null) {
                controller.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                controller.hide(WindowInsets.Type.systemBars());
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY |
                    View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION);
        }
    }

    private String invitation(Intent intent) {
        if (intent == null || !Intent.ACTION_VIEW.equals(intent.getAction())) return null;
        return links.invitation(intent.getDataString());
    }

    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        String destination = invitation(intent);
        if (destination != null) load(destination);
    }

    private FrameLayout.LayoutParams centered() {
        return new FrameLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT, Gravity.CENTER);
    }

    private void closeWeb() {
        cancelCheck();
        pagePending = false;
        previousRoom = null;
        if (web == null) return;
        WebView old = web;
        web = null;
        stage.removeView(old);
        old.stopLoading();
        old.destroy();
    }

    private void showLibrary() {
        closeWeb();
        local = null;
        if (library != null) stage.removeView(library);
        roomMenu.setVisibility(View.GONE);
        progress.setVisibility(View.GONE);
        retry.setVisibility(View.GONE);
        offline.setVisibility(View.GONE);
        String last = getPreferences(MODE_PRIVATE).getString(LocalWorld.LAST, "");
        library = new LocalLibrary(this);
        library.populate(last, this::enterLocal, () -> load(recovery()));
        stage.addView(library, new FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT));
    }

    private void enterLocal(LocalWorld world) {
        closeWeb();
        local = world;
        createWebView();
        beginNavigation();
        web.loadUrl(world.url());
    }

    private void localRoute(WebView view, String url) {
        if (LocalWorld.HOME.equals(url)) {
            // Wait for WebView to finish its current navigation callback.
            stage.post(() -> { if (view == web) showLibrary(); });
        } else {
            LocalWorld next = LocalWorld.from(url);
            if (next != null) {
                local = next;
                getPreferences(MODE_PRIVATE).edit().putString(LocalWorld.LAST, next.id).apply();
            }
        }
    }

    // WebGL needs JS. Main-frame navigation is restricted to Space, with no native JS bridge.
    @SuppressLint("SetJavaScriptEnabled")
    private void createWebView() {
        if (library != null) {
            stage.removeView(library);
            library = null;
        }
        final boolean installed = local != null;
        roomMenu.setVisibility(installed ? View.GONE : View.VISIBLE);
        web = new WebView(this);
        stage.addView(web, 0, new FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT));
        web.setBackgroundColor(Color.BLACK);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setBlockNetworkLoads(installed);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                if (!installed) return null;
                if (request.isForMainFrame() && "GET".equals(request.getMethod())
                        && LocalWorld.permits(request.getUrl().toString())) {
                    try {
                        return new WebResourceResponse("text/html", "UTF-8", getAssets().open("worlds.html"));
                    } catch (IOException missing) {
                        stage.post(() -> { if (view == web) failed(); });
                    }
                }
                String scheme = request.getUrl().getScheme();
                if ("data".equals(scheme) || "blob".equals(scheme)) return null;
                return new WebResourceResponse("text/plain", "UTF-8", 403, "Offline", null,
                        new ByteArrayInputStream(new byte[0]));
            }

            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (installed) return !request.isForMainFrame() || !LocalWorld.permits(request.getUrl().toString());
                if (!request.isForMainFrame()) return false;
                String next = request.getUrl().toString();
                if (links.trusted(next)) return false;
                if (request.hasGesture() && "https".equals(request.getUrl().getScheme())
                        && request.getUrl().getHost() != null) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, request.getUrl())
                                .addCategory(Intent.CATEGORY_BROWSABLE));
                    } catch (ActivityNotFoundException e) {
                        Toast.makeText(MainActivity.this, getString(R.string.no_browser), Toast.LENGTH_SHORT).show();
                    }
                }
                return true;
            }

            @Override public void onPageStarted(WebView view, String url, Bitmap favicon) {
                if (view == web) beginNavigation();
            }

            @Override public void doUpdateVisitedHistory(WebView view, String url, boolean reload) {
                if (view != web) return;
                if (installed) {
                    localRoute(view, url);
                    return;
                }
                // A client-side route change can happen without onPageFinished.
                String number = links.roomNumber(url);
                if (!java.util.Objects.equals(number, previousRoom)) {
                    previousRoom = number;
                    if (!pagePending) watch();
                }
            }

            @Override public void onPageFinished(WebView view, String url) {
                if (view != web || !pagePending) return;
                if (installed) localRoute(view, view.getUrl());
                else if (!url.equals(view.getUrl())) return;
                pagePending = false;
                watch();
            }

            @Override public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (view == web && request.isForMainFrame()) failed();
            }

            @Override public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse response) {
                if (view == web && request.isForMainFrame()) failed();
            }

            @Override public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                if (view != web) return true;
                cancelCheck();
                stage.removeView(view);
                web = null;
                view.destroy();
                createWebView();
                failed();
                return true;
            }
        });
    }

    private String recovery() {
        return links.restored(getPreferences(MODE_PRIVATE).getString(links.storageKey, null));
    }

    private void cancelCheck() {
        ++attempt;
        checks.removeCallbacksAndMessages(null);
    }

    private void beginNavigation() {
        pagePending = true;
        offline.setVisibility(View.GONE);
        retry.setVisibility(View.GONE);
        progress.setVisibility(View.VISIBLE);
        web.setVisibility(View.VISIBLE);
        watch();
    }

    private void watch() {
        cancelCheck();
        if (web == null || !active || retry.getVisibility() == View.VISIBLE) return;
        // This deadline also works when JS stops servicing evaluation requests.
        checks.postDelayed(this::failed, 35_000);
        if (pagePending) return;
        String number = links.roomNumber(web.getUrl());
        if (number == null) {
            cancelCheck();
            progress.setVisibility(View.GONE);
            return;
        }
        checkScene(number, attempt);
    }

    private void checkScene(String number, int current) {
        web.evaluateJavascript(SceneCheck.PROBE, value -> {
            if (current != attempt || !number.equals(links.roomNumber(web.getUrl()))) return;
            switch (SceneCheck.result(value, number)) {
                case READY:
                    cancelCheck();
                    progress.setVisibility(View.GONE);
                    getPreferences(MODE_PRIVATE).edit().putString(links.storageKey, number).apply();
                    break;
                case FAILED:
                    failed();
                    break;
                case WAITING:
                    progress.setVisibility(View.VISIBLE);
                    checks.postDelayed(() -> checkScene(number, current), 300);
                    break;
            }
        });
    }

    private void failed() {
        cancelCheck();
        progress.setVisibility(View.GONE);
        web.setVisibility(View.INVISIBLE);
        retry.setVisibility(View.VISIBLE);
        offline.setVisibility(View.VISIBLE);
    }

    private void load(String url) {
        if (!links.trusted(url)) return;
        if (local != null) closeWeb();
        local = null;
        if (web == null) createWebView();
        beginNavigation();
        web.loadUrl(url);
    }

    private void menu() {
        AlertDialog.Builder actions = new AlertDialog.Builder(this)
                .setItems(R.array.room_menu, (dialog, item) -> {
                    if (item == 0) chooseRoom();
                    else if (item == 1) load(links.home);
                    else if (item == 3) showLibrary();
                    else {
                        String current = links.shareable(web.getUrl());
                        load(current != null && retry.getVisibility() != View.VISIBLE ? current : recovery());
                    }
                });
        String link = links.shareable(web.getUrl());
        actions.setTitle(link != null && link.contains("/space/")
                ? getString(R.string.room_title, link.substring(link.lastIndexOf('/') + 1)) : getString(R.string.app_name));
        if (web.canGoBack()) actions.setNegativeButton(R.string.back, (dialog, which) -> back());
        if (link != null) actions.setPositiveButton(R.string.share, (dialog, which) -> share());
        actions.show();
    }

    private void chooseRoom() {
        EditText input = new EditText(this);
        input.setHint(getString(R.string.room_hint));
        input.setSingleLine(true);
        input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        AlertDialog dialog = new AlertDialog.Builder(this).setTitle(getString(R.string.room_prompt))
                .setView(input).setPositiveButton(getString(R.string.join), null).setNegativeButton(android.R.string.cancel, null).show();
        dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v -> {
            String next = links.destination(input.getText().toString());
            if (next == null) input.setError(getString(R.string.room_error));
            else {
                dialog.dismiss();
                load(next);
            }
        });
    }

    private void share() {
        String link = links.shareable(web.getUrl());
        if (link != null) startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND)
                .setType("text/plain").putExtra(Intent.EXTRA_TEXT, link), getString(R.string.share_space)));
    }

    private void back() {
        if (web == null) { finish(); return; }
        if (local != null || retry.getVisibility() == View.VISIBLE) { showLibrary(); return; }
        if (web.canGoBack()) {
            retry.setVisibility(View.GONE);
            web.setVisibility(View.VISIBLE);
            web.goBack();
        } else showLibrary();
    }

    // API 26–32 only. Android 13+ uses the platform dispatcher registered in onCreate.
    @SuppressLint("GestureBackNavigation")
    @Override public void onBackPressed() { back(); }
    @Override protected void onPause() {
        active = false;
        cancelCheck();
        if (web != null) web.onPause();
        super.onPause();
    }
    @Override protected void onResume() {
        super.onResume();
        if (web != null) web.onResume();
        active = true;
        watch();
    }
    @Override protected void onDestroy() {
        closeWeb();
        super.onDestroy();
    }
}
