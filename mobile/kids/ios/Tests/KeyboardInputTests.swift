// From ios/, on macOS 12+:
// xcrun swiftc EkzaKids/MIDI/*.swift Tests/KeyboardInputTests.swift -o /tmp/test-keys && /tmp/test-keys
import CoreMIDI
import Foundation

@main
struct KeyboardInputTests {
    static func main() {
        let list = UnsafeMutablePointer<MIDIEventList>.allocate(capacity: 1)
        defer { list.deallocate() }
        var packet = MIDIEventListInit(list, ._1_0)
        func add(_ timestamp: UInt64, _ words: [UInt32]) {
            packet = MIDIEventListAdd(list, MemoryLayout<MIDIEventList>.size, packet, timestamp,
                                      words.count, words)
        }

        // Two keys at once, an unrelated knob, a pedal, zero-velocity note-on,
        // ordinary release, and both forms of panic on different MIDI channels.
        add(1, [MIDI1UPNoteOn(0, 0, 60, 127), MIDI1UPNoteOn(0, 15, 75, 4)])
        add(2, [MIDI1UPControlChange(0, 0, 7, 45), MIDI1UPControlChange(0, 0, 64, 127)])
        add(3, [MIDI1UPNoteOn(0, 0, 60, 0), MIDI1UPNoteOff(0, 15, 75, 12)])
        add(4, [MIDI1UPControlChange(0, 0, 64, 0), MIDI1UPChannelPressure(0, 0, 55)])
        add(5, [MIDI1UPControlChange(0, 1, 120, 0), MIDI1UPControlChange(0, 0, 123, 0)])

        let events = KeyboardEvent.read(list, source: 2)
        precondition(events == [
            .key(down: true, number: 60, velocity: 127, channel: 0, source: 2),
            .key(down: true, number: 75, velocity: 4, channel: 15, source: 2),
            .sustain(value: 127, channel: 0, source: 2),
            .key(down: false, number: 60, velocity: 0, channel: 0, source: 2),
            .key(down: false, number: 75, velocity: 12, channel: 15, source: 2),
            .sustain(value: 0, channel: 0, source: 2),
            .reset, .reset
        ])
        precondition(events[0].detail["type"] as? String == "on")
        precondition(events[3].detail["type"] as? String == "off")
        precondition(events[2].detail["controller"] as? Int == 64)
        precondition(events[1].detail["channel"] as? Int == 15)
        precondition(KeyboardEvent.read(list, source: 3)[0].detail["source"] as? String == "ios-3")
        precondition(JSONSerialization.isValidJSONObject((events + [.status(1), .error]).map(\.detail)))
        print("PASS CoreMIDI packet order, key release, channel, velocity, sustain, reset and bridge payloads")
    }
}
