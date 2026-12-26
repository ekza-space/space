package com.wotori.ekzaspace;

// A reserved WebView origin served only by the installed app. It is never a
// trusted online host, a share target, or a destination for an incoming intent.
enum LocalWorld {
    CHESS("chess", "Шахматы", "5 задач · игра вдвоём"),
    PIANO("piano", "Рояль", "15 инвенций Баха"),
    MATH("academy", "Лекторий", "Матанализ и игра «Перехват»");

    static final String FILE = "https://appassets.androidplatform.net/offline/worlds.html";
    static final String HOME = FILE + "#home";
    static final String LAST = "lastLocalWorld";
    final String id, title, detail;
    LocalWorld(String id, String title, String detail) {
        this.id = id;
        this.title = title;
        this.detail = detail;
    }
    String url() { return FILE + "#" + id; }
    static LocalWorld from(String url) {
        if ((FILE + "#radar").equals(url) || (FILE + "#duel").equals(url)) return MATH;
        for (LocalWorld world : values()) if (world.url().equals(url)) return world;
        return null;
    }
    static boolean permits(String url) {
        return FILE.equals(url) || HOME.equals(url) || from(url) != null;
    }
}
