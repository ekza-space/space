# Ekza Space on phones

For the standalone offline children’s app, see [Ekza Kids](kids/README.md).

Before packaging a fresh checkout, run `npm ci` and `npm run mobile:offline` in the project root. The generated offline HTML is excluded from Git.

The native **My worlds** library opens first. Three worlds work on the
first launch in airplane mode, before login or a connection to Ekza. WebGL 2
is required for 3D. There is no service worker or first-run download.

- **Chess** includes five combinations, replays and **Two players** for
  two players sharing a board on one device.
- **Piano** includes a playable keyboard, fifteen inventions, notation
  and demo playback. Hardware MIDI support depends on the system WebView.
- **Lecture hall** includes three interactive lessons and checkpoints. Captions
  continue to work if the device has no local voice for the selected language. **Intercept**
  opens five algebra flights and a laboratory on planet Parabola.
  **Towers 3D** offers a bot or two players on one screen. Both internal
  routes (`#radar` and `#duel`) belong to the same local world.
  Network play requires the hosted client with its multiplayer server.

The native menus follow the system's app language. English, Russian and
Simplified Chinese resources ship in the app. In the 3D worlds, the globe in
the lecture topic list or Tower Duel menu changes the language and reloads
the scene. The offline and hosted WebViews keep separate preferences.

The back arrow returns to the library. It remembers the last local world.
The local document uses device storage where available for completed
lessons, Parabola stars, selected practice material, score position, tempo and chess study
progress. A live board is temporary. Device data does not sync to an account.

Both applications package the same `offline/` directory.
The generated HTML file includes the scene code, models, scores,
fonts and license notices. Android intercepts one app-assets URL with
network loads disabled. iOS grants read access to that file alone. The local
document's content policy restricts connections to inline data and blobs.
After changing Academy code, data or covers, run `npm run mobile:offline`
from the Space repository root. Keep the generated file out of Git. Existing app packages
need rebuilding to include these changes. Neither Xcode nor Gradle needs a
running Node process. For the standalone copy, open `offline/worlds.html`.

## Online rooms

**Online rooms** and valid invitations load the hosted client over HTTPS.
The online menu reopens the most recent working room, starting with
[Space 1](https://space.ekza.io/space/1). Choose **My worlds** from the room
menu or the error screen to return to offline play. The multiplayer club
needs compatible Space client and Rust server deployments. See [Academy](../docs/academy.md).

The game fills the screen in both orientations. Tap **⋮** on the right edge
for room actions and sharing. Rotating keeps the same game open. In a browser
that supports full screen, choose **Menu → Full screen**. Open the menu
again to exit full screen.

Use the room menu to jump to a room, go home or reload.
In **Go to space**, enter a number or paste a full HTTPS invitation to
`/s/42` or `/space/42` on the configured host. Both formats open `/space/42`.
The apps discard the query and fragment before loading the invited room.
The share button sends a canonical public URL without a query or fragment.
Main-frame browsing stays on space.ekza.io. User-initiated external HTTPS
links open outside the app. There is no native wallet or JavaScript bridge.
Test sign-in and wallet flows on devices before relying on them.

Open **Build world** to play [Orbit Isles](../README.md#build-your-own-orbit-isles).
Tap a block face to extend it, select the eraser to remove blocks, drag
to look around and pinch to zoom. The title opens **My worlds**. To visit
a friend's island, paste their link under **Share or open world** in the
game. The native toolbar shares the room address only.

To exchange a [Sky Trail](../README.md#build-and-play-sky-trail) island, use
**Build trail → Share** inside the 3D scene. Copy or paste the full trail link
there. The native room toolbar only shares and accepts room destinations.
Guest drafts stay in the app. Open **My islands → Connect Ekza**, confirm
the code in Ekza Hub and choose **Save to account** to continue on another
device. After **Cloud saved**, connect that account in the other app or
browser. To share a version you can update or revoke, use **Publish island**.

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

## Opening links from another app

Pasting works without any domain setup. Automatic handoff from another app
requires the signed application and the site to agree. These steps are for a
coordinated release. The repository does not deploy association files.

- For [iOS Universal Links](https://developer.apple.com/documentation/xcode/supporting-associated-domains),
  enable Associated Domains for the explicit app ID. Sign the archive with
  `CODE_SIGN_ENTITLEMENTS=Invitations.entitlements` once the team has a matching
  profile. The default archive omits the entitlement. Publish
  `/.well-known/apple-app-site-association` on the production host using the
  signed app's application identifier and components for `/s/*` and `/space/*`.
- For [Android App Links](https://developer.android.com/training/app-links/add-applinks),
  the release manifest requests verification for these two HTTPS paths. Publish
  [assetlinks.json](https://developer.android.com/training/app-links/configure-assetlinks)
  at `/.well-known/assetlinks.json` with package `com.wotori.ekzaspace` and the
  SHA-256 fingerprint of the signing certificate for the distributed app.
  Debug builds leave links in the browser.
- Check that both requests serve JSON directly over HTTPS, outside the site's
  SPA fallback. Keep existing app associations. Test links from a message on
  cold start and with another room already open. Check Back, offline recovery,
  an invalid number, a different host, and the browser path without the app.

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

## App icons

`Space.svg` contains the human figure from the EKZA vector kit. The iOS
icon uses the full artwork. Android uses the transparent figure so its
adaptive mask and themed icon follow the silhouette. To regenerate both
assets from this directory with librsvg and ImageMagick 7, run

```sh
rsvg-convert -w 3072 Space.svg | magick - -resize 1024x1024 -alpha off -strip PNG24:ios/EkzaSpace/Assets.xcassets/AppIcon.appiconset/Space.png
rsvg-convert -i '#person' -w 1024 --keep-aspect-ratio Space.svg | magick - -resize 292x292 -gravity center -background none -extent 300x300 -strip PNG32:android/app/src/main/res/drawable-nodpi/space_art.png
```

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
./android/gradlew -p android :app:assembleDebug :app:bundleRelease :app:lintDebug :app:lintRelease
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
```

Minimum Android version is 8.0 (API 26). The APK uses the local debug key.
The unsigned AAB under android/app/build/outputs/bundle/release needs the
app's upload key for Google Play. Set a new versionCode in app/build.gradle
for each upload.

## Verification

Install fresh with airplane mode enabled. Open all three cards before any
online launch. Play both colours, hear a piano note, open the score and solve
a lesson. Close and reopen the app. Check that the library and progress
survive. In **Online rooms** check that a failed request offers a return
to local play. Repeat on a physical iPhone and Android device.

The isolated file can also be tested from the Space repository root with Node 22,
Playwright Core and the corresponding browsers installed.

```sh
node scripts/smoke-offline-worlds.mjs
node scripts/smoke-offline-worlds.mjs --webkit
```

These checks use fresh browser profiles and reject external connections.
They cover local play and persisted study progress. Native app tests still
need the WebViews on target devices.

Run `./tests/run.sh` on macOS with Swift and a JDK to test host selection,
URL policies, room recovery and scene status handling on both platforms.
On each platform check the avatar and joystick, jump, rotation, room change,
Back, share URL and retry after going offline. With two devices in the same
room, confirm movement and chat propagate. A visible local world alone
does not prove the realtime connection works.

For a recovery test, enter room 2 and wait for the first frame. Return from
the background, then restart the app. Choose **Online rooms** and verify room 2 is restored. On the test
site, block the entry script for room 3 or leave its scene marker at loading.
Retry should reopen room 2. Repeat while terminating the WebView renderer.
Confirm normal loading after rolling the site back to a version without markers.
