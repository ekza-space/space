package com.wotori.ekzaspace;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.*;
import android.widget.*;
import android.window.OnBackInvokedDispatcher;

import static android.view.ViewGroup.LayoutParams.*;

public final class MainActivity extends Activity {
    private WebView web;
    private FrameLayout stage;
    private Button retry, rooms, share;
    private ProgressBar progress;
    private String destination = SpaceLink.HOME;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(0xff121026);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((view, insets) -> {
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
        retry.setOnClickListener(v -> load(destination));
        stage.addView(retry, centered());

        LinearLayout bar = new LinearLayout(this);
        bar.setGravity(Gravity.CENTER);
        addAction(bar, getString(R.string.back), v -> back());
        rooms = addAction(bar, getString(R.string.app_name), v -> menu());
        share = addAction(bar, getString(R.string.share), v -> share());
        root.addView(bar, MATCH_PARENT, WRAP_CONTENT);
        setContentView(root);
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::back);
        }
        createWebView();
        load(SpaceLink.HOME);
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
                if (SpaceLink.trusted(next)) {
                    destination = next;
                    return false;
                }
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

            @Override public void doUpdateVisitedHistory(WebView view, String url, boolean reload) {
                String link = SpaceLink.shareable(url);
                share.setEnabled(link != null);
                share.setAlpha(link == null ? 0.4f : 1f);
                rooms.setText(link != null && link.contains("/space/")
                        ? getString(R.string.room_title, link.substring(link.lastIndexOf('/') + 1)) : getString(R.string.app_name));
            }

            @Override public void onPageFinished(WebView view, String url) {
                progress.setVisibility(View.GONE);
            }

            @Override public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) failed();
            }

            @Override public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse response) {
                if (request.isForMainFrame()) failed();
            }

            @Override public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                stage.removeView(view);
                view.destroy();
                createWebView();
                failed();
                return true;
            }
        });
    }

    private void failed() {
        progress.setVisibility(View.GONE);
        web.setVisibility(View.INVISIBLE);
        retry.setVisibility(View.VISIBLE);
    }

    private void load(String url) {
        if (!SpaceLink.trusted(url)) return;
        destination = url;
        retry.setVisibility(View.GONE);
        progress.setVisibility(View.VISIBLE);
        web.setVisibility(View.VISIBLE);
        web.loadUrl(url);
    }

    private void menu() {
        new AlertDialog.Builder(this)
                .setItems(R.array.room_menu, (dialog, item) -> {
                    if (item == 0) chooseRoom();
                    else if (item == 1) load(SpaceLink.HOME);
                    else load(SpaceLink.trusted(web.getUrl()) ? web.getUrl() : destination);
                }).show();
    }

    private void chooseRoom() {
        EditText input = new EditText(this);
        input.setHint(getString(R.string.room_hint));
        input.setInputType(InputType.TYPE_CLASS_NUMBER);
        AlertDialog dialog = new AlertDialog.Builder(this).setTitle(getString(R.string.room_prompt))
                .setView(input).setPositiveButton(getString(R.string.join), null).setNegativeButton(android.R.string.cancel, null).show();
        dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v -> {
            String next = SpaceLink.room(input.getText().toString());
            if (next == null) input.setError(getString(R.string.room_error));
            else {
                dialog.dismiss();
                load(next);
            }
        });
    }

    private void share() {
        String link = SpaceLink.shareable(web.getUrl());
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
    @Override protected void onPause() { web.onPause(); super.onPause(); }
    @Override protected void onResume() { super.onResume(); web.onResume(); }
    @Override protected void onDestroy() {
        stage.removeView(web);
        web.destroy();
        super.onDestroy();
    }
}
