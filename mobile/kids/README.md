# Ekza Kids

The standalone app uses its own bundle ID (`com.wotori.ekzakids`) on iOS and Android. A child can pick any of the six activities immediately or enter the 3D island, move Orbit Kitten with the stick or tap a portal. Leaving a lesson returns to the same entrance. The two routes share progress. The 2D shelf works without WebGL.

Russian is the initial interface language. The language switch also offers English and Simplified Chinese. Letter Isles teaches two alphabets, Russian and English. Its alphabet switch is independent of the interface. This release has no Hanzi or pinyin course.

| Activity | What to try | Source |
| --- | --- | --- |
| Азбука | Learn a letter, match cases, complete a word | Letter Isles |
| Счёт | Count objects, compare quantities, solve small sums | Counting Islands |
| Пианино | Find notes relative to black keys, echo a short cue, hold a beat or play freely | Local piano module |
| Найди пару | Remember the positions of matching cards | Memory Islands |
| Узоры | Complete a pattern | Pattern Islands |
| Лунная почта | Plan the courier's route using arrows | Moon Mail |

## What runs on the device

The OS opens the packaged `www/index.html`. Neither shell opens arbitrary URLs. The Android app has no Internet permission. On iOS a private URL scheme serves the local bundle and content rules block external loads. No Space account, chat, multiplayer, remote catalog update, analytics, purchase flow, camera or microphone is needed. The games run offline. Pronunciation in Letter Isles depends on the device having a suitable local voice.

The host stores the language, most recently opened lesson and a checkpoint per activity under `ekza.kids.local.v1/` in its own WebView storage. One install shares one set of results. Uninstalling or clearing app data may lose progress. There is no profile or cloud sync. When storage is unavailable, the user sees a warning and can continue in memory.

The three stars on an island tile reward its first three completed units. More detailed results stay inside the lesson. Piano awards a star per completed exercise. Its interactive beginner exercises adapt the introductory teaching mechanics from Vibe Piano. It synthesizes individual key sounds on the device and does not import the Vibe Piano account, sheet music or recordings.

## Parent information

Open the globe or stars menu and select Privacy to read the bundled policy offline. The store listing uses [parent support](https://space.ekza.io/kids-support.html) and the [privacy policy](https://space.ekza.io/kids-privacy.html). Keep the text in `shell/privacy.js` in sync with the public pages when changing storage or network behavior.

## Reuse a lesson

`kit.mjs` owns the lifecycle. `catalog.mjs` binds stable IDs to titles and lesson implementations. The shelf and 3D entrances open a single host. The five reviewed games use the [island adapter](modules/islands/README.md) and the existing Space Game SDK protocol. The 3D scene, Three.js and the local rig load only on first entering 3D. The animation loop pauses while a lesson is open.

For a separate app that needs only the piano, import the module and its stylesheet without the island renderer, native wrappers or catalog.

```js
import { mount } from "./modules/piano/index.js";
import "./modules/piano/piano.css";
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

Give the container a definite width and height. The host supplies an always-visible exit button. A module exports a synchronous `mount(container, context)` returning a disposer. Context carries `id`, `lang`, a private copy of `progress`, `save(next)` and `exit()`. Use JSON-safe checkpoints with an explicit schema version and an integer `stars` from zero to three. Dispose audio, timers, event listeners and GPU objects on exit. The kit ignores callbacks from previously closed lessons.

When adding a reviewed game, pin its catalog entry in the adapter, verify the release and its permissions, then add a localized tile and portal design. This island has six fixed slots. Change its layout and tests before adding another slot. A new approved game never downloads itself onto a child's device.

## Build locally

Use Node.js 24 and the existing dependencies of the Space checkout. From the repository root run `npm ci`, then use these commands.

```sh
cd mobile/kids
node build.mjs
node --test tests/*.test.mjs modules/*/tests/*.test.mjs
```

The build verifies a pinned catalog, release manifests and lesson files from public GitHub repositories. To build without downloading the lesson files, set `EKZA_KIDS_SOURCES` as described in the island adapter. Rebuild the resources after every code or content change. Keep the generated directory out of version control. The bundled rights notices cover Nunito and Three.js. The Orbit Kitten character and game artwork retain their original terms.

To check the generated bundle with a local Playwright installation, run `node tests/shell.mjs` and `node modules/islands/tests/browser.mjs`. Set `EKZA_PLAYWRIGHT` to an existing Playwright module and `EKZA_CHROME` to an existing browser executable if needed. The checks intercept requests, reject network access and exercise both Chromium and WebKit.

### Android

Use JDK 17 and Android SDK 36. The project reuses the wrapper from Space. Run from `mobile/kids`.

```sh
../android/gradlew -p android :app:assembleDebug :app:lintDebug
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
