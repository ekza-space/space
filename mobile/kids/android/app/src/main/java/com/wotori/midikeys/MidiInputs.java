package com.wotori.midikeys;

import android.content.Context;
import android.media.midi.MidiDevice;
import android.media.midi.MidiDeviceInfo;
import android.media.midi.MidiManager;
import android.media.midi.MidiOutputPort;
import android.media.midi.MidiReceiver;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;

import java.io.Closeable;
import java.io.IOException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.Map;
import java.util.function.Consumer;

/**
 * One foreground listening session. All changes to the device set and all
 * notifications are serialized on the UI thread. No scanning or pairing.
 */
final class MidiInputs extends MidiManager.DeviceCallback implements AutoCloseable {
    private final MidiManager manager;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private final Map<Integer, Keyboard> keyboards = new HashMap<>();
    private final Consumer<String> send;
    private int sourceSerial;
    private boolean registered;
    private boolean closed;

    MidiInputs(Context context, Consumer<String> send) {
        this.manager = context.getSystemService(MidiManager.class);
        this.send = send;
    }

    @SuppressWarnings("deprecation") // Legacy MIDI byte streams on Android 8 through 12.
    void start() {
        if (manager == null) {
            closed = true;
            send.accept("{type:'error'}");
            return;
        }
        try {
            if (Build.VERSION.SDK_INT >= 33) {
                int transport = MidiManager.TRANSPORT_MIDI_BYTE_STREAM;
                manager.registerDeviceCallback(transport, ui::post, this);
                registered = true;
                for (MidiDeviceInfo info : manager.getDevicesForTransport(transport)) onDeviceAdded(info);
            } else {
                manager.registerDeviceCallback(this, ui);
                registered = true;
                for (MidiDeviceInfo info : manager.getDevices()) onDeviceAdded(info);
            }
            status();
        } catch (RuntimeException unavailable) {
            close();
            send.accept("{type:'error'}");
        }
    }

    @Override public void onDeviceAdded(MidiDeviceInfo info) {
        int type = info.getType();
        if (closed || info.getOutputPortCount() == 0 || keyboards.containsKey(info.getId())
            || (type != MidiDeviceInfo.TYPE_USB && type != MidiDeviceInfo.TYPE_BLUETOOTH)) return;
        Keyboard keyboard = new Keyboard(info.getId());
        keyboards.put(info.getId(), keyboard);
        try {
            ui.postDelayed(keyboard.timeout, 5000);
            manager.openDevice(info, keyboard::opened, ui);
        } catch (RuntimeException unavailable) {
            keyboard.close();
            keyboard.failed = true;
            status();
        }
    }

    @Override public void onDeviceRemoved(MidiDeviceInfo info) {
        Keyboard gone = keyboards.remove(info.getId());
        if (gone == null) return;
        boolean sounding = !gone.ports.isEmpty();
        gone.close();
        if (sounding) send.accept("{type:'reset'}");
        status();
    }

    boolean failed() {
        if (closed) return true;
        for (Keyboard keyboard : keyboards.values()) if (!keyboard.failed) return false;
        return !keyboards.isEmpty();
    }

    void status() {
        int count = 0;
        boolean failed = false;
        boolean pending = false;
        for (Keyboard keyboard : keyboards.values()) {
            if (!keyboard.ports.isEmpty()) count++;
            failed |= keyboard.failed;
            pending |= !keyboard.failed && keyboard.ports.isEmpty();
        }
        if (count == 0 && pending) return;
        send.accept(count == 0 && failed ? "{type:'error'}" : "{type:'status',inputs:" + count + "}");
    }

    @Override public void close() {
        closed = true;
        if (registered) {
            registered = false;
            try { manager.unregisterDeviceCallback(this); }
            catch (RuntimeException ignored) { /* MIDI service already gone. */ }
        }
        for (Keyboard keyboard : keyboards.values()) keyboard.close();
        keyboards.clear();
    }

    private static void release(Closeable handle) {
        if (handle == null) return;
        try { handle.close(); }
        catch (IOException | RuntimeException ignored) { /* Disconnected while closing. */ }
    }

    private final class Keyboard {
        final int id;
        final ArrayList<MidiOutputPort> ports = new ArrayList<>();
        MidiDevice device;
        boolean failed;

        final Runnable timeout = () -> {
            failed = true;
            status();
        };

        Keyboard(int id) { this.id = id; }

        void opened(MidiDevice result) {
            // A late open after unplug, pause, or even reuse of an Android ID
            // must not deliver bytes to the next session.
            ui.removeCallbacks(timeout);
            if (failed || keyboards.get(id) != this) {
                release(result);
                return;
            }
            device = result;
            if (device != null) {
                for (int i = 0; i < device.getInfo().getOutputPortCount(); i++) {
                    MidiOutputPort port = null;
                    try {
                        port = device.openOutputPort(i);
                        if (port == null) continue;
                        port.connect(new Reader(++sourceSerial));
                        ports.add(port);
                    } catch (RuntimeException unavailable) {
                        release(port);
                    }
                }
            }
            failed = ports.isEmpty();
            if (failed) close();
            status();
        }

        void close() {
            ui.removeCallbacks(timeout);
            for (MidiOutputPort port : ports) release(port);
            ports.clear();
            release(device);
            device = null;
        }

        // No device IDs or names leave the app. Each port gets its own anonymous
        // source and stream decoder. Only numbers enter JavaScript expressions.
        private final class Reader extends MidiReceiver implements Midi1.Listener {
            private final Midi1 stream = new Midi1(this);
            private final int serial;

            Reader(int serial) { this.serial = serial; }

            @Override public void onSend(byte[] bytes, int offset, int count, long timestamp) {
                stream.receive(bytes, offset, count);
            }

            @Override public void onFlush() { stream.flush(); }

            private void emit(String detail) {
                ui.post(() -> {
                    if (keyboards.get(id) == Keyboard.this && !ports.isEmpty()) send.accept(detail);
                });
            }

            @Override public void note(boolean pressed, int channel, int key, int velocity) {
                emit("{type:'" + (pressed ? "on" : "off") + "',channel:" + channel
                    + ",midi:" + key + ",velocity:" + velocity + ",source:'k" + serial + "'}");
            }

            @Override public void sustain(int channel, int value) {
                emit("{type:'cc',controller:64,value:" + value + ",channel:" + channel
                    + ",source:'k" + serial + "'}");
            }

            @Override public void reset() { emit("{type:'reset'}"); }
        }
    }
}
