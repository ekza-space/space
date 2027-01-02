package com.wotori.midikeys;

/**
 * One decoder per MIDI 1.0 byte stream. Retain running status and unfinished
 * messages across Android packets, never across ports or reconnects.
 */
final class Midi1 {
    interface Listener {
        void note(boolean pressed, int channel, int key, int velocity);
        void sustain(int channel, int value);
        void reset();
    }

    private final Listener listener;
    private int status;
    private int first = -1;

    Midi1(Listener listener) { this.listener = listener; }

    synchronized void flush() {
        status = 0;
        first = -1;
        listener.reset();
    }

    synchronized void receive(byte[] packet, int offset, int count) {
        for (int i = offset; i < offset + count; i++) {
            int b = packet[i] & 255;
            if (b == 0xff) {
                flush();
            } else if (b >= 0xf8) {
                // Clock, active sensing and other real-time bytes may interrupt any message.
                continue;
            } else if (b >= 0x80) {
                // System common and SysEx cancel running status.
                status = b < 0xf0 ? b : 0;
                first = -1;
            } else if (status != 0) {
                int command = status & 0xf0;
                if (command == 0xc0 || command == 0xd0) continue; // One-byte messages.
                if (first < 0) {
                    first = b;
                    continue;
                }
                int channel = status & 15;
                if (command == 0x80 || command == 0x90) {
                    listener.note(command == 0x90 && b != 0, channel, first, b);
                } else if (command == 0xb0) {
                    if (first == 64) listener.sustain(channel, b);
                    if (first == 120 || first == 123) listener.reset();
                }
                first = -1;
            }
        }
    }
}
