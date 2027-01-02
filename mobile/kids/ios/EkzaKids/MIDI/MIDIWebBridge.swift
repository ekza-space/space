import WebKit

extension KeyboardEvent {
    var detail: [String: Any] {
        switch self {
        case let .key(down, number, velocity, channel, source):
            return ["type": down ? "on" : "off", "midi": Int(number), "velocity": Int(velocity),
                    "channel": Int(channel), "source": "ios-\(source)"]
        case let .sustain(value, channel, source):
            return ["type": "cc", "controller": 64, "value": Int(value),
                    "channel": Int(channel), "source": "ios-\(source)"]
        case .reset: return ["type": "reset"]
        case .status(let count): return ["type": "status", "inputs": count]
        case .error: return ["type": "error"]
        }
    }
}

// Install once per view. A sandboxed lesson iframe can see the WebKit handler
// but only the local top-level document may request input or receive events.
@MainActor
final class MIDIWebBridge: NSObject, WKScriptMessageHandler {
    private static let name = "ekzaMidi"
    private let document: URL
    private let input = KeyboardInput()
    private weak var view: WKWebView?
    private var requested = false
    private var active = false

    init(document: URL) {
        self.document = document
    }

    func attach(to view: WKWebView) {
        self.view = view
        view.configuration.userContentController.add(self, name: Self.name)
        input.receive = { [weak self] events in self?.send(events) }
    }

    func detach() {
        reset()
        view?.configuration.userContentController.removeScriptMessageHandler(forName: Self.name)
        view = nil
    }

    func reset() {
        guard requested else { return }
        requested = false
        input.stop()
    }

    func setActive(_ active: Bool) {
        guard self.active != active else { return }
        self.active = active
        guard requested else { return }
        if active { input.start() } else { input.stop() }
    }

    private func local(_ url: URL?) -> Bool {
        guard let url else { return false }
        return url.absoluteString.prefix { $0 != "#" } == document.absoluteString
    }

    func userContentController(_ userContentController: WKUserContentController,
                               didReceive message: WKScriptMessage) {
        guard let view, message.webView === view, message.name == Self.name,
              message.frameInfo.isMainFrame, local(message.frameInfo.request.url),
              local(view.url), let command = message.body as? String else { return }
        switch command {
        case "start":
            requested = true
            if active { input.start() }
        case "stop": reset()
        default: break
        }
    }

    private func send(_ events: [KeyboardEvent]) {
        guard let view, local(view.url) else { return }
        view.callAsyncJavaScript(
            "for (const detail of events) window.dispatchEvent(new CustomEvent('ekza-midi', {detail}));",
            arguments: ["events": events.map(\.detail)], in: nil, in: .page,
            completionHandler: nil
        )
    }
}
