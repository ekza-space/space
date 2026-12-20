package com.wotori.ekzaspace;

import java.net.URI;

final class SpaceLink {
    private static final String ORIGIN = "https://space.ekza.io";
    static final String HOME = ORIGIN + "/space/1";

    static boolean trusted(String value) {
        if (value == null) return false;
        try {
            URI url = URI.create(value);
            return "https".equalsIgnoreCase(url.getScheme())
                    && ("space.ekza.io".equalsIgnoreCase(url.getRawAuthority())
                    || "space.ekza.io:443".equalsIgnoreCase(url.getRawAuthority()));
        } catch (IllegalArgumentException e) {
            return false;
        }
    }

    static String room(String number) {
        return number.matches("[1-9][0-9]{0,6}") ? ORIGIN + "/space/" + number : null;
    }

    static String shareable(String value) {
        if (!trusted(value)) return null;
        String path = URI.create(value).getRawPath();
        if (path.startsWith("/space/")) return room(path.substring(7));
        return path.matches("/(cosmos|cube|demo2?)") ? ORIGIN + path : null;
    }
}
