import Foundation

enum SpaceLink {
    static let home = URL(string: "https://space.ekza.io/space/1")!

    static func trusted(_ url: URL) -> Bool {
        url.scheme?.lowercased() == "https" && url.host?.lowercased() == home.host
            && (url.port == nil || url.port == 443) && url.user == nil && url.password == nil
    }

    static func room(_ number: String) -> URL? {
        guard number.range(of: #"\A[1-9][0-9]{0,6}\z"#, options: .regularExpression) != nil else { return nil }
        return home.deletingLastPathComponent().appendingPathComponent(number)
    }

    // Never forward query parameters, wallet state or fragments to the share sheet.
    static func shareable(_ url: URL?) -> URL? {
        guard let url, trusted(url) else { return nil }
        let path = url.path
        if path.hasPrefix("/space/") { return room(String(path.dropFirst(7))) }
        guard ["/cosmos", "/cube", "/demo", "/demo2"].contains(path) else { return nil }
        return URL(string: path, relativeTo: home)?.absoluteURL
    }
}
