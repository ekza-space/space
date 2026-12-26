package com.wotori.ekzaspace;

// A reserved WebView origin served only by the installed app. It is never a
// trusted online host, a share target, or a destination for an incoming intent.
enum LocalWorld {
    CHESS("chess"),
    PIANO("piano"),
    MATH("academy");

    static final String FILE = "https://appassets.androidplatform.net/offline/worlds.html";
    static final String HOME = FILE + "#home";
    static final String LAST = "lastLocalWorld";
    final String id;
    LocalWorld(String id) {
        this.id = id;
    }
    String url() { return FILE + "#" + id; }
    static LocalWorld from(String url) {
        if ((FILE + "#museum").equals(url)) return CHESS;
        if ((FILE + "#radar").equals(url) || (FILE + "#duel").equals(url)) return MATH;
        for (LocalWorld world : values()) if (world.url().equals(url)) return world;
        return null;
    }
    static boolean permits(String url) {
        return FILE.equals(url) || HOME.equals(url) || from(url) != null;
    }
}
