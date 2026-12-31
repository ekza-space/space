# Academy prototype

In **Portal Hall** in Space 1, follow the bridges to the islands with the
geometric solids, piano keys or chess rooks. Each has a dedicated arch.
Walk through it, click it or open **Map**. **Visit gate** places you on
the approach bridge. The central plaza is a shared meeting place.
Orbit Isles has its own island marked with cubes.
Leaving the Academy returns you to the room's gate. These links also work
directly.

| Gate | Route | Presence room |
| --- | --- | --- |
| Math studio | `/space/1#academy` | `1/academy/math` |
| Tower Duel | `/space/1#duel` | `1/academy/math` |
| Parabola radar | `/space/1#radar` | `1/academy/math` |
| Grand piano | `/space/1#piano` | `1/academy/piano` |
| Chess museum | `/space/1#museum` | `1/academy/museum` |
| Chess club | `/space/1#club` | `1/academy/chess` |
| Chess Pocket via Games | `/space/1#chess` | `1/academy/chess` |

A single Academy session keeps the canvas and any immersive session alive
across these routes. The offline document uses Orbit and local controls.
Five guided chess games are bundled. The full archive is an optional download.

## Simple Math study hall

Open **Topics** or tap the lesson title. Search by name or formula, read
the notes, play the walkthrough and try one exercise per module. The 28
short examples work locally in Russian, English and Chinese. Only the
link to a full lesson requires a connection and a separate Schyotno login.
Completed modules stay in local storage on this device.

**In the room** counts everyone in the shared math space, including
students in Radar and Tower Duel. The classroom seats up to 12 avatars.
The list shows each shared board with a **Copy to my board** action.
Copying takes a single snapshot. Playback, answers, progress and later
edits stay independent. Students can turn off sharing in the room list.
The preference is stored on the device. Class chat is live and clears
locally when leaving the lecture.

The server accepts `math study` only from a member of `1/academy/math`.
A board holds the curriculum module number, the graph coordinate in
tenths, the 3D toggle and exercise mode. Room entry includes existing
snapshots. Changes use the roster patch channel. Hiding a board sends
a null snapshot. Leaving clears the ephemeral server record.

## Tower Duel on Parabola

Press **G** beside the Math studio arch, select **Башни 3D** in the
lecture hall or open the game through Games or the planet directory.
Each level has two rounds so each player gets a turn in both roles.
Starting at level 2 or 3 skips the earlier rounds. The highest score wins.
The **Разбор** button shows the solution for the current challenge.

- The attacker chooses a route and adjusts b until h(T) matches the
  other tower's beacon. A miss awards the point to the other player.
- The defender sees h(0) and h(1). For h(t) = c + bt − kt², recover
  b = h(1) − h(0) + k. Find an integer beat 1 < t < T where h(t)
  equals the shield height. The first level is linear. The second uses
  a quadratic, and either future root is valid. Play waits for an answer.
- On level 3 the route adds a cubic depth offset. Set both the beat and
  z. The **Сбоку** and **Сверху** projections show height and depth
  respectively. **3D** or dragging the scene restores the orbital camera.
  Use the wheel to zoom, left/right to adjust the beat and up/down to
  change depth. During the attack, arrow keys change b.
- Use **Повтор** to watch the same attempt from a different angle. Each
  result counts once. **Сменить роли** starts the next round.

**С ботом** and **Вдвоём** (one screen) run locally. **Начать с защиты**
lets the bot attack first. **По сети** uses two clients connected to the
same full Rust server. One creates a game, the other selects its number.
Both must confirm each role swap. The server verifies each answer and
clears a game when a pilot leaves. Games have no persistent score.
The shared math roster supplies both avatars online. The standalone
file has no remote roster. The duel uses screen controls outside XR.

To build the portable version and exercise the real multiplayer protocol
after building the sibling server in debug mode, run

```sh
node scripts/academy-preview.mjs dist/towers.html --offline --duel
node scripts/smoke-towers.mjs
```

## Parabola radar

Choose **Перехват** in the lecture hall, select **Тренажёр радара** in
the duel menu or open Parabola from the games shelf. The math
planet is always available, independently of the twelve rental studios.
The online observatory shows your avatar and up to two other students
from the math room. Each pilot has their own clock and answers. The
instrument panel uses touch or keyboard controls outside VR.

The beacon supplies the coefficient a in h(t) = at² + bt + c. Two readings
give c = h(0) and b = h(1) − h(0) − a. Moving the field height H to the left
gives D = b² − 4a(c − H). Place the ring on the graph or use the slider or
arrow keys to schedule a future meeting. Each step is half a beat.

The first two flights wait during calculations. Later ones introduce
an unreachable field, an expired root and a half-beat contact. **Замедлить**
slows the clock fourfold. The laboratory lets you adjust H on a separate
plot and see how many intersections remain. Opening it or switching away
pauses the clock. A missed flight can be rewound to the second reading.
Free flight generates more curves. Local bests use `ekza.parabola.v1`.

To make a standalone game and check the bundled mobile build, run

```sh
node scripts/academy-preview.mjs dist/parabola.html --offline --radar
npm run mobile:offline
node scripts/smoke-offline-worlds.mjs
node scripts/smoke-offline-worlds.mjs --webkit
```

## Avatars and presence

In **Avatars → Built-in**, select a model and press **Wear avatar**.
The online rooms use the current Space selection. VRMs use the normalized
humanoid skeleton for seated poses. Orbit has its own rig. Other readable
GLBs stand beside a seat. A failed model can fall back to Orbit. A private
file picked on this device stays local. Remote clients see the shareable
identity provided by Space, subject to the same approval, account and
availability checks as the hall.

Each room has a separate roster. The lecture renders up to twelve students.
Lesson progress stays local. Close-up views hide bodies to keep the
board and controls accessible. Chess positions
are synchronized. The club overview shows up to four detailed tables and
four waiting avatars. Additional tables use low-detail pieces and figures.
Opening any occupied table resolves both appearances for players and spectators.

## Piano Room

The **Conservatory** interior is the default. Choose **Orbit** in the hall
selector to return to the original open pavilion. The choice is local to
this browser (`ekza.piano.interior.v1`) and lasts for the session if storage
is unavailable. Both interiors use the same practice, seats and live room.
The conservatory uses local procedural geometry and a generated parquet
texture, so it needs no additional downloads in the offline build.

Each online visitor has a grand and a place in the row. Click a grand,
avatar or nameplate to move the camera to that station. **Зал** lists
everyone, with live performers first. Search by name, piece or station
number. The 3D view renders up to five nearby grands and moves along
the row as you change stations. The arrows visit the next or previous
guest. **Мой рояль** returns to your own practice.

Practice starts in private. **Играть для зала** shares the current title,
hand, demo status and key activity with the room. **Завершить эфир** stops
sharing. Visiting another player also ends your broadcast. Listeners see
the active keys and hear only the selected instrument. Muting keeps the
keys visible. Practice works offline with a single grand.

The server scopes subscriptions to the piano room and forwards up to 24
simultaneous notes per performer. The listener synthesizes sound locally,
so timing depends on the network. The room uses no microphone and saves
no performances. Held keys refresh periodically and expire after 2.6
seconds without an update.

## Vibe Piano practice

Open **Библиотека** or select the piece title. Search by title, composer,
catalogue number or language variant. **В Ekza** shows the playable set.
The 334 local entries include 15 inventions, 30 original school lessons,
73 scales and 216 technique exercises. All are also in the offline build.
The other 991 entries open the corresponding Vibe Piano lesson in another
tab. Vibe handles account and subscription checks. No account data crosses
between the services.

**Ноты** opens the scrolling ribbon. Drag to scrub, tap to choose an attack,
or switch to single-bar reading. Set **IN** on the first bar, move to the
last bar and set **OUT**. Both bars are included. Manual play waits for
the selected hand or chord. The demo keeps the written rests and returns
to the first beat. Clear with the cross beside **OUT**. The link button
copies a lesson, hand, tempo and loop for independent practice in Space.
For example, open [bars 3–5 for the left hand](https://space.ekza.io/space/1?piece=bach-invention-01&loopBars=3-5&loopHands=left&tempo=0.6#piano).

The web client fetches the index and exercise bank from `/vibe/v1/` on
demand. A versioned export keeps the room usable when Vibe is unavailable.
To refresh it, review the target revision of `wotori/piano`, update the
pinned SHA in `scripts/sync-vibe.mjs`, and run `node scripts/sync-vibe.mjs`
with a read-only `GITHUB_TOKEN` in the environment. The script uses the
GitHub Contents API, reads literal metadata from manifests and builds
the reviewed CC0 school and public-domain technique generators. It never
imports the private score registry. Regenerate the offline package with
`npm run mobile:offline` and check the counts in the smoke tests.

## Using the rooms

- **Лекторий** opens three Russian lessons. Select the title to switch topics.
  **Объяснение** runs the example with captions and, if installed, a local
  Russian browser voice. Drag the graph or use the slider to vary the point.
  The cube lifts a trace off the board. **К задаче** opens the checkpoint,
  with feedback, a hint and a worked answer. **Конспект** includes a link to
  the full lesson. The link leaves the app only when followed.
- **Рояль** seats the player automatically. Arm targets follow the latest note on each side, without finger tracking.
  **За клавиши** switches to the player's view. Drag the scene to orbit,
  use the wheel to zoom and double-click to reset the angle.
- Choose a piece, then both hands, one hand or free play.
  The score follows note onsets, accepts rolled chords and waits on wrong
  pitches. It does not grade timing. Mint shows target keys and gold shows
  held keys. **Ноты** opens the reading view. **Демо** plays the supplied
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
- Browser progress lives in the current Academy session. Installed local worlds also save study progress on the device. No classroom actions,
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
The practice archive needs no sign-in or history sync.

## Playing with other people

**Вдвоём** opens a fresh board for two people sharing the device. Tap a piece,
then a square. The rotation button changes perspectives. The four promotion
choices appear when needed. **К задачам** closes the game and restores the study.
The current game lasts until the room is closed or a new game is started.

## Museum and online club

Open **Музей** from the club, puzzles or the games shelf. Rotate through
the exhibits with the years, arrow keys or a swipe. Pick a game, drag to
orbit the board, scroll to zoom, step through moves or jump to the key
position and finale. Five games with commentary are bundled in Russian,
English and Simplified Chinese. Watching a game preserves puzzle progress.

**Смотреть с друзьями** opens a screening for up to 12 people. Share the
link with anyone who should be able to join. The host controls time, each
viewer controls their camera, and the next person takes over if the host
leaves. The link expires when the last person leaves. Gallery visitors and
shared viewers use Space avatars. Offline play and solo viewing need no login.

**Клуб** opens the shared hall. Watch occupied tables freely. Sign in with
Ekza Hub to create a table as White or take the second seat as Black.
Your Ekza name, game record and rating are public. The server archives games
after the first move when the game ends. Leaving or losing the connection
counts as a resignation. Games affect Elo after two moves per side. Ratings
start at 1200 with K=24. There is no clock or reconnect reservation.

- `/space/1#museum=archive` lists recent games. Signed-in users can filter
  by **Мои партии**. Open a row to replay or watch together.
- `/space/1#museum=game-42` opens game 42 if available.
- `/space/1#museum=top` lists the top 50 players and their win, draw and loss counts.

In Space the `/chess` namespace shares the main Socket.IO manager. The Rust
server assigns both namespaces the same transport ID. A seat references a
Space roster entry by this ID, never by an editable nickname. Entering the
club connects the chess namespace and leaving it keeps the main socket. Deploy the
matching `ekza-rust-server` with Space. A single server hosts up to 24 games
at once, persists moves in SQLite and sends versioned positions. Guest packages
and the built-in offline library omit the connection. For development, set
`VITE_SOCKET_URL` to the server origin and allow the frontend origin on the
server. From the Space repository root, run the integration test with the two checkouts as siblings.

```sh
(cd ../ekza-rust-server && cargo build --locked --bin server)
node scripts/smoke-academy-presence.mjs
node scripts/smoke-chess-club.mjs
```

For a LAN demonstration of the five bundled screenings, build the club and the single-page client. This mode has no account provider or online seats.

```sh
node scripts/academy-preview.mjs dist/club/index.html --club
(cd ../ekza-rust-server && cargo build --locked --bin chess_club)
../ekza-rust-server/target/debug/chess_club 127.0.0.1 dist/club/index.html
```

Open `http://127.0.0.1:3001/` in two browsers. For a trusted private network,
replace the address in both places with the host's private IPv4 address.
The dedicated demo serves only that HTML and the chess namespace. LAN HTTP
is for playtesting. WebXR and MIDI permissions may require a secure origin.
The larger Chess Pocket archive is always optional.

The embedded build is generated independently with `npm run mobile:offline`.
See [mobile](../mobile/README.md) for the installation and offline checks.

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
  The catalogue follows modules 1–28 of `lib/module-guides.json`.
  Each entry links to its source lesson. Space includes a short interactive
  example per module. Checkpoints m25-001, m26-001 and m27-003 keep their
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
  VexFlow engraves individual bars and assembles visible bars into a scrolling score.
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

Run the following from the Space repository root with Node 22 and Git access to the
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
