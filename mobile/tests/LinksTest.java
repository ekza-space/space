package com.wotori.ekzaspace;

import java.io.*;
import java.util.Objects;

class LinksTest {
    public static void main(String[] args) throws IOException {
        BufferedReader input = new BufferedReader(new InputStreamReader(System.in));
        String row;
        while ((row = input.readLine()) != null) {
            String[] fields = row.split("\t");
            String expected = fields[2].equals("-") ? null : "https://space.ekza.io" + fields[2];
            if (SpaceLink.trusted(fields[0]) != fields[1].equals("yes")
                    || !Objects.equals(SpaceLink.shareable(fields[0]), expected)) {
                throw new AssertionError(row);
            }
        }
    }
}
