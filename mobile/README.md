# Ekza Space on phones

The iPhone and Android apps open the last working room, starting with
[Space 1](https://space.ekza.io/space/1), over HTTPS in WKWebView and Android System WebView. They follow the deployed
web client. A change to Core on your laptop only reaches these apps after
the website is deployed. The apps need internet access and WebGL 2.

Tap the room name at the bottom to jump to a room, go home or reload.
The share button sends a canonical public URL without a query or fragment.
Main-frame browsing stays on space.ekza.io. User-initiated external HTTPS
links open outside the app. There is no native wallet or JavaScript bridge.
Test sign-in and wallet flows on devices before relying on them.

## Choosing a test host

Release builds use `https://space.ekza.io`. Debug builds default to the same
site. To target a separate web build, replace the reserved example below with
the DNS hostname of your HTTPS test site. Run either command from mobile/.

```sh
xcodebuild -project ios/EkzaSpace.xcodeproj -scheme EkzaSpace -configuration Debug \
  -destination 'generic/platform=iOS Simulator' EKZA_TEST_HOST=space-test.example.org build
./android/gradlew -p android :app:assembleDebug -PEKZA_TEST_HOST=space-test.example.org
```

The Debug override selects a single exact hostname. Leave out the scheme,
port, path and wildcard. An invalid nonempty override fails at launch. Both
apps use HTTPS on port 443 and scope the saved room number to the selected
host. The setting does not provision a site or change its backend. Check
that the selected site uses the intended realtime server before testing.

## First frame and recovery

The shells read the main document's `data-ekza-scene` and `data-ekza-room`
attributes on `/space/:id` after page load, room changes and foreground return.
A matching `ready` marker ends loading and saves only that room number locally.
Older pages without a marker fall back to a canvas under `#app`. That fallback
cannot verify that a frame was drawn. Realtime presence is a separate web status.

When the page or scene fails, the renderer exits, or either loading stage
exceeds 35 seconds in the foreground, Retry opens the last successful room.
No query, fragment or account information is saved in the room preference.
Use Home to return to room 1 if the last room is no longer available.

## iPhone

Open `ios/EkzaSpace.xcodeproj` in Xcode. The shared scheme is EkzaSpace.
Choose a development team locally. Minimum iOS is 16. Regenerate the project
with `cd ios && xcodegen generate` after editing project.yml or adding files.

From mobile/, archive with an existing Apple team and a fresh build number.

```sh
xcodebuild -project ios/EkzaSpace.xcodeproj -scheme EkzaSpace \
  -destination 'generic/platform=iOS' -archivePath "$PWD/build/EkzaSpace.xcarchive" \
  DEVELOPMENT_TEAM="$TEAM_ID" CURRENT_PROJECT_VERSION="$BUILD_NUMBER" archive
```

For internal testing use Xcode Organizer → Distribute App → TestFlight
Internal Only. Verify the app record and signing team for
`com.wotori.ekzaspace`. Check processing, compliance questions and tester
access in App Store Connect. Never commit profiles, private keys or archives.

## Android

Use JDK 17, Android SDK 36 and Gradle 8.14.3. Open android/ in Android Studio
or run the following from mobile/ with ANDROID_HOME set.

```sh
./android/gradlew -p android :app:assembleDebug :app:bundleRelease :app:lintDebug
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
```

Minimum Android version is 8.0 (API 26). The APK uses the local debug key.
The unsigned AAB under android/app/build/outputs/bundle/release needs the
app's upload key for Google Play. Set a new versionCode in app/build.gradle
for each upload.

## Verification

Run `./tests/run.sh` on macOS with Swift and a JDK to test host selection,
URL policies, room recovery and scene status handling on both platforms.
On each platform check the avatar and joystick, jump, rotation, room change,
Back, share URL and retry after going offline. With two devices in the same
room, confirm movement and chat propagate. A visible local world alone
does not prove the realtime connection works.

For a recovery test, enter room 2 and wait for the first frame. Return from
the background, then restart the app. Verify room 2 is restored. On the test
site, block the entry script for room 3 or leave its scene marker at loading.
Retry should reopen room 2. Repeat while terminating the WebView renderer.
Confirm normal loading after rolling the site back to a version without markers.
