package com.wotori.ekzaspace;

enum SceneCheck {
    WAITING, READY, FAILED;

    // Only the top document is queried. Older builds have a canvas but no marker.
    static final String PROBE = "(() => {"
            + "const d = document.documentElement.dataset;"
            + "if (d.ekzaScene === undefined) return document.querySelector('#app canvas') ? 'legacy' : '';"
            + "return d.ekzaScene + ':' + (d.ekzaRoom || '');"
            + "})()";

    // WebView delivers the JS result as JSON, including quotes around strings.
    static SceneCheck result(String json, String number) {
        if ("\"legacy\"".equals(json) || ("\"ready:" + number + "\"").equals(json)) return READY;
        if ("\"error:\"".equals(json) || ("\"error:" + number + "\"").equals(json)) return FAILED;
        return WAITING;
    }
}
