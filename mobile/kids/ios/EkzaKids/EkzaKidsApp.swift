import SwiftUI
import UniformTypeIdentifiers
import WebKit

@main
struct EkzaKidsApp: App {
    var body: some Scene {
        WindowGroup {
            Lessons()
                .background(LinearGradient(
                    colors: [Color(red: 0.54, green: 0.85, blue: 1), Color(red: 0.90, green: 0.90, blue: 1)],
                    startPoint: .top, endPoint: .bottom
                ).ignoresSafeArea())
                .preferredColorScheme(.light)
        }
    }
}

private struct Lessons: UIViewRepresentable {
    @Environment(\.scenePhase) private var phase

    func makeCoordinator() -> Library { Library() }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(context.coordinator, forURLScheme: Library.scheme)
        config.allowsInlineMediaPlayback = true
        config.preferences.javaScriptCanOpenWindowsAutomatically = false
        let view = WKWebView(frame: .zero, configuration: config)
        view.navigationDelegate = context.coordinator
        view.allowsLinkPreview = false
        view.isOpaque = false
        view.backgroundColor = .clear
        view.scrollView.contentInsetAdjustmentBehavior = .never
        view.scrollView.bounces = false
        context.coordinator.midi.attach(to: view)
        context.coordinator.start(view)
        return view
    }

    func updateUIView(_ view: WKWebView, context: Context) {
        context.coordinator.midi.setActive(phase == .active)
        view.setAllMediaPlaybackSuspended(phase != .active, completionHandler: nil)
    }

    static func dismantleUIView(_ view: WKWebView, coordinator: Library) {
        coordinator.midi.detach()
    }
}

private final class Library: NSObject, WKURLSchemeHandler, WKNavigationDelegate {
    static let scheme = "ekzakids"
    static let home = URL(string: "ekzakids://app/index.html")!
    let midi = MIDIWebBridge(document: Library.home)
    private let root = Bundle.main.resourceURL!.appendingPathComponent("www", isDirectory: true)

    func start(_ view: WKWebView) {
        // The entire library runs offline. The navigation delegate also rejects external
        // links, popups and attempts to open another app. Rules cover subresource loads.
        let rules = #"[{"trigger":{"url-filter":"^https?://"},"action":{"type":"block"}},{"trigger":{"url-filter":"^wss?://"},"action":{"type":"block"}}]"#
        WKContentRuleListStore.default().compileContentRuleList(
            forIdentifier: "OfflineOnly", encodedContentRuleList: rules
        ) { [weak view] list, _ in
            guard let view, let list else { return }
            view.configuration.userContentController.add(list)
            view.load(URLRequest(url: Self.home))
        }
    }

    func webView(_ view: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let frame = action.targetFrame, let url = action.request.url else {
            decisionHandler(.cancel)
            return
        }
        let allowed = frame.isMainFrame
            ? url.absoluteString.prefix { $0 != "#" } == Self.home.absoluteString
            : ["about:blank", "about:srcdoc"].contains(url.absoluteString)
        decisionHandler(allowed && !action.shouldPerformDownload ? .allow : .cancel)
    }

    func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
        midi.reset()
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        midi.reset()
        webView.load(URLRequest(url: Self.home))
    }

    func webView(_ view: WKWebView, start task: WKURLSchemeTask) {
        guard task.request.httpMethod == "GET", let url = task.request.url,
              url.scheme == Self.scheme, url.host == "app",
              url.user == nil, url.password == nil, url.port == nil,
              !url.pathComponents.contains("..") else {
            task.didFailWithError(URLError(.unsupportedURL))
            return
        }
        let file = root.appendingPathComponent(url.path).standardizedFileURL
        guard file.path.hasPrefix(root.path + "/"),
              let data = try? Data(contentsOf: file, options: .mappedIfSafe) else {
            task.didFailWithError(URLError(.fileDoesNotExist))
            return
        }
        let type = UTType(filenameExtension: file.pathExtension)?.preferredMIMEType
        let response = URLResponse(url: url, mimeType: type, expectedContentLength: data.count,
                                   textEncodingName: nil)
        task.didReceive(response)
        task.didReceive(data)
        task.didFinish()
    }

    func webView(_ view: WKWebView, stop task: WKURLSchemeTask) {
        // Local reads and delivery finish synchronously in start.
    }
}
