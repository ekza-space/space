# Offline Android piano input

The [midikeys](app/src/main/java/com/wotori/midikeys) package receives MIDI 1.0 from USB and Bluetooth instruments that Android already exposes to apps. It does not scan for devices or pair them. Virtual ports and MIDI 2.0 packet streams are excluded. The app requests no Android permissions. Touch input works with no keyboard attached and also on WebView versions without `WEB_MESSAGE_LISTENER`.

## Embedding in another WebView

1. Include the Java package and the AndroidX WebKit dependency from [app/build.gradle](app/build.gradle). The package has no dependency on the Kids activity or its assets.
2. Before the first navigation, create `new WebMidiBridge(webView, entryUrl)`. Use a single trusted local HTTPS document and restrict navigation and resource loading as shown in [MainActivity](app/src/main/java/com/wotori/ekzakids/MainActivity.java). Only the main frame of that document can start a session. Hash changes are allowed.
3. Call `resume()` after the WebView resumes, `pause()` before it pauses, `stop()` when a new main document starts loading and `destroy()` before disposing the WebView.
4. In the top document, register a listener for `ekza-midi` before sending `window.ekzaMidi.postMessage('start')` in response to a user gesture. On lesson exit send `'stop'`, remove the listener and release all sounding notes. A keyboard plugged in after the initial status is discovered automatically.

| Event detail type | Fields | Meaning |
| --- | --- | --- |
| `status` | `inputs` | Number of connected keyboards with at least one open output port |
| `on`, `off` | `source`, `channel`, `midi`, `velocity` | Note attack or release. A note-on with zero velocity is a release. |
| `cc` | `source`, `channel`, `controller`, `value` | Sustain pedal, controller 64 |
| `reset` | | Silence all voices and clear held keys and pedals |
| `error` | | MIDI service unavailable or no discovered instrument could be opened. Start again to retry. |

The source is an anonymous per-session port token. Key notes by source, channel (0 to 15) and pitch (0 to 127). No device name or serial number is shared with the web content.

## Verification

Build the [offline resources](../README.md) first. From this directory use JDK 17 and Android SDK 36.

```sh
../../android/gradlew -p . :app:testDebugUnitTest :app:lintDebug :app:assembleDebug
```

With a physical keyboard, enable airplane mode and use a USB data cable or host adapter. Start listening before plugging in, then try chords, soft and hard strikes, and a sustain pedal. Unplug while holding a key, reconnect, switch apps and return. Confirm sound stops on disconnect, backgrounding and lesson exit. Repeat the check on a second device if available.
