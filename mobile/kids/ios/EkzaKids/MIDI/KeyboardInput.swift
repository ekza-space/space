import CoreMIDI
import Foundation

// Public to the host app only. No endpoint names or persistent IDs leave CoreMIDI.
enum KeyboardEvent: Equatable {
    case key(down: Bool, number: UInt8, velocity: UInt8, channel: UInt8, source: Int)
    case sustain(value: UInt8, channel: UInt8, source: Int)
    case reset
    case status(Int)
    case error

    // Request MIDI 1.0 at the port, so CoreMIDI handles packet boundaries,
    // running status and conversion from newer devices. Never retain the list.
    static func read(_ list: UnsafePointer<MIDIEventList>, source: Int) -> [Self] {
        var batch = (id: source, events: [Self]())
        withUnsafeMutablePointer(to: &batch) { storage in
            MIDIEventListForEachEvent(list, { raw, _, message in
                guard let raw, message.type == .channelVoice1 else { return }
                let context = raw.assumingMemoryBound(to: (id: Int, events: [KeyboardEvent]).self)
                let voice = message.channelVoice1
                guard voice.channel < 16 else { return }
                switch voice.status {
                case .noteOn, .noteOff:
                    let note = voice.note
                    guard note.number < 128, note.velocity < 128 else { return }
                    context.pointee.events.append(.key(
                        down: voice.status == .noteOn && note.velocity > 0,
                        number: note.number, velocity: note.velocity,
                        channel: voice.channel, source: context.pointee.id
                    ))
                case .controlChange:
                    let cc = voice.controlChange
                    if cc.index == 64 && cc.data < 128 {
                        context.pointee.events.append(.sustain(
                            value: cc.data, channel: voice.channel, source: context.pointee.id
                        ))
                    } else if cc.index == 120 || cc.index == 123 {
                        context.pointee.events.append(.reset)
                    }
                default: break
                }
            }, storage)
        }
        return batch.events
    }
}

@MainActor
final class KeyboardInput {
    var receive: ([KeyboardEvent]) -> Void = { _ in }
    // Keep a process-wide client. Disposing the last client can stop the MIDI
    // server and make the next connection fail. Ports are scoped to active views.
    private static var client: MIDIClientRef = 0
    private static let listeners = NSHashTable<KeyboardInput>.weakObjects()

    private var port: MIDIPortRef = 0
    private var connections = [MIDIEndpointRef: Int]()
    private var nextID = 1

    func start() {
        if port == 0 {
            guard Self.client != 0 || MIDIClientCreateWithBlock(
                "Piano" as CFString, &Self.client, Self.notify
            ) == noErr, MIDIInputPortCreateWithProtocol(
                Self.client, "Keys" as CFString, ._1_0, &port, Self.reader(for: self)
            ) == noErr else {
                stop()
                receive([.error])
                return
            }
            Self.listeners.add(self)
        }
        refresh(force: true)
    }

    func stop() {
        Self.listeners.remove(self)
        if port != 0 { MIDIPortDispose(port) }
        port = 0
        connections.removeAll()
        receive([.reset])
    }

    deinit {
        if port != 0 { MIDIPortDispose(port) }
    }

    private func refresh(force: Bool) {
        guard port != 0 else { return }
        let network = MIDINetworkSession.default().sourceEndpoint()
        let live = Set((0..<MIDIGetNumberOfSources()).map(MIDIGetSource).filter {
            $0 != network && Self.isHardware($0)
        })
        let removed = connections.keys.filter { !live.contains($0) }
        for source in removed {
            MIDIPortDisconnectSource(port, source)
            connections.removeValue(forKey: source)
        }
        let prior = connections.count
        for source in live where connections[source] == nil {
            // Opaque counter, not a dereferenceable address. Never reuse it
            // when a device reappears while old callbacks are still queued.
            let cookie = UnsafeMutableRawPointer(bitPattern: nextID)
            if MIDIPortConnectSource(port, source, cookie) == noErr {
                connections[source] = nextID
                nextID += 1
            }
        }
        if force || !removed.isEmpty || connections.count != prior {
            var events: [KeyboardEvent] = removed.isEmpty ? [] : [.reset]
            events.append(connections.isEmpty && !live.isEmpty ? .error : .status(connections.count))
            receive(events)
        }
    }

    private static func isHardware(_ endpoint: MIDIEndpointRef) -> Bool {
        var entity: MIDIEntityRef = 0
        var device: MIDIDeviceRef = 0
        guard endpoint != 0, MIDIEndpointGetEntity(endpoint, &entity) == noErr, entity != 0,
              MIDIEntityGetDevice(entity, &device) == noErr, device != 0 else { return false }
        for object in [endpoint, entity, device] {
            var offline: Int32 = 0
            if MIDIObjectGetIntegerProperty(object, kMIDIPropertyOffline, &offline) == noErr,
               offline != 0 { return false }
        }
        return true
    }

    // CoreMIDI may invoke both blocks off the UI thread.
    private nonisolated static func notify(_ notification: UnsafePointer<MIDINotification>) {
        let kind = notification.pointee.messageID
        switch kind {
        case .msgObjectAdded, .msgObjectRemoved, .msgSetupChanged, .msgPropertyChanged, .msgIOError:
            DispatchQueue.main.async {
                for input in listeners.allObjects {
                    if kind == .msgIOError { input.receive([.reset]) }
                    input.refresh(force: kind == .msgIOError)
                }
            }
        default: break
        }
    }

    private nonisolated static func reader(for input: KeyboardInput) -> MIDIReceiveBlock {
        { [weak input] list, context in
            guard let context else { return }
            let source = Int(bitPattern: context)
            let events = KeyboardEvent.read(list, source: source)
            guard !events.isEmpty else { return }
            DispatchQueue.main.async { [weak input] in
                guard let input, input.connections.values.contains(source) else { return }
                input.receive(events)
                if events.contains(.reset) { input.receive([.status(input.connections.count)]) }
            }
        }
    }
}
