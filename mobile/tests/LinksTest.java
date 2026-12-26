package com.wotori.ekzaspace;

import java.io.*;
import java.util.Objects;

class LinksTest {
    public static void main(String[] args) throws IOException {
        String host = "space-test.example.org";
        SpaceLink links = new SpaceLink(false, host);
        for (LocalWorld world : LocalWorld.values()) {
            assert LocalWorld.from(world.url()) == world;
            assert LocalWorld.permits(world.url());
            assert !links.trusted(world.url()) && links.shareable(world.url()) == null;
        }
        assert LocalWorld.permits(LocalWorld.FILE) && LocalWorld.permits(LocalWorld.HOME);
        assert LocalWorld.from(LocalWorld.FILE + "#radar") == LocalWorld.MATH;
        assert !LocalWorld.permits(LocalWorld.FILE + "#radar2");
        assert LocalWorld.from(LocalWorld.FILE + "#duel") == LocalWorld.MATH;
        assert !LocalWorld.permits(LocalWorld.FILE + "#duel2");
        assert !LocalWorld.permits(LocalWorld.FILE + "?test=1");
        assert !LocalWorld.permits(LocalWorld.FILE + "#untrusted");
        assert !LocalWorld.permits(links.home);
        BufferedReader input = new BufferedReader(new InputStreamReader(System.in));
        String row;
        while ((row = input.readLine()) != null) {
            String[] fields = row.split("\t");
            String expected = fields[2].equals("-") ? null : "https://space.ekza.io" + fields[2];
            String invitation = fields.length == 4 ? "https://space.ekza.io" + fields[3]
                    : fields[2].startsWith("/space/") ? expected : null;
            assert Objects.equals(links.invitation(fields[0]), invitation) : row;
            assert Objects.equals(links.destination("  " + fields[0] + "  "), invitation) : row;
            if (links.trusted(fields[0]) != fields[1].equals("yes")
                    || !Objects.equals(links.shareable(fields[0]), expected)) {
                throw new AssertionError(row);
            }
        }

        SpaceLink debug = new SpaceLink(true, host);
        assert debug.home.equals("https://" + host + "/space/1");
        assert debug.trusted(debug.home);
        assert debug.room("42").equals(debug.invitation("https://" + host + "/s/42?ticket=x"));
        assert debug.invitation(links.home) == null;
        assert links.room("42").equals(links.destination(" 42 "));
        for (String value : new String[]{"01", "0", "42?token=test", "https://space.ekza.io/s/1/../2", "s/2", "/space/3"}) {
            assert links.destination(value) == null : value;
        }
        assert !debug.trusted(links.home);
        assert !links.trusted(debug.home);
        assert !links.storageKey.equals(debug.storageKey);
        assert links.home.equals(new SpaceLink(true, "").home);
        assert links.home.equals(new SpaceLink(true, null).home);
        for (String value : new String[]{"https://" + host, host + "/x", host + ":444", "*." + host,
                "a@" + host, host + "?private", "example..org", "host", "-test.example.org"}) {
            try {
                new SpaceLink(true, value);
                throw new AssertionError(value);
            } catch (IllegalArgumentException expected) {}
        }

        String id = links.roomNumber("https://space.ekza.io/space/42?secret=abc#x");
        assert "42".equals(id) && links.restored(id).equals("https://space.ekza.io/space/42");
        assert links.roomNumber("https://example.org/space/42") == null;
        assert links.roomNumber("https://space.ekza.io/cube") == null;
        for (String value : new String[]{"", "01", "12345678", "-1", "42?secret=abc", links.room("42")}) {
            assert links.restored(value).equals(links.home);
        }
        assert SceneCheck.result("\"legacy\"", "42") == SceneCheck.READY;
        assert SceneCheck.result("\"ready:42\"", "42") == SceneCheck.READY;
        assert SceneCheck.result("\"error:42\"", "42") == SceneCheck.FAILED;
        for (String marker : new String[]{null, "", "loading:42", "ready:41", "error:41", "ready:", "unexpected"}) {
            assert SceneCheck.result("\"" + marker + "\"", "42") == SceneCheck.WAITING;
        }
    }
}
