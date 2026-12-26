# Academy prototype

From **Portal Hall → Map → Games** open **Math studio** or **Grand piano**.
Solo routes are `/space/1#academy` and `/space/1#piano`. A stable session across
the two hashes keeps the canvas and any immersive session alive. The same
world and controls run in the portable file with Orbit. The standalone
preview has no host menu, account, room server or remote assets.

## Using the rooms

- **Лекторий** opens three Russian lessons. Select the title to switch topics.
  **Объяснение** runs the example with captions and, if installed, a local
  Russian browser voice. Drag the graph or use the slider to vary the point.
  The cube lifts a trace off the board. **К задаче** opens the checkpoint,
  with feedback, a hint and a worked answer. **Конспект** includes a link to
  the full lesson. The link leaves the app only when followed.
- **Рояль** seats the player automatically. Orbit and the bundled humanoid
  rigs have local poses. Unknown rigs use Orbit for this prototype. Arm
  targets follow the latest note on each side, without finger tracking.
  **За клавиши** switches to the player's view. Drag the scene to orbit,
  use the wheel to zoom and double-click to reset the angle.
- Choose the invention title, then both hands, one hand or free play.
  The score follows note onsets, accepts rolled chords and waits on wrong
  pitches. It does not grade timing. Mint shows target keys and gold shows
  held keys. **Ноты** enlarges the current bar. **Демо** plays the supplied
  note events using the local Web Audio monitor. A manual press stops it.
  The letter rows starting at Z and Q play from C3 and C4. Sharp keys are
  on the rows above. The keyboard also accepts pointer and touch input.
- For hardware, use a browser with the desired API on HTTPS or localhost.
  Choose **MIDI → Bluetooth MIDI** for direct BLE notifications, or
  **Системный MIDI** for a system MIDI port, including USB. The latter listens
  to all available inputs. The instrument must send MIDI events. Audio
  streaming alone supplies no key information. Mute the local monitor if
  the instrument already sounds. Disconnect releases the voices.
- Use the VR button in a WebXR browser. Pair the MIDI source in this same
  browser before entering VR. Point a controller and pull the trigger on
  a panel button or a key. The local reference space assumes the viewer
  is already facing forward. There is no physical keyboard alignment,
  headset-to-PC relay, hand tracking or shared performance.
- Progress lives in the current Academy session. No classroom actions,
  answers or MIDI messages are published to the room or a learning backend.

## Source snapshots

- `wotori/simple_math` at `7719f24f95d973f665ad5c376a7baad4609ba8b5`.
  Modules 25–27 of `lib/module-guides.json` inform the new examples and
  short explanations. Checkpoints m25-001, m26-001 and m27-003 keep their
  source prompts, hints, lesson identifiers and numeric answers. The
  choices and short solutions were written for Space.
- `wotori/piano` at `bd274730fd329eb53731152f418e4ba3b0786a56`.
  The port uses the body and keys from `components/GrandPiano/Scene.tsx`,
  the keyboard map from `lib/grand-piano/keyboard.ts`, spelling helpers
  from `lib/music/notation.ts` and packet handling from `lib/bleMidi.ts`.
  It omits the native bridge and account system.
- `src/features/academy/piano/inventions.json` holds the fifteen two-part
  inventions BWV 772–786 from that same library's
  `lib/music/bachInventions/{manifest,events}.ts`. Each row contains an
  onset in ticks followed by pairs of MIDI note and signed duration
  at 384 ticks per quarter. Negative durations identify the left hand.
  The events are unchanged. Metadata adds Russian key names and meters.
  VexFlow renders a practice view one bar at a time from the events.
  It rounds the two short irregular ornaments for display only.
  Original event timing drives playback.
- The per-piece source, engraver and license are preserved in the data
  and available in the piano information panel. The adapted score data
  for BWV 772, 777, 780 and 783 by jeff covey retains
  [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/).
  Other entries are credited to Allen Garvin and marked public domain
  in the supplied library. The room does not fetch external recordings.
- The visual assets include [Orbit and the built-in avatar collection](../public/avatars/defaults/ATTRIBUTION.md).
  The professor is an original procedural character.

## Verification

Run the following from the Core root with Node 22 and Git access to the
pinned Ekza dependencies.

```sh
npm ci
npm run ts:check
npm test
npm run build
node scripts/academy-preview.mjs
```

Open `dist/academy.html` directly for the offline scene. To test permissions
on localhost use `npm run preview` after the build and open the printed
origin at `/academy.html`. The two hash routes use the integrated client.

With Playwright Core and Chromium on the test machine, run
`node scripts/smoke-academy.mjs`. Set `PLAYWRIGHT_MODULE` and
`PLAYWRIGHT_CHROMIUM_EXECUTABLE` for installations outside the project.
The check rejects network dependencies, runs all three checkpoints, tests
two simulated hardware inputs and verifies the cursor order across every
measure. Repeat the connection, note-off, pedal, disconnect and headset
checks with physical devices before shipping.
