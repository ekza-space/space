import SwiftUI
import WebKit

private struct Visit: Identifiable {
    let id = UUID()
    let destination: URL
}

// No browser or connection is created until somebody chooses a destination.
struct LocalLibrary: View {
    @State private var local: LocalWorld?
    @State private var online: Visit?
    @AppStorage("lastLocalWorld") private var last = ""

    private func home() {
        online = nil
        local = nil
    }

    var body: some View {
        Group {
            if let visit = online {
                World(initialURL: visit.destination, library: home).id(visit.id)
            } else if let local {
                InstalledWorld(world: local, leave: home) { last = $0.rawValue }
            } else {
                library
            }
        }
        .onOpenURL { url in
            guard let room = SpaceLink.invitation(url) else { return }
            local = nil
            online = Visit(destination: room)
        }
    }

    private var library: some View {
        GeometryReader { frame in
            let wide = frame.size.width > frame.size.height
            ScrollView {
                VStack(alignment: .leading, spacing: wide ? 10 : 16) {
                    HStack(spacing: 9) {
                        Image(systemName: "person.crop.circle")
                        Text("EKZA SPACE").tracking(2.4).font(.footnote.weight(.heavy))
                    }.foregroundStyle(Color.mint)
                    VStack(alignment: .leading, spacing: 4) {
                        Text("My worlds").font(wide ? .title2.bold() : .largeTitle.bold())
                        Text("Play without an internet connection").foregroundStyle(.secondary).font(.subheadline)
                    }
                    let layout = wide ? AnyLayout(HStackLayout(spacing: 12)) : AnyLayout(VStackLayout(spacing: 14))
                    layout {
                        ForEach(LocalWorld.allCases, id: \.rawValue) { world in
                            Button { local = world } label: {
                                card(world, height: wide ? 135 : max(119, min(164, frame.size.height * 0.19)))
                            }.buttonStyle(.plain)
                        }
                    }
                    Button {
                        let saved = UserDefaults.standard.string(forKey: SpaceLink.storageKey)
                        online = Visit(destination: SpaceLink.restored(saved))
                    } label: {
                        HStack(spacing: 13) {
                            Image(systemName: "globe").foregroundStyle(Color.mint).font(.title2)
                            VStack(alignment: .leading) {
                                Text("Online rooms").font(.headline)
                                Text("Internet required").font(.caption).foregroundStyle(.secondary)
                            }
                            Spacer()
                            Image(systemName: "chevron.right").foregroundStyle(.secondary)
                        }
                        .padding(.horizontal, 15).padding(.vertical, wide ? 8 : 13)
                        .background(.white.opacity(0.06), in: RoundedRectangle(cornerRadius: 18))
                    }.buttonStyle(.plain)
                }
                .padding(.horizontal, 20).padding(.vertical, wide ? 10 : 22)
                .frame(minHeight: frame.size.height)
            }
        }
        .background(LinearGradient(colors: [Color(red: 0.11, green: 0.15, blue: 0.26),
                                           Color(red: 0.034, green: 0.059, blue: 0.117)],
                                   startPoint: .topTrailing, endPoint: .bottomLeading).ignoresSafeArea())
        .foregroundStyle(.white)
    }

    private func card(_ world: LocalWorld, height: CGFloat) -> some View {
        ZStack(alignment: .leading) {
            GeometryReader { bounds in
                if let path = Bundle.main.path(forResource: world.rawValue, ofType: "jpg", inDirectory: "offline"),
                   let image = UIImage(contentsOfFile: path) {
                    Image(uiImage: image).resizable().scaledToFill()
                        .frame(width: bounds.size.width * 0.77, height: bounds.size.height)
                        .clipped().frame(maxWidth: .infinity, alignment: .trailing)
                }
            }
            LinearGradient(stops: [.init(color: Color(red: 0.09, green: 0.13, blue: 0.21), location: 0.24),
                                   .init(color: .clear, location: 0.87)], startPoint: .leading, endPoint: .trailing)
            VStack(alignment: .leading, spacing: 5) {
                if last == world.rawValue {
                    Text("CONTINUE").font(.caption2.weight(.bold)).tracking(1).foregroundStyle(Color.mint)
                }
                Text(world.title).font(.title2.bold())
                Text(world.detail).font(.subheadline)
            }.padding(.leading, 17).shadow(radius: 3)
        }.frame(maxWidth: .infinity).frame(height: height)
        .clipShape(RoundedRectangle(cornerRadius: 21))
        .overlay(RoundedRectangle(cornerRadius: 21).stroke(.white.opacity(0.14)))
    }
}

private struct InstalledWorld: View {
    let world: LocalWorld
    let leave: () -> Void
    let visited: (LocalWorld) -> Void
    @State private var failed = false

    var body: some View {
        Group {
            if !failed, let file = Bundle.main.url(forResource: "worlds", withExtension: "html", subdirectory: "offline") {
                LocalSurface(file: file, world: world, leave: leave, visited: visited,
                             failure: { failed = true }).ignoresSafeArea()
            } else {
                VStack(spacing: 16) {
                    Text("Couldn’t open the offline world")
                    Button("Back to worlds", action: leave).buttonStyle(.borderedProminent)
                }
            }
        }.statusBarHidden(true).persistentSystemOverlays(.hidden)
    }
}

// This view cannot navigate to the hosted client, open new windows or read
// sibling files. The app supplies only the name of a built-in starting world.
private struct LocalSurface: UIViewRepresentable {
    let file: URL
    let world: LocalWorld
    let leave: () -> Void
    let visited: (LocalWorld) -> Void
    let failure: () -> Void

    func makeCoordinator() -> Coordinator { Coordinator(self) }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        let start = WKUserScript(source: "location.replace('#\(world.rawValue)')",
                                 injectionTime: .atDocumentStart, forMainFrameOnly: true)
        config.userContentController.addUserScript(start)
        let web = WKWebView(frame: .zero, configuration: config)
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.scrollView.bounces = false
        web.isOpaque = false
        web.backgroundColor = .black
        let coordinator = context.coordinator
        web.navigationDelegate = coordinator
        coordinator.observation = web.observe(\.url) { [weak coordinator] view, _ in
            Task { @MainActor in coordinator?.route(view.url) }
        }
        web.loadFileURL(file, allowingReadAccessTo: file)
        return web
    }

    func updateUIView(_ web: WKWebView, context: Context) {}

    static func dismantleUIView(_ web: WKWebView, coordinator: Coordinator) {
        coordinator.observation?.invalidate()
        web.navigationDelegate = nil
        web.stopLoading()
    }

    @MainActor
    final class Coordinator: NSObject, WKNavigationDelegate {
        let owner: LocalSurface
        var observation: NSKeyValueObservation?
        init(_ owner: LocalSurface) { self.owner = owner }

        func route(_ url: URL?) {
            guard let url, LocalWorld.permits(url, file: owner.file), let id = url.fragment else { return }
            if id == "home" { owner.leave() }
            else if id == "museum" { owner.visited(.chess) }
            else if id == "radar" || id == "duel" { owner.visited(.academy) }
            else if let current = LocalWorld(rawValue: id) { owner.visited(current) }
        }

        func webView(_ web: WKWebView, decidePolicyFor action: WKNavigationAction,
                     decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            guard action.targetFrame?.isMainFrame == true, let dest = action.request.url,
                  LocalWorld.permits(dest, file: owner.file)
            else { return decisionHandler(.cancel) }
            decisionHandler(.allow)
        }
        func webView(_ web: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
            if (error as NSError).code != NSURLErrorCancelled { owner.failure() }
        }
        func webView(_ web: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
            if (error as NSError).code != NSURLErrorCancelled { owner.failure() }
        }
        func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { owner.failure() }
    }
}
