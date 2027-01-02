package com.wotori.midikeys;

import android.net.Uri;
import android.webkit.WebView;

import androidx.webkit.WebMessageCompat;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import java.util.Collections;

/**
 * Attach before loadUrl and forward Activity and navigation lifecycle events.
 * Only the trusted entry document may request MIDI, never a lesson iframe.
 */
public final class WebMidiBridge {
    private static final String NAME = "ekzaMidi";
    private final WebView view;
    private final String entry;
    private boolean foreground;
    private boolean requested;
    private MidiInputs session;

    public WebMidiBridge(WebView view, String entry) {
        this.view = view;
        this.entry = entry;
        // Old WebView. Keep the touch instrument available.
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) return;
        String origin = "https://" + Uri.parse(entry).getAuthority();
        WebViewCompat.addWebMessageListener(view, NAME, Collections.singleton(origin),
            (sender, message, source, mainFrame, reply) -> {
                if (!mainFrame || sender != view || !atHome()
                    || message.getType() != WebMessageCompat.TYPE_STRING) return;
                String command = message.getData();
                if ("start".equals(command)) {
                    requested = true;
                    start();
                } else if ("stop".equals(command)) {
                    stop();
                }
            });
    }

    private boolean atHome() {
        String url = view.getUrl();
        return url != null && (url.equals(entry) || url.startsWith(entry + "#"));
    }

    private void send(String detail) {
        if (atHome()) {
            view.evaluateJavascript(
                "window.dispatchEvent(new CustomEvent('ekza-midi',{detail:" + detail + "}))", null);
        }
    }

    private void start() {
        if (!foreground || !requested || !atHome()) return;
        if (session != null && !session.failed()) {
            session.status();
            return;
        }
        if (session != null) session.close();
        session = new MidiInputs(view.getContext(), this::send);
        session.start();
    }

    public void resume() {
        foreground = true;
        start();
    }

    public void pause() {
        foreground = false;
        disconnect();
    }

    /** Also called when the entry document is replaced or reloaded. */
    public void stop() {
        requested = false;
        disconnect();
    }

    private void disconnect() {
        if (session == null) return;
        session.close();
        session = null;
        send("{type:'reset'}");
    }

    public void destroy() {
        stop();
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            WebViewCompat.removeWebMessageListener(view, NAME);
        }
    }
}
