# Game portals

[Build your first game](https://github.com/ekza-space/space-games/blob/main/docs/first-game.md) · [Play Nightshift](https://space.ekza.io/space/1#nightshift) · [Review a release](https://github.com/ekza-space/space-games#review-and-publish)

The [Ekza Apps roadmap](ekza-apps.ru.md) covers the Kids maths pilot, release permissions, learning history and shared application services.

## Publish a community game

Open [Map → Games](https://space.ekza.io/space/1#games). The community shelf
shows approved games. Each has a stable address `/space/1#game/<id>`.
The **⋯** menu shows the author repository, an abbreviated build digest
and the way back. The normal online client also links to the source revision.

| Owner | What changes for a new game |
| --- | --- |
| [Game author](https://github.com/ekza-space/nightshift) | Source, assets, licence notices and a self-contained HTML release in the author's own repository |
| [Game SDK](https://github.com/ekza-space/space-game-sdk) | Supplies `connectGame`, an HTML starter, a React Three Fiber template and a packager |
| [Catalog maintainers](https://github.com/ekza-space/space-games) | Review one proposed listing, merge it into the catalog or revoke a release |
| Space | Resolves the ID at runtime, checks integrity, starts the frame, stores a local save per release and handles exit |

1. [Create a game](https://github.com/ekza-space/space-game-sdk#first-html-game).
   Bundle all code, assets and notices into one UTF-8 HTML file up to 16 MiB.
   Reserve the top-left 52 CSS pixels plus the safe area for the Space menu.
   Package it using `npx ekza-game pack --html game.html --id moon-garden --title "Moon Garden" --out published`.
2. Commit source and artifacts together. Push the commit to a public GitHub
   repository. [Submit a game](https://github.com/ekza-space/space-games#submit-a-game)
   using the manifest URL pinned to a full commit SHA. Open a pull request
   changing only `catalog.json`. Updates require a new review.
3. An administrator follows the [review checklist](https://github.com/ekza-space/space-games#review-and-publish).
   Check the exact PR head using trusted review tools, inspect the source and licences,
   and playtest the release before merging. Restrict write access to maintainers
   and protect the catalog's main branch when independent approval is required.
4. The shelf refreshes on open, focus, visibility changes and every 90 seconds
   while visible. A new play request checks the catalog again and verifies the
   SHA-256 digests of the manifest and HTML. GitHub cache propagation can
   delay changes. Delisting or revoking a release blocks future launches once
   the change is visible. Active sessions continue.

### Trace a real release

1. [Nightshift v1.0.0](https://github.com/ekza-space/nightshift/tree/v1.0.0) bundles its scene, controls, Orbit Kitten, credits and the [SDK v0.2.0](https://github.com/ekza-space/space-game-sdk/tree/v0.2.0) bridge into one HTML file.
2. [The catalog](https://github.com/ekza-space/space-games/blob/main/catalog.json) records the manifest URL at the full game commit and its digest. Publishing a tag in the author's repository alone leaves this selection unchanged.
3. [The shelf](../src/features/game-portals/PublishedShelf.tsx) lists reviewed IDs. [The resolver](../src/features/game-portals/registry.ts) fetches the catalog again and checks the selected release before each launch. The shareable link for this listing is [#game/nightshift](https://space.ekza.io/space/1#game/nightshift).
4. Space supplies a private message port to the running frame. [The arena adapter](../src/features/game-portals/arena.ts) handles the additional Nightshift messages. A community author can use the same distribution path with the standard capabilities below.

### Boundaries

The URL selects an ID. Only the fixed catalog selects release URLs. The client
rejects redirects and omits credentials. It unloads the hall renderer, starts an
opaque-origin `srcDoc` iframe with scripts enabled and installs a restrictive CSP
before author markup. Each visit uses its own MessageChannel. The standard
contract includes language, exit and up to 64 KiB of JSON save data per release
on this device. A new release starts with a separate save. Authors should plan
for missing storage. The sandbox alone cannot guarantee acceptable performance
or content. Review each release and retain the host exit.

### Reviewed learning apps

[Ekza Kids](https://space.ekza.io/space/1#kids) and the Games catalog open the
same verified SDK 0.3 builds. The island has no public chat or player roster.
Its four permanent doors use [stable IDs](../src/features/kids/courses.ts)
and require a reviewed Kids grant for the exact release. Each frame has a direct
return to the island. A game never receives a sibling game's save.

| Door | Repository and catalog ID | Resumes |
| --- | --- | --- |
| [Letters](https://space.ekza.io/space/1#kids/letters) | [letter-isles](https://github.com/ekza-space/letter-isles) · `letter-isles` | 33 Russian and 26 English letters, four activities per letter and mixed practice |
| [Maths](https://space.ekza.io/space/1#kids/math) | [counting-islands](https://github.com/ekza-space/counting-islands) · `counting-islands` | Current problem across twelve lessons |
| [Match Pairs](https://space.ekza.io/space/1#kids/memory) | [logic-islands](https://github.com/ekza-space/logic-islands) · `memory-islands` | Card positions, matched pairs and open cards |
| [Patterns](https://space.ekza.io/space/1#kids/patterns) | [logic-islands](https://github.com/ekza-space/logic-islands) · `pattern-islands` | Puzzle seed, step and selection |

Guest checkpoints stay on the device. The guest importer reads the two reviewed
Letter Isles releases (1.1.1 and 1.0.1), the previous maths save and each game's
own win counter. The old pair and pattern games kept only wins. New rounds
can resume mid-game and each win counter stops at 999. Legacy records remain
intact. Importing into a profile requires a choice in each game. Choose the
profile copy on a second device to continue an existing cloud lesson.
The menu reads each built-in course for the signed-in profile and prioritizes
pending local writes. Additional reviewed apps fetch remote state on launch.

#### Submit a learning app

1. Package a self-contained game and use the [frame API](https://github.com/ekza-space/space-game-sdk#readme).
   Call `save(snapshot, { progress, practice })`. Send an object up to 64 KiB,
   a summary with completed and total lesson counts, active flag and resume
   label, and one optional practice record per completed attempt. Maintain a
   stable UUID v4 when retrying the same attempt. Emit the summary on startup
   to display imported checkpoints. The game owns its private snapshot format.
2. Submit the pinned manifest with a [course declaration](https://github.com/ekza-space/counting-islands/blob/main/app.json)
   using [space-games](https://github.com/ekza-space/space-games). The release
   must be reviewed again on each update, including the requested permissions
   and suitability for children. An approved learning app appears in **Kids →
   My lessons** and opens at `#kids/app/<id>`. A custom 3D door is optional.
3. For members Space calls the [Registry API](https://github.com/ekza-space/ekza-registry/blob/main/docs/space-apps.md).
   Profile, app ID, source repository and schema identify a private save.
   Schema 1 requires compatible updates. Changing repositories starts a new
   namespace. Never rely on the client-reported practice score for a public ranking.
   The frame has no general network access or account credentials.

Space queues writes, keeping up to 32 unsent snapshots on the device. Long
outages can truncate offline attempt history. The latest checkpoint takes
priority. Concurrent saves prompt the player to choose a version. The
Registry retains up to 1,000 attempts per profile and app. The history API
returns the latest 100.

The existing [Nightshift](nightshift.md) gate, `#nightshift` and squad links
resolve the catalog ID `nightshift`. Only this ID from `ekza-space/nightshift`
gets pointer lock and the validated arena adapter. Space retains the socket and
reconnect ticket. Ordinary listings cannot request account, wallet, avatar or
arena access. A dedicated 3D gate, privilege or new server simulation still
requires a separate integration. Offline restricted guest builds have their
own navigation policy and do not query the public catalog.

### Rehearse locally

Use Node.js 24 and trusted sibling clones of `space`, `space-games`,
`nightshift` and `ekza-rust-server`. Build the server with
`cargo build --locked --bin server`, run `npm ci` in Space and then run

```sh
node scripts/preview-game-catalog.mjs
# To include additional reviewed local games
node scripts/preview-game-catalog.mjs --repo ../moon-garden
```

Open the printed loopback address. The preview has temporary room data and
loads verified Git objects from the supplied local game clones. Use
`EKZA_GAME_CATALOG_DIR`, `EKZA_NIGHTSHIFT_DIR` and `EKZA_ROOM_SERVER_DIR`
for nonstandard paths. After changing the local catalog, press Enter in the
preview terminal and refocus the browser. The client stays loaded. Stop with
Ctrl+C. Only a loopback rehearsal build enables this mirror.

For an automated check, install the Game SDK checkout alongside Space and run
`npm ci` there. Serve a normal Space build locally with `npm run build` then
`npm run preview -- --host 127.0.0.1`. Run `node scripts/smoke-game-catalog.mjs`
in another terminal. It packages the SDK starter and simulates GitHub responses
in Chromium. It tests admission, save/restore, revocation of a stale card,
tamper rejection and retry within one page lifetime. Set `BASE`, `EKZA_GAME_SDK_DIR`,
`PLAYWRIGHT_MODULE` or `PLAYWRIGHT_CHROMIUM_EXECUTABLE` as needed.

## OMOBA practice

[Open OMOBA](https://space.ekza.io/space/1#omoba) or select **OMOBA** on the
Portal Hall map. The hall and its room presence unmount before the arena
starts. The lobby previews your Space avatar. **Play** starts a local 5v5
practice match. Arrow keys move, Q/W/E/R use skills, Space attacks and
1–7 start new rounds as different classes. On touch screens use the stick,
ability buttons and game menu. Exit with the arrow or **Leave game** to
return to the same gate. There is no matchmaking or persistent match state.

## OMOBA trust and data

The browser client is a reviewed first-party build served from the Space
origin. It has the privileges of other code served there. Keep untrusted
community games on the existing isolated experience player. Never use a
room-provided URL to configure a trusted portal.

Space sends one self-contained GLB with a size limit of 8 MiB after motion
and scale adjustments. Built-in models and verified public CC0 Hub entries
are eligible. Private, purchased, local and custom URL models stay in Space.
Their owners can use Orbit. A failed transfer leaves the default class hero
in the game. The message carries no account ID, nickname, file URL, login
token or wallet. Class, combat and bots remain under the control of OMOBA.

## Extending the first-party OMOBA integration

1. Register a reviewed game descriptor in `src/features/game-portals/portal.ts`
   with a fixed entry URL, fallback link, credits and stage art. Choose a
   room hash and gate in the Hall navigation and route it in `useSpaceGame`.
   Use the external flag to free the Space renderer and set the return gate.
2. Supply `BUILD_INFO.json` next to the game entry with `ekzaGame: 1`.
   A separately hosted game must explicitly allow the Space origin to
   embed it, allow cross-origin reads of the manifest and check the exact
   parent origin. Never weaken a partner site's general framing policy.
3. Accept `ekza.game.start` version 1 once from the expected parent and
   game ID. Read the transferable avatar buffer and reply through the
   transferred MessagePort with `{type:"ready",avatar:true}` after applying
   the model, or false for the default hero. Send `error` on startup failure
   or `exit` to leave. Space handles timeouts, teardown and navigation.
   The game cannot supply a redirect through this channel.
4. Test entry, focus, invalid avatars, failure, retry and return. The OMOBA
   [receiver and build guide](https://github.com/o-moba/omoba-bevy/blob/4f0cb7e0543e0fa55df8fe7d798ce8fd91d0a9a5/docs/browser-practice.md)
   shows how to mount the scene and keep the original class abilities.

## Running and updating OMOBA

The [preview release](https://github.com/o-moba/omoba-bevy/releases/tag/space-browser-0.50.0-preview.1)
is pinned in `scripts/omoba-package.mjs`. Its source commit, archive and
manifest digests are reviewed together. Vite downloads the archive on
the first local portal request or site build, checks it before extraction
with the system tar tool, then checks the inventory and every file.
The ignored cache is `public/games/omoba`. Offline guest builds skip the
package. The Space landing page does not preload the arena.

To update the package, review a clean browser practice release, change the
three pins and archive URL, and move the previous cache out of `public`.
Modified caches fail verification. Preserve licenses and attribution.
Run `npm run ts:check`, `npm test` and `npm run build`. Start the preview
and run `BASE=http://127.0.0.1:4173 node scripts/smoke-omoba.mjs` with
Chrome and Playwright installed. Set `PLAYWRIGHT_MODULE` for a shared
installation. The test exercises the compiled game and a return to the
gate. Run `node scripts/smoke-portal-hall.mjs` for the WebKit walk-through.
