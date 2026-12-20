#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
mkdir -p build/tests
swiftc ios/EkzaSpace/SpaceLink.swift tests/main.swift -o build/tests/links
build/tests/links < tests/links.tsv
javac -d build/tests android/app/src/main/java/com/wotori/ekzaspace/SpaceLink.java tests/LinksTest.java
java -cp build/tests com.wotori.ekzaspace.LinksTest < tests/links.tsv
echo "Swift and Java link checks passed"
