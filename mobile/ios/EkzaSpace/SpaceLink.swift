import Foundation

enum SpaceLink {
    static func buildHost(_ requested: String?) -> String? {
        #if DEBUG
        if let requested, !requested.isEmpty {
            // One DNS hostname, never a URL, a suffix, a wildcard or a port.
            guard requested.utf8.count <= 253,
                  requested.range(
                    of: #"\A(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,63}\z"#,
                    options: .regularExpression
                  ) != nil else { return nil }
            return requested.lowercased()
        }
        #endif
        return "space.ekza.io"
    }

    static let host: String = {
        guard let host = buildHost(Bundle.main.object(forInfoDictionaryKey: "EKZA_TEST_HOST") as? String)
        else { preconditionFailure("EKZA_TEST_HOST must be a single DNS hostname") }
        return host
    }()
    static let home = URL(string: "https://\(host)/space/1")!
    static let storageKey = "lastRoom.\(host)"

    static func trusted(_ url: URL) -> Bool {
        url.scheme?.lowercased() == "https" && url.host?.lowercased() == host
            && (url.port == nil || url.port == 443) && url.user == nil && url.password == nil
    }

    static func room(_ number: String) -> URL? {
        guard number.range(of: #"\A[1-9][0-9]{0,6}\z"#, options: .regularExpression) != nil else { return nil }
        return home.deletingLastPathComponent().appendingPathComponent(number)
    }

    // Map both preview and direct links to a clean room URL. Never forward
    // query parameters, fragments or credentials from another application.
    static func invitation(_ url: URL) -> URL? {
        guard trusted(url) else { return nil }
        let path = url.path(percentEncoded: true)
        for prefix in ["/space/", "/s/"] where path.hasPrefix(prefix) {
            return room(String(path.dropFirst(prefix.count)))
        }
        return nil
    }

    static func destination(_ input: String) -> URL? {
        let value = input.trimmingCharacters(in: .whitespacesAndNewlines)
        if let direct = room(value) { return direct }
        guard value.utf8.count <= 4096, let url = URL(string: value) else { return nil }
        return invitation(url)
    }

    static func restored(_ number: String?) -> URL {
        number.flatMap(room) ?? home
    }

    static func roomNumber(_ url: URL?) -> String? {
        guard let url, trusted(url) else { return nil }
        let path = url.path(percentEncoded: true)
        guard path.hasPrefix("/space/") else { return nil }
        let number = String(path.dropFirst(7))
        return room(number) == nil ? nil : number
    }

    // Never forward query parameters, wallet state or fragments to the share sheet.
    static func shareable(_ url: URL?) -> URL? {
        guard let url, trusted(url) else { return nil }
        if let number = roomNumber(url) { return room(number) }
        let path = url.path(percentEncoded: true)
        guard ["/cosmos", "/cube", "/demo", "/demo2"].contains(path) else { return nil }
        return URL(string: path, relativeTo: home)?.absoluteURL
    }
}

enum SceneCheck {
    case waiting, ready, failed

    // Read only a completion marker from the main document. Older Core builds
    // have no marker, so wait for their canvas instead of accepting blank HTML.
    static let probe = """
    (() => {
      const d = document.documentElement.dataset;
      if (d.ekzaScene === undefined) return document.querySelector('#app canvas') ? 'legacy' : '';
      return d.ekzaScene + ':' + (d.ekzaRoom || '');
    })()
    """

    static func result(_ value: String?, for number: String) -> SceneCheck {
        switch value {
        case "legacy", "ready:\(number)": return .ready
        case "error:", "error:\(number)": return .failed
        default: return .waiting
        }
    }
}

// These are bundled entry points, never parsed as invitations or shared rooms.
enum LocalWorld: String, CaseIterable {
    case chess, piano, academy

    var title: String {
        switch self {
        case .chess: return NSLocalizedString("Chess", comment: "Offline library")
        case .piano: return NSLocalizedString("Piano", comment: "Offline library")
        case .academy: return NSLocalizedString("Lecture hall", comment: "Offline library")
        }
    }

    var detail: String {
        switch self {
        case .chess: return NSLocalizedString("5 puzzles · two players", comment: "Offline library")
        case .piano: return NSLocalizedString("15 Bach inventions", comment: "Offline library")
        case .academy: return NSLocalizedString("Calculus and radar games", comment: "Offline library")
        }
    }

    static func permits(_ url: URL, file: URL) -> Bool {
        guard url.isFileURL, url.host == file.host, url.path == file.path,
              url.query == nil, url.user == nil, url.password == nil, url.port == nil
        else { return false }
        guard let fragment = url.fragment else { return true }
        return fragment == "home" || fragment == "museum" || fragment == "radar" || fragment == "duel" || LocalWorld(rawValue: fragment) != nil
    }
}
