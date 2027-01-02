# Ekza Kids

The standalone app uses its own bundle ID (`com.wotori.ekzakids`) on iOS and Android. A child can pick any of the six activities immediately or enter the 3D island, move Orbit Kitten with the stick or tap a portal. Leaving a lesson returns to the same entrance. The two routes share progress. The 2D shelf works without WebGL.

Russian is the initial interface language. The language switch also offers English and Simplified Chinese. Letter Isles teaches two alphabets, Russian and English. Its alphabet switch is independent of the interface. This release has no Hanzi or pinyin course.

| Activity | What to try | Source |
| --- | --- | --- |
| Азбука | Learn a letter, match cases, complete a word | Letter Isles |
| Счёт | Count objects, compare quantities, solve small sums | Counting Islands |
| Пианино | Play songs, train rhythm, hearing and memory, learn notes and explore the keyboard | Forest Piano |
| Найди пару | Remember the positions of matching cards | Memory Islands |
| Узоры | Complete a pattern | Pattern Islands |
| Лунная почта | Plan the courier's route using arrows | Moon Mail |

## What runs on the device

The OS opens the packaged `www/index.html`. Neither shell opens arbitrary URLs. The Android app has no Internet permission. On iOS a private URL scheme serves the local bundle and content rules block external loads. No Space account, chat, multiplayer, remote catalog update, analytics, purchase flow, camera or microphone is needed. The games run offline. Pronunciation in Letter Isles depends on the device having a suitable local voice.

The host stores the language, most recently opened lesson and a checkpoint per activity under `ekza.kids.local.v1/` in its own WebView storage. One install shares one set of results. Uninstalling or clearing app data may lose progress. There is no profile or cloud sync. When storage is unavailable, the user sees a warning and can continue in memory.

The three stars on an island tile reward its first three completed units. More detailed results stay inside the lesson. Forest Piano awards island stars after the first, third and sixth distinct rewards. Its own album keeps each achievement and the selected animal friend. Updating from 1.0 preserves earned stars and the previous exercise checkpoint under the same piano key.

## Play Forest Piano

Open Piano from the shelf or the matching 3D portal. The six sections cover 24 song lessons on one or two octaves, rhythm, ear training, memory, note reading and free play. All content and the sound engine are bundled. Children can play by touch, including without a MIDI device. The host supplies local storage and the way back to the shelf or portal. There is no Vibe Piano login, payment flow or parental PIN in this app.

For keyboard input, connect a compatible USB MIDI keyboard or make a Bluetooth MIDI instrument available to the OS first. Tap the keyboard icon in the forest. Play a few notes in free play and then follow a lesson. Use a powered adapter if your instrument needs one. The app does not discover or pair Bluetooth devices. Availability depends on what the OS exposes. See [Android input](android/README.md) for MIDI port and WebView requirements. Notes and key velocity are processed on the device. Note events are never stored. Disconnecting or leaving the app releases held notes.

## Parent information

Open the globe or stars menu and select Privacy to read the bundled policy offline. The store listing uses [parent support](https://space.ekza.io/kids-support.html) and the [privacy policy](https://space.ekza.io/kids-privacy.html). Keep the text in `shell/privacy.js` in sync with the public pages when changing storage or network behavior.

## Reuse a lesson

`kit.mjs` owns the lifecycle. `catalog.mjs` binds stable IDs to titles and lesson implementations. The shelf and 3D entrances open a single host. The five reviewed games use the [island adapter](modules/islands/README.md) and the existing Space Game SDK protocol. The 3D scene, Three.js and the local rig load only on first entering 3D. The animation loop pauses while a lesson is open.

For another app, use the [Forest adapter](modules/forest/index.js) with the generated local resources and an optional [MIDI bridge](modules/forest/midi.mjs). No island renderer or catalog is required. The adapter loads the game on first entry and checks the protocol before mounting. Keep the WebView restricted to the trusted local main document. Other games should continue to run inside their sandbox.

```js
import { mount } from "./modules/forest/index.js";
import { progressStore } from "./kit.mjs";

const store = progressStore(localStorage, "my-app.lessons.v1");
const close = mount(container, {
  lang: "ru",
  progress: store.read("piano"),
  save: next => store.write("piano", next),
  exit: () => { close(); showMenu(); },
});
// Also call close() before replacing this screen through the host's UI.
```

Give the container a definite width and height. Provide an exit control while the assets load. Forest Piano has its own back button once mounted. A module exports a synchronous `mount(container, context)` returning a disposer. Context carries `id`, `lang`, a private copy of `progress`, `save(next)` and `exit()`. Use JSON-safe checkpoints with an explicit schema version and an integer `stars` from zero to three. Dispose audio, timers, event listeners and GPU objects on exit. The kit ignores callbacks from previously closed lessons.

When adding a reviewed game, pin its catalog entry in the adapter, verify the release and its permissions, then add a localized tile and portal design. This island has six fixed slots. Change its layout and tests before adding another slot. A new approved game never downloads itself onto a child's device.

## Build locally

Use Node.js 24 and the existing dependencies of the Space checkout. From the repository root run `npm ci`, then use these commands.

```sh
cd mobile/kids
# Release build with the trusted, licensed local module
EKZA_FOREST_PIANO=/absolute/path/to/packages/forest-piano node build.mjs
# Alternatively, for development without access to the licensed package
# node build.mjs --basic-piano
node --test tests/*.test.mjs modules/*/tests/*.test.mjs
```

The default build requires a local exporter with protocol 1 and at least 24 lessons. Point the variable at the directory containing its trusted `export.mjs`, with the producer's dependencies installed. Record the producer revision alongside the release. The exporter receives esbuild and the destination, then writes `kids/forest.js`, CSS, local images and license notices to the generated bundle. The public development option selects the smaller 1.0 keyboard and removes previous Forest output. Do not use the development option for store builds. Never commit licensed resources, credentials or generated bundles.

The build verifies a pinned catalog, release manifests and lesson files from public GitHub repositories. To build without downloading the lesson files, set `EKZA_KIDS_SOURCES` as described in the island adapter. Rebuild the resources after every code or content change. Keep the generated directory out of version control. Keep the included notices for Nunito, Three.js and the Forest runtime. The Orbit Kitten character and game artwork retain their original terms.

To check the generated bundle with a local Playwright installation, run `node tests/shell.mjs` and `node modules/islands/tests/browser.mjs`. For release builds also run `node tests/forest.mjs` to check the actual bundled game, progress and MIDI. Set `EKZA_PLAYWRIGHT` to an existing Playwright module and `EKZA_CHROME` to an existing browser executable if needed. The checks intercept requests, reject network access and exercise both Chromium and WebKit.

### Android

Use JDK 17 and Android SDK 36. The project reuses the wrapper from Space. Run from `mobile/kids`.

```sh
../android/gradlew -p android :app:testDebugUnitTest :app:assembleDebug :app:lintDebug
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
```

### iPhone and iPad

Use Xcode and XcodeGen. Run from `mobile/kids` on an Apple Silicon Mac with an iOS simulator booted.

```sh
(cd ios && xcodegen generate)
xcodebuild -project ios/EkzaKids.xcodeproj -scheme EkzaKids -configuration Debug \
  -destination 'generic/platform=iOS Simulator' -derivedDataPath .preview \
  CODE_SIGNING_ALLOWED=NO ONLY_ACTIVE_ARCH=YES ARCHS=arm64 build
xcrun simctl install booted .preview/Build/Products/Debug-iphonesimulator/EkzaKids.app
xcrun simctl launch booted com.wotori.ekzakids
```

Simulator builds run only in the simulator. The app has its own version and build number in `ios/project.yml` and `android/app/build.gradle`. Regenerate the Xcode project after version changes. Before any store submission, recheck revoked games, asset permissions, the current children's app requirements and the privacy declarations, then verify on physical devices in airplane mode.
