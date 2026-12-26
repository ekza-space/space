import Foundation

while let row = readLine() {
    let values = row.components(separatedBy: "\t")
    let url = URL(string: values[0])!
    precondition(SpaceLink.trusted(url) == (values[1] == "yes"), row)
    let expected = values[2] == "-" ? nil : "https://space.ekza.io" + values[2]
    precondition(SpaceLink.shareable(url)?.absoluteString == expected, row)
    let invitation = values.count == 4 ? "https://space.ekza.io" + values[3]
        : (values[2].hasPrefix("/space/") ? expected : nil)
    precondition(SpaceLink.invitation(url)?.absoluteString == invitation, row)
    precondition(SpaceLink.destination("  " + values[0] + "  ")?.absoluteString == invitation, row)
}

precondition(SpaceLink.destination(" 42 ") == SpaceLink.room("42"))
for input in ["01", "0", "42?token=test", "https://space.ekza.io/s/1/../2", "s/2", "/space/3"] {
    precondition(SpaceLink.destination(input) == nil, input)
}

let production = "space.ekza.io"
let testHost = "space-test.example.org"
precondition(SpaceLink.buildHost(nil) == production)
precondition(SpaceLink.buildHost("") == production)
#if DEBUG
precondition(SpaceLink.buildHost(testHost) == testHost)
for value in ["https://\(testHost)", "\(testHost)/x", "\(testHost):444", "*.\(testHost)",
              "a@\(testHost)", "\(testHost)?private", "example..org", "host", "-test.example.org"] {
    precondition(SpaceLink.buildHost(value) == nil, value)
}
#else
precondition(SpaceLink.buildHost(testHost) == production)
#endif
let id = SpaceLink.roomNumber(URL(string: "https://space.ekza.io/space/42?secret=abc#x"))
precondition(id == "42" && SpaceLink.restored(id).absoluteString == "https://space.ekza.io/space/42")
precondition(SpaceLink.roomNumber(URL(string: "https://example.org/space/42")) == nil)
precondition(SpaceLink.roomNumber(URL(string: "https://space.ekza.io/cube")) == nil)
for value in ["", "01", "12345678", "-1", "42?secret=abc", "https://space.ekza.io/space/42"] {
    precondition(SpaceLink.restored(value) == SpaceLink.home)
}
precondition(SceneCheck.result("legacy", for: "42") == .ready)
precondition(SceneCheck.result("ready:42", for: "42") == .ready)
precondition(SceneCheck.result("error:42", for: "42") == .failed)
for marker in [nil, "", "loading:42", "ready:41", "error:41", "ready:", "unexpected"] {
    precondition(SceneCheck.result(marker, for: "42") == .waiting)
}

let file = URL(fileURLWithPath: "/offline/worlds.html")
precondition(LocalWorld.permits(file, file: file))
for fragment in ["academy", "piano", "chess", "home", "radar", "duel"] {
    let candidate = URL(string: file.absoluteString + "#" + fragment)!
    precondition(LocalWorld.permits(candidate, file: file))
    precondition(SpaceLink.invitation(candidate) == nil && SpaceLink.shareable(candidate) == nil)
}
for value in ["https://space.ekza.io/space/1", "file:///offline/worlds.html#other",
              "file:///offline/worlds.html?x=1", "file:///offline/another.html", "file://evil.example/another"] {
    precondition(!LocalWorld.permits(URL(string: value)!, file: file))
}
