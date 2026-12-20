import SwiftUI
import WebKit

@main
struct EkzaSpaceApp: App {
    var body: some Scene {
        WindowGroup { World().preferredColorScheme(.dark) }
    }
}

private struct World: View {
    @StateObject private var browser = Browser()
    @State private var choosingRoom = false
    @State private var room = ""

    var body: some View {
        VStack(spacing: 0) {
            ZStack {
                WorldView(browser: browser)
                if browser.failed {
                    VStack(spacing: 16) {
                        Image(systemName: "globe").font(.largeTitle)
                        Text("Couldn’t open Ekza Space").font(.headline)
                        Button("Try again", action: browser.retry).buttonStyle(.borderedProminent)
                    }.frame(maxWidth: .infinity, maxHeight: .infinity).background(.black)
                } else if browser.loading {
                    ProgressView("Opening Ekza Space…").padding(24).background(.regularMaterial, in: RoundedRectangle(cornerRadius: 20))
                }
            }
            HStack {
                Button { browser.web.goBack() } label: {
                    Image(systemName: "chevron.backward").frame(width: 48, height: 44)
                }.disabled(!browser.canGoBack).accessibilityLabel("Back")
                Spacer()
                Menu {
                    Button("Go to space…", systemImage: "number") {
                        room = ""
                        choosingRoom = true
                    }
                    Button("Home", systemImage: "house") { browser.open(SpaceLink.home) }
                    Button("Reload", systemImage: "arrow.clockwise", action: browser.retry)
                } label: {
                    Label(browser.title, systemImage: "cube").font(.headline).frame(height: 44)
                }
                Spacer()
                if let link = browser.link {
                    ShareLink(item: link) {
                        Image(systemName: "square.and.arrow.up").frame(width: 48, height: 44)
                    }.accessibilityLabel("Share space")
                } else {
                    Color.clear.frame(width: 48, height: 44)
                }
            }.padding(.horizontal, 8).tint(.white).background(Color(red: 0.07, green: 0.06, blue: 0.15))
        }
        .alert("Go to space", isPresented: $choosingRoom) {
            TextField("Space number", text: $room).keyboardType(.numberPad)
            Button("Join") {
                if let url = SpaceLink.room(room) { browser.open(url) }
            }.disabled(SpaceLink.room(room) == nil)
            Button("Cancel", role: .cancel) {}
        } message: { Text("Enter a number from 1 to 9999999.") }
    }
}

private struct WorldView: UIViewRepresentable {
    let browser: Browser
    func makeUIView(context: Context) -> WKWebView { browser.web }
    func updateUIView(_ webView: WKWebView, context: Context) {}
}

@MainActor
private final class Browser: NSObject, ObservableObject, WKNavigationDelegate, WKUIDelegate {
    let web: WKWebView
    @Published var loading = true
    @Published var failed = false
    @Published var canGoBack = false
    @Published var link: URL?
    private var destination = SpaceLink.home
    private var observations: [NSKeyValueObservation] = []

    var title: String {
        guard let link, link.path.hasPrefix("/space/") else { return "Ekza Space" }
        return "Space " + link.lastPathComponent
    }

    override init() {
        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        web = WKWebView(frame: .zero, configuration: config)
        super.init()
        web.navigationDelegate = self
        web.uiDelegate = self
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.scrollView.bounces = false
        web.isOpaque = false
        web.backgroundColor = .black
        observations = [
            web.observe(\.url) { [weak self] view, _ in
                Task { @MainActor in self?.link = SpaceLink.shareable(view.url) }
            },
            web.observe(\.canGoBack) { [weak self] view, _ in
                Task { @MainActor in self?.canGoBack = view.canGoBack }
            }
        ]
        open(SpaceLink.home)
    }

    func open(_ url: URL) {
        guard SpaceLink.trusted(url) else { return }
        destination = url
        failed = false
        loading = true
        web.load(URLRequest(url: url, timeoutInterval: 35))
    }

    func retry() { open(failed ? destination : web.url ?? destination) }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if action.targetFrame?.isMainFrame == false { return decisionHandler(.allow) }
        guard let url = action.request.url else { return decisionHandler(.cancel) }
        if SpaceLink.trusted(url) {
            destination = url
            return decisionHandler(.allow)
        }
        if action.navigationType == .linkActivated || action.targetFrame == nil,
           url.scheme == "https", url.host != nil {
            UIApplication.shared.open(url)
        }
        decisionHandler(.cancel)
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = action.request.url, SpaceLink.trusted(url) { open(url) }
        return nil
    }

    func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse,
                 decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        if response.isForMainFrame, let http = response.response as? HTTPURLResponse,
           http.statusCode >= 400 {
            failed = true
            return decisionHandler(.cancel)
        }
        decisionHandler(.allow)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        loading = false
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        if (error as NSError).code != NSURLErrorCancelled { failed = true }
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        if (error as NSError).code != NSURLErrorCancelled { failed = true }
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        destination = link ?? SpaceLink.home
        failed = true
    }
}
