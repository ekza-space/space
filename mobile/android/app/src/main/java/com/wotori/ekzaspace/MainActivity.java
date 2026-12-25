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

import static android.view.ViewGroup.LayoutParams.*;

public final class MainActivity extends Activity {
    private WebView web;
    private FrameLayout stage;
    private Button retry, rooms, share;
    private LinearLayout bar;
    private TextView roomMenu;
    private ProgressBar progress;
    private final SpaceLink links = new SpaceLink(BuildConfig.DEBUG, BuildConfig.EKZA_TEST_HOST);
    private final Handler checks = new Handler(Looper.getMainLooper());
    private String previousRoom;
    private boolean pagePending;
    private boolean active;
    private int attempt;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(0xff121026);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((view, insets) -> {
                // In portrait let the web HUD use viewport-fit=cover and its
                // own safe-area padding. Transient bars must not shrink the game.
                if (portrait()) {
                    view.setPadding(0, 0, 0, 0);
                    return insets;
                }
                android.graphics.Insets safe = insets.getInsets(WindowInsets.Type.systemBars()
                        | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(safe.left, safe.top, safe.right, safe.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        stage = new FrameLayout(this);
        stage.setBackgroundColor(Color.BLACK);
        root.addView(stage, new LinearLayout.LayoutParams(MATCH_PARENT, 0, 1));
        progress = new ProgressBar(this);
        stage.addView(progress, centered());
        retry = new Button(this);
        retry.setText(getString(R.string.retry));
        retry.setOnClickListener(v -> load(recovery()));
        stage.addView(retry, centered());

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

        bar = new LinearLayout(this);
        bar.setGravity(Gravity.CENTER);
        addAction(bar, getString(R.string.back), v -> back());
        rooms = addAction(bar, getString(R.string.app_name), v -> menu());
        share = addAction(bar, getString(R.string.share), v -> share());
        root.addView(bar, MATCH_PARENT, WRAP_CONTENT);
        setContentView(root);
        updateDisplay();
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::back);
        }
        createWebView();
        String destination = state == null ? invitation(getIntent()) : null;
        load(destination != null ? destination : recovery());
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    private boolean portrait() {
        return getResources().getConfiguration().orientation == Configuration.ORIENTATION_PORTRAIT;
    }

    @Override public void onConfigurationChanged(Configuration config) {
        super.onConfigurationChanged(config);
        updateDisplay();
    }

    @Override public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused && bar != null) updateDisplay();
    }

    @SuppressWarnings("deprecation")
    private void updateDisplay() {
        boolean full = portrait();
        bar.setVisibility(full ? View.GONE : View.VISIBLE);
        roomMenu.setVisibility(full ? View.VISIBLE : View.GONE);
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams attrs = getWindow().getAttributes();
            int mode = full ? WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
                    : WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_DEFAULT;
            if (attrs.layoutInDisplayCutoutMode != mode) {
                attrs.layoutInDisplayCutoutMode = mode;
                getWindow().setAttributes(attrs);
            }
        }
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController controller = getWindow().getInsetsController();
            if (controller != null) {
                if (full) {
                    controller.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                    controller.hide(WindowInsets.Type.systemBars());
                } else {
                    if (Build.VERSION.SDK_INT >= 31) {
                        controller.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_DEFAULT);
                    }
                    controller.show(WindowInsets.Type.systemBars());
                }
            }
            stage.getRootView().requestApplyInsets();
        } else {
            getWindow().getDecorView().setSystemUiVisibility(full ?
                    View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN |
                    View.SYSTEM_UI_FLAG_HIDE_NAVIGATION : View.SYSTEM_UI_FLAG_VISIBLE);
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

    private Button addAction(LinearLayout bar, String title, View.OnClickListener action) {
        Button button = new Button(this, null, android.R.attr.borderlessButtonStyle);
        button.setText(title);
        button.setAllCaps(false);
        button.setTextColor(Color.WHITE);
        button.setOnClickListener(action);
        bar.addView(button, new LinearLayout.LayoutParams(0, WRAP_CONTENT, 1));
        return button;
    }

    // WebGL needs JS. Main-frame navigation is restricted to Space, with no native JS bridge.
    @SuppressLint("SetJavaScriptEnabled")
    private void createWebView() {
        web = new WebView(this);
        stage.addView(web, 0, new FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT));
        web.setBackgroundColor(Color.BLACK);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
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
                String link = links.shareable(url);
                share.setEnabled(link != null);
                share.setAlpha(link == null ? 0.4f : 1f);
                rooms.setText(link != null && link.contains("/space/")
                        ? getString(R.string.room_title, link.substring(link.lastIndexOf('/') + 1)) : getString(R.string.app_name));
                // A client-side route change can happen without onPageFinished.
                String number = links.roomNumber(url);
                if (!java.util.Objects.equals(number, previousRoom)) {
                    previousRoom = number;
                    if (!pagePending) watch();
                }
            }

            @Override public void onPageFinished(WebView view, String url) {
                if (view != web || !pagePending || !url.equals(view.getUrl())) return;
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
        retry.setVisibility(View.GONE);
        progress.setVisibility(View.VISIBLE);
        web.setVisibility(View.VISIBLE);
        watch();
    }

    private void watch() {
        cancelCheck();
        if (!active || retry.getVisibility() == View.VISIBLE) return;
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
    }

    private void load(String url) {
        if (!links.trusted(url)) return;
        beginNavigation();
        web.loadUrl(url);
    }

    private void menu() {
        AlertDialog.Builder actions = new AlertDialog.Builder(this)
                .setItems(R.array.room_menu, (dialog, item) -> {
                    if (item == 0) chooseRoom();
                    else if (item == 1) load(links.home);
                    else {
                        String current = links.shareable(web.getUrl());
                        load(current != null && retry.getVisibility() != View.VISIBLE ? current : recovery());
                    }
                });
        if (portrait()) {
            actions.setTitle(rooms.getText());
            if (web.canGoBack()) actions.setNegativeButton(R.string.back, (dialog, which) -> back());
            if (links.shareable(web.getUrl()) != null) {
                actions.setPositiveButton(R.string.share, (dialog, which) -> share());
            }
        }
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
        if (web.canGoBack()) {
            retry.setVisibility(View.GONE);
            web.setVisibility(View.VISIBLE);
            web.goBack();
        } else finish();
    }

    // API 26–32 only. Android 13+ uses the platform dispatcher registered in onCreate.
    @SuppressLint("GestureBackNavigation")
    @Override public void onBackPressed() { back(); }
    @Override protected void onPause() {
        active = false;
        cancelCheck();
        web.onPause();
        super.onPause();
    }
    @Override protected void onResume() {
        super.onResume();
        web.onResume();
        active = true;
        watch();
    }
    @Override protected void onDestroy() {
        cancelCheck();
        stage.removeView(web);
        web.destroy();
        super.onDestroy();
    }
}
