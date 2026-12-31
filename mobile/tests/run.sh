#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
mkdir -p build/tests
swiftc ios/EkzaSpace/SpaceLink.swift tests/main.swift -o build/tests/links
build/tests/links < tests/links.tsv
swiftc -D DEBUG ios/EkzaSpace/SpaceLink.swift tests/main.swift -o build/tests/debug-links
build/tests/debug-links < tests/links.tsv
java_src=android/app/src/main/java/com/wotori/ekzaspace
javac -d build/tests "$java_src/SpaceLink.java" "$java_src/SceneCheck.java" "$java_src/LocalWorld.java" tests/LinksTest.java
java -ea -cp build/tests com.wotori.ekzaspace.LinksTest < tests/links.tsv
echo "Swift and Java host, link, recovery and scene checks passed"
