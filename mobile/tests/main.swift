import Foundation

while let row = readLine() {
    let values = row.components(separatedBy: "\t")
    let url = URL(string: values[0])!
    precondition(SpaceLink.trusted(url) == (values[1] == "yes"), row)
    let expected = values[2] == "-" ? nil : "https://space.ekza.io" + values[2]
    precondition(SpaceLink.shareable(url)?.absoluteString == expected, row)
}
