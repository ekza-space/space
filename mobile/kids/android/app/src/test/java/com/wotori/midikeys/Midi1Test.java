package com.wotori.midikeys;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

import org.junit.Test;

/** Byte-level input tests. Run on a JVM with :app:testDebugUnitTest. */
public final class Midi1Test implements Midi1.Listener {
    private final List<String> events = new ArrayList<>();
    private final Midi1 stream = new Midi1(this);

    @Override public void note(boolean pressed, int channel, int key, int velocity) {
        events.add((pressed ? "on" : "off") + "/" + channel + "/" + key + "/" + velocity);
    }

    @Override public void sustain(int channel, int value) {
        events.add("pedal/" + channel + "/" + value);
    }

    @Override public void reset() { events.add("reset"); }

    private static void send(Midi1 decoder, int... data) {
        // The host may deliver a slice of a buffer that is reused for other packets.
        byte[] bytes = new byte[data.length + 2];
        bytes[0] = (byte) 0xff;
        bytes[bytes.length - 1] = (byte) 0xff;
        for (int i = 0; i < data.length; i++) bytes[i + 1] = (byte) data[i];
        decoder.receive(bytes, 1, data.length);
    }

    @Test public void decodesChordsAndBothKindsOfNoteReleaseAcrossFragments() {
        send(stream, 0x9f, 60);
        send(stream, 0xf8, 30, 66, 0xfe, 127, 60, 0, 0x8f);
        send(stream, 66, 49);
        assertEquals(Arrays.asList("on/15/60/30", "on/15/66/127", "off/15/60/0", "off/15/66/49"), events);
    }

    @Test public void skipsSystemDataAndCancelsPartialEventsOnNewStatus() {
        send(stream, 0x90, 60, 0xf0, 71, 72, 0xf7, 51, 12, 0x90, 42, 0xf2, 67, 8);
        send(stream, 0xc3, 12, 5, 0xd0, 120, 0xe2, 60, 50, 0xa0, 21, 80);
        assertTrue(events.isEmpty());
        send(stream, 0x95, 31, 0x94, 58, 21);
        assertEquals(Arrays.asList("on/4/58/21"), events);
    }

    @Test public void separatesPortsAndForgetsIncompleteMessagesOnFlush() {
        Midi1 other = new Midi1(this);
        send(stream, 0x90, 65);
        send(other, 50, 0x91, 61);
        send(stream, 33);
        send(other, 25);
        send(stream, 72);
        stream.flush();
        send(stream, 100, 79, 10);
        assertEquals(Arrays.asList("on/0/65/33", "on/1/61/25", "reset"), events);
    }

    @Test public void handlesSustainAllNotesOffAndSystemReset() {
        send(stream, 0xb8, 64, 127, 1, 25, 64, 0, 123, 0, 120, 0);
        send(stream, 0x92, 75, 0xff, 120, 65, 75);
        assertEquals(Arrays.asList("pedal/8/127", "pedal/8/0", "reset", "reset", "reset"), events);
    }
}
