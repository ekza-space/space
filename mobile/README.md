# Ekza Space on phones

The iPhone and Android apps open [Space 1](https://space.ekza.io/space/1)
over HTTPS in WKWebView and Android System WebView. They follow the deployed
web client. A change to Core on your laptop only reaches these apps after
the website is deployed. The apps need internet access and WebGL 2.

Tap the room name at the bottom to jump to a room, go home or reload.
The share button sends a canonical public URL without a query or fragment.
Main-frame browsing stays on space.ekza.io. User-initiated external HTTPS
links open outside the app. There is no native wallet or JavaScript bridge.
Test sign-in and wallet flows on devices before relying on them.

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

Run `./tests/run.sh` on macOS with Swift and a JDK to test both URL policies.
On each platform check the avatar and joystick, jump, rotation, room change,
Back, share URL and retry after going offline. With two devices in the same
room, confirm movement and chat propagate. A visible local world alone
does not prove the realtime connection works.
