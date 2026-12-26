# Academy prototype

From **Portal Hall → Map → Games** open **Math studio**, **Grand piano** or **Chess Pocket**.
Solo routes are `/space/1#academy`, `/space/1#piano` and `/space/1#chess`. A stable session across
the three hashes keeps the canvas and any immersive session alive. The same
world and controls run in the portable file with Orbit. The standalone
preview runs offline without a host menu, account or room server. The full
chess archive has an optional download. The five guided games are bundled.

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

## Chess Pocket

Open **Шахматы** and select a piece, then a square. You can also type two
coordinates such as `b3`, `b8`. The table takes you to the last three plies of
a recorded game. Find two moves for one side, with the recorded reply between
them. Mint dots mark legal destinations and red rings mark captures.
**Подсказка** selects the source piece. **Показать ход** draws a gold arc.
The final position shows how the pieces support one another and give check.
A different legal move keeps the position intact. There is no engine evaluation.

**Вся партия** opens the full replay. Scrub or use the arrow keys to step.
**Вслепую** hides the pieces. **Угадать ход** turns the next ply into a quiz.
**Партии** switches puzzles or opens the archive. From **Весь архив** you can
load the pinned repository file on demand, or select the matching local
`archive.sqlite.gz` or exported SQLite file. The file stays in the browser.
Search by Latin surnames, event, year or numeric game ID. Choose an archive
game before entering VR. In VR you can play on the board, request a hint,
change puzzles, step through a game or return to the other rooms.
There is no sign-in, online opponent, history sync or Cardputer pairing.

## Source snapshots

- [Chess Pocket](https://github.com/wotori/chess-pocket/tree/694186432032dc2184f58881889944d8c70fc471)
  supplied the position replay and local archive logic. See
  [code license](../src/features/academy/chess/Chess-Pocket.LICENSE).
  The five main lines are Chess Pocket IDs 47538, 25263, 63921, 37523
  and 12716. The 79,921-game catalog comes from the same
  [snapshot](https://github.com/wotori/chess-pocket/blob/694186432032dc2184f58881889944d8c70fc471/data/SOURCES.md)
  compiled from PGN Mentor. Third-party data is separate from the MIT code.
  `chess.js` validates the moves. The SQLite reader is loaded only when
  requested in the integrated build. Both import paths verify the file
  before opening it. The lessons and 3D models are original to this scene.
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
origin at `/academy.html`. All three hash routes use the integrated client.
To start the portable file in the chess room, run
`node scripts/academy-preview.mjs dist/academy.html --chess`.

With Playwright Core and Chromium on the test machine, run
`node scripts/smoke-academy.mjs`. Set `PLAYWRIGHT_MODULE` and
`PLAYWRIGHT_CHROMIUM_EXECUTABLE` for installations outside the project.
The check rejects network dependencies, runs all three checkpoints, solves the Morphy combination on the 3D board, tests
two simulated hardware inputs and verifies the cursor order across every
measure. Set `CHESS_POCKET_FILE` to the archive path to include the SQLite
import and search test. Repeat the connection, note-off, pedal, disconnect and headset
checks with physical devices before shipping.
