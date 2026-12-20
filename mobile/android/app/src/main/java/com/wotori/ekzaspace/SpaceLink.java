package com.wotori.ekzaspace;

import java.net.URI;
import java.util.Locale;

final class SpaceLink {
    final String home;
    final String storageKey;
    private final String host;
    private final String origin;

    SpaceLink(boolean debug, String configuredHost) {
        if (debug && configuredHost != null && !configuredHost.isEmpty()) {
            if (configuredHost.length() > 253 || !configuredHost.matches(
                    "(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\\.)+[a-zA-Z]{2,63}")) {
                throw new IllegalArgumentException("EKZA_TEST_HOST must be a single DNS hostname");
            }
            host = configuredHost.toLowerCase(Locale.ROOT);
        } else {
            host = "space.ekza.io";
        }
        origin = "https://" + host;
        home = origin + "/space/1";
        storageKey = "lastRoom." + host;
    }

    boolean trusted(String value) {
        if (value == null) return false;
        try {
            URI url = URI.create(value);
            return "https".equalsIgnoreCase(url.getScheme())
                    && (host.equalsIgnoreCase(url.getRawAuthority())
                    || (host + ":443").equalsIgnoreCase(url.getRawAuthority()));
        } catch (IllegalArgumentException e) {
            return false;
        }
    }

    String room(String number) {
        return number != null && number.matches("[1-9][0-9]{0,6}") ? origin + "/space/" + number : null;
    }

    // Never navigate to the raw data received from an external intent.
    String invitation(String value) {
        if (!trusted(value)) return null;
        String path = URI.create(value).getRawPath();
        if (path.startsWith("/space/")) return room(path.substring(7));
        if (path.startsWith("/s/")) return room(path.substring(3));
        return null;
    }

    String destination(String input) {
        String value = input.trim();
        if (value.length() > 4096) return null;
        String direct = room(value);
        return direct != null ? direct : invitation(value);
    }

    String restored(String number) {
        String result = room(number);
        return result == null ? home : result;
    }

    String roomNumber(String value) {
        if (!trusted(value)) return null;
        String path = URI.create(value).getRawPath();
        if (!path.startsWith("/space/")) return null;
        String number = path.substring(7);
        return room(number) == null ? null : number;
    }

    String shareable(String value) {
        if (!trusted(value)) return null;
        String path = URI.create(value).getRawPath();
        if (path.startsWith("/space/")) return room(path.substring(7));
        return path.matches("/(cosmos|cube|demo2?)") ? origin + path : null;
    }
}
