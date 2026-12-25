import SwiftUI
import WebKit

@main
struct EkzaSpaceApp: App {
    var body: some Scene {
        WindowGroup { World().preferredColorScheme(.dark) }
    }
}

private struct World: View {
    @Environment(\.scenePhase) private var phase
    @Environment(\.verticalSizeClass) private var heightClass
    @StateObject private var browser = Browser()
    @State private var choosingRoom = false
    @State private var room = ""

    // The iPhone-only target uses compact height in landscape. Keep the
    // same WKWebView mounted across rotations, including with a keyboard up.
    private var portrait: Bool { heightClass != .compact }

    @ViewBuilder private var roomActions: some View {
        Button("Go to space…", systemImage: "number") {
            room = ""
            choosingRoom = true
        }
        Button("Home", systemImage: "house") { browser.open(SpaceLink.home) }
        Button("Reload", systemImage: "arrow.clockwise", action: browser.retry)
    }

    private var roomMenu: some View {
        Menu {
            Section(browser.title) {
                Button("Back", systemImage: "chevron.backward") { browser.web.goBack() }
                    .disabled(!browser.canGoBack)
                roomActions
                if let link = browser.link {
                    ShareLink(item: link) { Label("Share space", systemImage: "square.and.arrow.up") }
                }
            }
        } label: {
            Image(systemName: "ellipsis")
                .rotationEffect(.degrees(90))
                .foregroundStyle(.white)
                .frame(width: 26, height: 48)
                .background(Color(red: 0.04, green: 0.11, blue: 0.18).opacity(0.78), in: Capsule())
                .frame(width: 44, height: 48, alignment: .trailing)
                .contentShape(Rectangle())
        }
        .accessibilityLabel("Room actions")
    }

    var body: some View {
        VStack(spacing: 0) {
            ZStack {
                WorldView(browser: browser)
                    .ignoresSafeArea(.container, edges: portrait ? .all : [])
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
            .overlay {
                if portrait {
                    GeometryReader { bounds in
                        roomMenu.position(x: bounds.size.width - 26, y: bounds.size.height * 0.27)
                    }
                }
            }
            if !portrait { toolbar }
        }
        .statusBarHidden(portrait)
        .persistentSystemOverlays(portrait ? .hidden : .automatic)
        .onOpenURL { url in
            guard let destination = SpaceLink.invitation(url) else { return }
            choosingRoom = false
            browser.open(destination)
        }
        .onChange(of: phase) { browser.setActive($0 == .active) }
        .alert("Go to space", isPresented: $choosingRoom) {
            TextField("Number or invitation link", text: $room)
                .keyboardType(.URL).textInputAutocapitalization(.never).autocorrectionDisabled()
            Button("Join") {
                if let url = SpaceLink.destination(room) { browser.open(url) }
            }.disabled(SpaceLink.destination(room) == nil)
            Button("Cancel", role: .cancel) {}
        } message: { Text("Enter a space number or paste a link from \(SpaceLink.host).") }
    }

    private var toolbar: some View {
        HStack {
            Button { browser.web.goBack() } label: {
                Image(systemName: "chevron.backward").frame(width: 48, height: 44)
            }.disabled(!browser.canGoBack).accessibilityLabel("Back")
            Spacer()
            Menu {
                roomActions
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
    private var recovery: URL {
        SpaceLink.restored(UserDefaults.standard.string(forKey: SpaceLink.storageKey))
    }
    private var active = true
    private var pagePending = false
    private var attempt = 0
    private var timeout: Task<Void, Never>?
    private var poll: Task<Void, Never>?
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
            web.observe(\.url) { [weak self] _, _ in
                Task { @MainActor in self?.routeChanged() }
            },
            web.observe(\.canGoBack) { [weak self] view, _ in
                Task { @MainActor in self?.canGoBack = view.canGoBack }
            }
        ]
        open(recovery)
    }

    func open(_ url: URL) {
        guard SpaceLink.trusted(url) else { return }
        beginNavigation()
        web.load(URLRequest(url: url, timeoutInterval: 35))
    }

    func retry() { open(failed ? recovery : link ?? recovery) }

    func setActive(_ value: Bool) {
        active = value
        if !active { cancelCheck() }
        else if !failed { watch() }
    }

    private func beginNavigation() {
        failed = false
        pagePending = true
        loading = true
        watch()
    }

    private func routeChanged() {
        // History API transitions do not trigger didFinish.
        let next = SpaceLink.shareable(web.url)
        guard link != next else { return }
        link = next
        if !pagePending && !failed { watch() }
    }

    private func cancelCheck() {
        attempt += 1
        timeout?.cancel()
        poll?.cancel()
    }

    private func fail() {
        cancelCheck()
        loading = false
        failed = true
    }

    private func watch() {
        cancelCheck()
        guard active else { return }
        let current = attempt
        // Independent of JS completion so a hung renderer still exposes Retry.
        timeout = Task { [weak self] in
            try? await Task.sleep(nanoseconds: 35_000_000_000)
            guard !Task.isCancelled, let self, self.attempt == current else { return }
            self.fail()
        }
        guard !pagePending else { return }
        guard let number = SpaceLink.roomNumber(web.url) else {
            cancelCheck()
            loading = false
            return
        }
        checkScene(number, current)
    }

    private func checkScene(_ number: String, _ current: Int) {
        web.evaluateJavaScript(SceneCheck.probe) { [weak self] value, _ in
            guard let self, self.attempt == current, SpaceLink.roomNumber(self.web.url) == number else { return }
            switch SceneCheck.result(value as? String, for: number) {
            case .ready:
                self.cancelCheck()
                self.loading = false
                UserDefaults.standard.set(number, forKey: SpaceLink.storageKey)
            case .failed:
                self.fail()
            case .waiting:
                self.loading = true
                self.poll = Task { [weak self] in
                    try? await Task.sleep(nanoseconds: 300_000_000)
                    guard !Task.isCancelled, let self, self.attempt == current else { return }
                    self.checkScene(number, current)
                }
            }
        }
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if action.targetFrame?.isMainFrame == false { return decisionHandler(.allow) }
        guard let url = action.request.url else { return decisionHandler(.cancel) }
        if SpaceLink.trusted(url) {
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
            fail()
            return decisionHandler(.cancel)
        }
        decisionHandler(.allow)
    }

    func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
        beginNavigation()
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        guard !failed else { return }
        pagePending = false
        link = SpaceLink.shareable(web.url)
        watch()
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        if (error as NSError).code != NSURLErrorCancelled { fail() }
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        if (error as NSError).code != NSURLErrorCancelled { fail() }
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        fail()
    }
}
