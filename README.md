# ekza core

Ekza Core is the web client foundation for building social 3D worlds: React, Vite, React Three Fiber, Rapier physics, Socket.IO realtime presence, Solana wallet/profile integration, and NFT-driven avatar models. The current app is a client runtime for spaces, cosmos navigation, cube world selection, chat, and multiplayer movement.

<img src="https://ipfs.io/ipfs/Qmb64btGXcLwaW6kLJgxQYLJRV6VDsdYTcP1pys3GxsGwT" width="800">

## Architecture

- `src/components/ekza.tsx` is the app shell. It composes scenes, navigation, mobile controls, and chat UI.
- `src/engine/` is the transport- and chain-independent world runtime boundary: input frames/stores, R3F/Rapier viewports, player simulation, and portable pose contracts.
- `src/components/player.tsx` adapts the engine player controller to Space avatar presentation; `src/features/realtime/useRealtimeMovementPublisher.ts` separately adapts engine poses to Socket.IO.
- `src/features/profile/useUserProfile.ts` loads the Solana profile and resolves the selected NFT avatar model.
- `src/features/realtime/useRoomSession.ts` owns the Socket.IO connection, membership, remote clients and movement events. `useRealtimeSession.ts` supplies the full site's account and wallet adapters.
- `src/features/chat/useWorldChat.ts` normalizes chat payloads and manages chat logs plus in-world bubbles.
- `src/features/scenes/sceneConfig.ts` centralizes scene constants, keyboard mapping, and performance budgets.
- `src/features/world-builder/` manages room drafts, revisioned edits, level validation and placement of decorative or solid objects.
- `src/assets/avatarAssets.ts` centralizes IPFS, Arweave, HTTP, and NFT avatar model URL resolution.
- `sdk/` contains the Anchor client wrapper for the Solana user profile program.

## Ekza accounts and approved avatars

Guests meet immediately in the portal hall. Each Space tab has its own
presence and starting spot, even if another tab uses the same Hub account.
Entering a solo game leaves the public room until you return. Run
`node scripts/smoke-multiplayer.mjs` or add `--webkit` for touch devices.

Guests can wear any built-in avatar and preview Hub models. **Avatars → Sign in**
opens Ekza Hub for email sign-in and approval of the Space code. Verified
accounts can wear Hub models and use imports. A private wardrobe stores the
chosen catalogue ID across devices. A saved ID grants no purchase or edit rights.
See [migration, trust boundaries, verification and rollout](docs/space-account-migration.md).
The [browser module of the Ekza TypeScript SDK](https://github.com/ekza-space/ekza-stellar-sdk/tree/b5e4064a9f5bb477ea1bfe0069d62ed8ab5401d9/src/web)
is available as `@ekza/ts-sdk/web` from the Git commit pinned in this project.
The full client shares verified model downloads between the local player and nearby players.
The guest-only build includes bundled avatars and excludes this SDK.

## Planet rooms

In Portal Hall choose **Planets** or open `/space/1#planets`. Twelve public
studios are available for a free hour each. Rent one per browser without a
wallet or sign-in. Open **Paint wall**, draw and choose **Save to wall**.
Visitors see each saved revision and can enlarge it with **View wall**.
**Invite** shares a public address like `/space/1#planet=1`. A link always
opens the current rental in that slot, even after a change of renter.

The browser holds the editing key in local storage. Losing it, changing
browsers or using private browsing can prevent recovery. Other tabs with
that key can edit too. Conflicts keep the sketch available for PNG export.
Choose **Furnish** to place up to 18 pieces from **Orbit Living**. Select
a piece to drag, rotate or remove it. Undo works before **Save room**.
The wall and layout share a revision. Visitors see saved changes, and the
server keeps both across restarts under `DATA_DIR/planet-demos/`. Expiry
or **End rental** clears both. Export a PNG to keep the painting.

The same shelf is available in Room Builder to owners and editors, using
the room's normal persistent save. The eight starter models are free under
[CC0](public/room-props/LICENSE.txt). A priced placement needs a matching
Hub account licence on the server. No checkout is offered. To import a
reviewed collection run
`node scripts/sync-space-props.mjs <hub-checkout> <rust-checkout>`
from Core, then ship the room server before the client. Keep existing IDs
and their model hashes stable so saved rooms remain readable.

Demo slots are separate from the test mint on Solana Devnet. The SOL sale
announcement is informational. Rentals never reserve a sale slot, invoke
the wallet, or grant rights in an NFT space. The separate restricted guest
build has no planet access.

For a local preview, build the sibling Rust server with
`cargo build --locked --bin server` in `../ekza-rust-server`, then run
`node scripts/preview-planets.mjs` here. It uses temporary room files and a
local supply fixture. Run `node scripts/smoke-planets.mjs` for protocol checks
and `node scripts/smoke-planet-browser.mjs` for Chromium and mobile WebKit
with Playwright and the browser binaries available.

## Usage dashboard

[Pulse](https://space.ekza.io/admin) shows anonymous world visits, active time,
peak concurrent sessions, transitions and device categories. See the [analytics
guide](src/analytics/README.md) for access, metric definitions and retention.

## Language

Ekza Space supports English, Simplified Chinese and Russian. Use the globe in
Portal Hall to select a language. The first visit follows the browser's
preferred languages, with English as the fallback. The selection is saved
locally. A link such as `/space/1?lang=zh#duel` opens that page in Chinese
without overwriting the saved preference. Use `en`, `zh` or `ru`.

Switching languages reloads the scene to rebuild the 3D signs, diagrams and
lesson content. Choose a language before joining a match. Player names, chat
messages and custom world data stay as entered. Lecture captions work without
a speech engine. Narration uses a matching local voice when available.

Keep new UI strings in `src/i18n/messages.json` using the source text as
the key and the other two languages as values. Use numbered placeholders
for dynamic values. Keep route IDs, input actions and network data independent
of display text. Run `npm test` to validate the catalog and placeholders.

## Mobile apps

See [iPhone and Android builds](mobile/README.md) for packaging, signing and device checks. Both apps load the deployed web client.
See the [release checklist](docs/mobile-production-checklist.md) and [room backup and rollback instructions](docs/room-rollback.md).

## Portal Hall

[Space 1](https://space.ekza.io/space/1) opens the shared EKZA hall when the
room has its original empty grass environment. Published room objects, the
room designer, Studio previews, reviewed guest builds and other spaces keep
their own scenes. Direct links launch the requested game without loading the hall.

Walk through the central **Random World** portal, click it or press **E** to enter
one of 11 destinations at random. The last roll is excluded on the next
trip in the same tab. Only destinations that open directly are eligible.
Orbit Isles opens at Mint lagoon. Server invitations and downloaded releases
are excluded.

Follow the bridges to visit individual worlds or choose one on **Map**.
**Enter** opens the selected destination immediately. **Visit gate** places
your avatar on its approach bridge. The eye switches between third and first
person. Desktop shortcuts include M for the map, V for the camera, E for the
nearby destination and WASD or arrow keys to move. Hold either **Shift** key
while moving to sprint at 1.65 times walking speed. Release it to walk again.
Other players see the running animation. Avatars without a dedicated run
use a quicker cycle derived from their walk. The EKZA menu contains
the account and room controls. **Surprise me** takes players to an unexplored
approach without launching anything. Checkmarks on the map track the 14
directions in local storage, separately from world and account saves.

Each portal has its own animated material in `gatewayShaders.ts`. The hall
uses the original panorama screens behind the effects. Only the Reef mirror
renders a second view, up close at 256px on mobile or 512px on desktop.
System reduced motion stops the shader clock. Opening the map hides the
surfaces and stops the reflection pass.

Walk through Dunes or Amethyst to open Sun Vault or Petal Pop directly.
At the other original gates, use **E** for the main destination or **Play** /
**G** for a short game. **Map → Games** or `/space/1#games` opens the shelf.
With a game open, the grid button returns to all games.

| Gate | Destination | Game and direct link | Objective |
| --- | --- | --- | --- |
| Isles | Orbit Isles · personal worlds and public Sandbox | [Light Loop](https://space.ekza.io/space/1#game=circuit) | Trace a path over all 17 tiles |
| Forest | Fablewood and Pine Run | [Glow Echo](https://space.ekza.io/space/1#game=lanterns) | Repeat three firefly patterns |
| Dunes | Sun Vault | [Sun Vault](https://space.ekza.io/space/1#game=vault) | Push two boxes onto seals |
| Stellar | Computronium or walk on to Horizon | [Starfall](https://space.ekza.io/space/1#game=starfall) | Catch seven stars |
| Relay | Servers and Bloom Garden or walk on to Lagoon | [Rush Post](https://space.ekza.io/space/1#game=courier) | Deliver three parcels in 45 seconds |
| Amethyst | Petal Pop | [Petal Pop](https://space.ekza.io/space/1#game=bloom) | Open all nine flowers |
| Reef | Sky Trail editor | [Tide Hop](https://space.ekza.io/space/1#game=tide) | Cross the crabs' path to the flag |
| Horizon | Sunset Rise | [Solar Dash](https://space.ekza.io/space/1#game=dash) | Dodge cones and jump rails |
| Lagoon | Ice Run | [Ice Drift](https://space.ekza.io/space/1#game=frost) | Slide through four crystals |

Press **Play** to start. Use the arrow keys or WASD to move and Space for
the action shown. On touch screens use the direction buttons or tap the
board. Escape pauses a round. Leaving discards an unfinished round.
Only the best winning result is saved per device and game.
See [adding an arcade game](src/features/arcade/README.md) for module boundaries.

**[Ekza Education](docs/education.md)** distributes personal practice questions across opt-in machines. A learner can thank the contributor, and their profile shows points and output tokens.

**[Agora and virtual tutors](docs/teachers.md)** (`/space/1#agora`) adds a walkable philosophy island. Open the Oracle with E, or select AI in math and piano. A presenter can run a local or hosted model while visitors watch the same conversation.

The [Academy](docs/academy.md) adds three islands with their own bridges in
**Portal Hall**. Walk in, click an arch or choose it on **Map**. **Math studio**
(`/space/1#academy`) has interactive calculus lessons. **Grand piano**
(`/space/1#piano`) supports MIDI and fifteen Bach inventions. **Chess club**
(`/space/1#club`) opens a walkable room. Move with WASD, arrows or the touch stick, hold Shift to run and drag to turn. Press E near a table or click it to sit or watch. Top view and the list offer direct access. Seats stay fixed across screen sizes and changes to other tables. **Chess Pocket**
(`/space/1#chess`) opens the tactics table with five annotated games and an
optional archive. Each room uses your selected avatar and supports WebXR.
The [mobile apps](mobile/README.md) include all three local worlds on first launch.

**Parabola · Башни 3D** (`/space/1#duel`) is a two-player algebra duel.
Press G by the Math arch or select the game from the lecture hall,
planet directory or Games. Alternate between attack and defense on a line,
a parabola and a curve with cubic depth. Play against the bot, pass one
screen between two people or create an arena on the full Rust server.

**Parabola · Перехват** (`/space/1#radar`) is a solo trainer in the lecture
hall, the duel menu and Games. Take two radar readings,
solve for the flight curve and place a catcher at a future intersection.
The five missions and the free-flight generator also run offline.

[Nightshift](https://space.ekza.io/space/1#nightshift) is a solo first-person game.
Select **Map → Nightshift** or walk down the straight bridge behind the starting
point to its amber portal. **Map → Visit gate → Nightshift** puts you on the
approach, facing the gate. Leaving a round returns you to the same approach.
You can also launch from **Map → Games** or watch the
[preview on ekza.io](https://ekza.io/#nightshift). Choose **Deploy** to begin.
On Pier 09,
eliminate all five guards or hold the amber uplink for three continuous
seconds before the 105-second timer expires. The radar points north. It
marks the uplink, nearby guards and guards who have just fired or taken a hit.
The round runs locally and ends when you leave.

Tap **Orbit Kitten** during the briefing to play the original *Hop and Hello*
jump. The kitten follows you, checks for a clear line of sight and interrupts
one guard's fire at a time. The mint dot on the radar is your ally. A mint
ring marks the interrupted guard. Only your own shots and grenades can
eliminate guards.

The model is a reduced copy of `models/orbit-kitten/Orbit-Kitten.glb` from
`ekza-visual-development` (87ee065). Run `node scripts/prepare-orbit-kitten.mjs`
with that sibling checkout or pass the source GLB path. The script rebuilds
the bundled model. The vest, insignia and scoped rifle attach in the game.

Move with **WASD**, sprint with **Shift**, jump with **Space** and look with
the mouse. Hold a mouse button to turn if the browser blocks pointer lock.
Use left click to fire, right click to aim, **1 / 2** to switch between the
AK-47 and AWP, **R** to reload and **G** to throw a grenade. On touch screens
use the left stick, swipe to look and drag the fire button to track a target.
**Esc** or the pause button opens **Portal Hall** and sound controls.
Run `npm test` for simulation checks and `node scripts/smoke-nightshift.mjs`
with the local room server binary and Playwright Chromium and WebKit to
exercise both input paths on a temporary server.

**Fablewood** opens at `/space/1#forest`. Walk over three Rosecaps, three
Honeybells and three Moonveils, then find the golden Sun crown on the hill.
Butterflies mark ripe patches. A picked patch regrows in 60 seconds.
Tap **Water** or press **E** nearby to speed this up, then walk away and
return. The top-right map turns with the camera and shows the river, trails,
bridge, remaining mushrooms and the purple portal. Tap the compass below
it to face the next find. Tap the map to face the exit. The portal sits
beside the meadow entrance. Walk through or tap it to return to the
Fablewood gate in Portal Hall. **Hall** and **Esc** work anywhere.

Open the basket for the field guide, a sound switch, travel to the meadow
or lookout and the original Pine Run course (`/space/1#run=pines`).
The single-player basket, regrowth timestamps and earned crown count live
in browser storage under `ekza.fablewood.v1`. They stay on this device,
separate from room edits and world saves. Starting another round keeps
the trophy count. With storage disabled, progress lasts for the visit.

**Servers** accepts Ekza room numbers, shared Space URLs and HTTPS invitations.
An external game opens separately after the player confirms its host. It does
not receive the Space socket, account or wallet. Players may pin up to 12
room numbers and server origins on this device. Invitation paths and tokens
are excluded from pins. There is no public server registration in this build.

The hall owns navigation and shared movement. See `src/features/portal-hall`.
The route table dispatches to an independent game scene and physics world,
a listed release through ExperienceHost, or a room invitation. The trail
courses are read-only sessions. A game's exit restores the hall. Only one
WebGL canvas is mounted. Run `node scripts/smoke-portal-hall.mjs` with the
same disposable room server and WebKit setup used for Sky Trail.

The two bundled GLBs come from the EKZA Portal Hall game kit. The visual
model uses the original resolution for Worlds (JPEG quality 88), lossless
nearest-filtered finish tables and Meshopt compression (gltfpack 1.3 with
`-cc -ce ext -vp 16 -vtf -kn -ke -km`). Keep the physics file untransformed.
If re-exporting, copy the Lobby feet and trigger extents from PortalHall.json
into layout.json and run the model alignment tests.

## Build together in the public Sandbox

In Space 1, **Orbit Isles → Public Sandbox** opens `/space/1#world=3`. Guests can add and
remove each other's blocks without signing in. Use **Invite friends** to
copy the live address. **Saved on server** confirms that all your submitted
edits have been stored. An unavailable server leaves the map read-only.
The landing strip stays clear, and restoring cells to the original terrain
frees space within the 2,048-cell limit. Undo and reset are personal tools.

The public map starts from the blank seed. To resume an existing local or
account draft, choose **Public Sandbox → Open my Blank canvas** or visit
`/space/1#world=3.mine`. Neither opening nor remixing a snapshot publishes
anything to the public map.

With the sibling Rust server built locally, run `node scripts/smoke-sandbox.mjs`
and `node scripts/smoke-sandbox-browser.mjs`. The latter uses Chromium and
WebKit to verify the terrain both visitors actually see.

## Build your own Orbit Isles

Choose a personal world under **Orbit Isles** in the hall, select **Build world** in another room or [open Mint lagoon](https://space.ekza.io/space/1#world=1).
Use the title at the top to switch between **Mint lagoon**, **Petal peaks**
and **Blank canvas**. Each is a separate personal sandbox. You keep the
avatar selected in the room. These builds never edit the shared room.

| Action | Phone | Desktop |
| --- | --- | --- |
| Move and jump | Stick and Jump | WASD and Space |
| Look and zoom | Drag and pinch | Drag and scroll |
| Place | Pick a material and tap a face | 1–7 and left click |
| Remove | Pick the eraser and tap | Right click or X and left click |
| Undo and redo | Top arrows | Top arrows or Ctrl/Cmd+Z and Shift+Ctrl/Cmd+Z |

Build on the top, side or bottom of an existing block. The glowing landing
pad is protected. Use the home icon if you get stuck. Each world holds
2,048 changed cells in a 33 × 33 × 20 volume. Restoring the original block
frees a cell. Resetting a world is undoable until the editor closes.

Guests save on this device. **My worlds → Connect Ekza** and **Save to
account** start private sync for the chosen world. Let **Cloud saved**
appear before opening on a different device. On a conflict, copy a
snapshot before choosing which version to keep. **Share or open world**
offers a permanent snapshot containing the edits. **Publish world** in
My worlds creates a separate link you can update or disable. **Remix**
copies a guest world into your corresponding slot after confirmation.

World data lives in `src/features/orbit-isles`. Keep template v1 and
palette indices stable when adding new worlds. Test with `npm test`
and `node scripts/smoke-trail-cloud.mjs --worlds` using the same local
browser and room server setup as Sky Trail. Registry requires migration
`202612220002_orbit_isles.sql` and the server requires `spaceWorld`.

## Build and play Sky Trail

In the regular web or mobile client, select **Map → Sky Trail** in the hall,
open [the editor](https://space.ekza.io/space/1#build) directly or select
**Build trail** in another room. No wallet is required.

1. Pick **Path** and fill the glowing gap. Drag to build, tap to decorate,
   or focus the grid and use the arrow keys and Enter. **Raise** cycles through
   three heights. **Erase** removes the item first and then the tile.
2. Press **Play**, collect all the stars and reach the ring. Move with WASD,
   arrow keys or the joystick. Use Space or **Jump** on raised routes.
3. Try **Layout** to start with a different challenge or a blank grid.
   **Undo** restores the previous layout within this session.
4. **Share → Copy** produces a fixed, playable copy. A browser opens the
   link directly. In either phone app, paste it into **Share → Play a
   friend’s trail**. Use **Remix** to replace your own draft after confirmation.

**My islands → Connect Ekza** gives you a code to confirm in Ekza Hub.
Choose **Save to account** once per island to copy a local draft to your
account. Wait for **Cloud saved** before switching devices. Connect the
same account in another browser or phone to resume. Saves are private,
one per room, up to 100 per account. If both versions changed, compare the
two previews and pick one. Copy a snapshot first to keep both versions.

**Publish island** creates a playable link. Anyone with the link can
play and remix the published version. Edits stay private until **Update
link**. **Disable link** stops future opens. Friends retain any copies.
**Share → Copy** still encodes a fixed grid in the URL and works offline.

Guest drafts and pending edits live on this device. Clearing app or site
storage removes local copies. Personal drafts and runs do not send room
edits or gameplay poses to other players. Room Builder permissions and
the separate reviewed guest build are unchanged.

The feature lives in `src/features/sky-trail`. Run `npm test` for the model
and `node scripts/smoke-sky-trail.mjs` for the Chromium and WebKit scenarios.
Run `node scripts/smoke-trail-cloud.mjs` for account import, cross-device
sync, publication and revocation against a disposable Registry fixture.
The browser test uses the [local Rust server](docs/mobile-production-checklist.md#повтор-локальных-проверок),
Playwright Core with both browsers, and temporary data. Set `PLAYWRIGHT_MODULE`
or `PLAYWRIGHT_WEBKIT_EXECUTABLE` if using external installations.

## Try First Jump locally

Run `node scripts/preview-guest.mjs` from this directory with Node 25,
the project dependencies installed and the [sibling Rust server built](docs/mobile-production-checklist.md#повтор-локальных-проверок).
The command prints a loopback URL. Open it in a browser, then move with WASD
and jump with Space. Jump onto the blue step, turn left at the wall and
jump to the gold platform. On touchscreens use the stick and Jump.
Select ↺ Start to try again. Ctrl+C ends the preview and removes its
temporary data. The preview uses a local mock RPC and two temporary rooms.

For a separate [guest build](docs/guest-build.md), pin the reviewed room
revisions. The normal site and the editor remain available with the default build.

## Configure

```bash
npm install
npm run dev
```

Useful scripts:

```bash
npm run ts:check
npm test
npm run build
npm run preview
```

Environment variables:

- `VITE_SOCKET_URL` - optional Socket.IO server URL. The full site defaults to the Vite proxy in development and `https://wss.ekza.io` in production. Guest builds default to their own origin at `/guest/socket.io`.
- Space currently runs on Solana `devnet` only. Stale `mainnet-beta`/`testnet` preferences and unsupported `VITE_SOLANA_NETWORK` values are reset to devnet before providers mount.
- `VITE_SOLANA_RPC_URL_DEVNET` - optional custom Devnet RPC endpoint. The legacy generic `VITE_SOLANA_RPC_URL` is intentionally ignored, so an old Mainnet endpoint cannot sit behind a Devnet label.
- `VITE_SPACE_PROGRAM_ID` - `solana_ekza_space` program id. Defaults to `2WtuXG6AX3erRp6eK5WiSTEEBec5zprQ7qLyLENfMQEH`.
- `SPACES_SITE_URL`, `SPACES_ROYALTY_BPS` - server-side, used by `api/meta`.
- `VITE_IPFS_GATEWAY` - base URL for IPFS assets. Defaults to `https://ekza.mypinata.cloud/ipfs/`.
- `VITE_GRASS_INSTANCES` - desktop grass instance budget. Defaults to `50000`.
- `VITE_LOW_END_GRASS_INSTANCES` - mobile/low-end grass instance budget. Defaults to `12000`.

## Spaces (sale + ownership)

- `/mint` — catalogue and checkout. Reads `Config` (price, supply, royalty, per-wallet cap) and every `Space` PDA from the `solana_ekza_space` program (`src/chain/space/`), mints a free id with the connected wallet.
- `/space/:id` — ids are positive integers within `Config.total_spaces`; anything else redirects to `/mint`. The status card shows the on-chain owner and the one relevant action: mint / sign in / edit.
- Production editing is gated twice: the realtime server only accepts `room program update` from a wallet that signed the connection nonce **and** currently holds the space NFT (or is an on-chain editor); the client only enables server writes after `room access { canEdit: true }`. Vite development additionally exposes a clearly marked local-draft Room Builder without granting publish/server rights.
- Production room layouts live on `ekza-rust-server` and are persisted per space. The development-only local draft is stored in `localStorage`. Models are referenced by `https://`/`ipfs://` URL, never embedded.
- In the full client, open **Room Builder → Asset Browser → Add a 3D model by link**.
  Supply a public GLB or glTF file with CORS access for the client. The 16 MiB download
  limit includes external resources. A room holds up to 200 objects, subject to
  [rendering budgets](src/features/world-builder/roomModelPool.ts). All viewers receive
  the URL, including any query parameters. Keep private links out of shared rooms.
  The builder does not host files. The Registry avatar catalogue is separate.
- NFT metadata is served by `api/meta/[id].ts` (`/api/meta/<n>.json`, `.svg`, `collection.json`) — pure function of the id, matches `Config.base_uri`.
- Link portals only open `http(s)` URLs (`resolveLinkUrl` in `SpaceScene.tsx`).

## Realtime Protocol

World chat stays open while walking, sprinting or using the touch stick. Focus the message field to type. Send, press Escape or click the world to release it. Click a name in chat or above an avatar to inspect a player in the same room.

**My profile** in the chat header opens your card. Guests have a nickname and current avatar. Hub members can publish a short bio (240 characters) and opt in separately to show their registration day and their Space-compatible library. Clear the bio and turn both switches off to remove the saved card. The room server resolves live socket IDs and rechecks access with Registry. It stores only the bio and visibility choices under `DATA_DIR/profiles`.

Socket event names and payload shapes live in `src/realtime/protocol.ts`. The client currently emits user data, chat messages, movement updates, and `join-space` / `leave-space` events. The server should treat `spaceId` as the room boundary so multiple worlds can scale independently.

## Room Builder

The space scene includes a `Room Builder` panel for the space holder (and editors), plus local-draft mode in development. It can switch environments, add primitive 3D assets (`sphere`, `cube`, `torus`, `cone`), link portals and remote `.glb/.gltf` models, select objects in-world, and move/rotate/scale them with transform controls. Authorized production edits sync to the realtime server; local drafts never masquerade as published state.

### Runtime R3F games

Open `/play.html?game=computronium` to play **Computronium · The First Habit**. In a room, open **Room Builder → Games**, place the game, close the editor, then select **Play** on its stand. Local Vite development supports room drafts without a wallet. An installed release stays pinned when an author publishes an update.

To build a game in your own repository, follow the [public Game SDK guide](https://github.com/ekza-space/space-game-sdk#build-your-own-game). To load releases at runtime, approve a native game or embed the player in another app, see the [host integration guide](docs/experiences.md).

## Avatars

- Players without a selected avatar start as **Orbit**. To switch back, open **Avatars → Built-in → Orbit → Wear avatar**. Saved choices, including Witch, still take precedence.
- **Avatars → Ekza Hub** opens the public [CC0 gallery](https://hub.ekza.io/library/). Search by name or creator and filter by collection. Tap a card to try it privately, drag the 3D model to turn it, or press **Walk**. Use the arrows or shuffle to browse. **Sign in to wear** connects your Hub account. **Wear avatar** shares the change with the room. Closing the preview leaves the previous avatar equipped.
- **Saved** collects hearted Hub and built-in models on this device. Neither the free gallery nor favorites require a wallet. Use **Import** for a VRM link, a local file where supported, or a connected profile.
- **Ekza account** opens the approved Studio catalogue and personal library for the same Hub identity. Registry approvals and purchase grants apply only to their respective catalogues.
- **Avatars → Purchased** opens the verified Solana wallet library. Connect the wallet locally or use **Connect through Avatar Store** to approve a public code in another browser. No private key or bearer is included in launch URLs.
- `VITE_PASSPORT_ORIGIN` selects the trusted storefront (default `https://avatar.ekza.io`). Local development may explicitly use `http://127.0.0.1:5190`; the API must allow Space's exact browser origin. Set this before building.
- The new library uses `@ekza/ts-sdk/passport` from the exact Git commit pinned in `package.json` and `package-lock.json`. A regular `npm ci` prepares the SDK distribution; a sibling SDK checkout is not required. Vite deduplicates the host rendering runtimes.
- Selecting a purchase verifies current ownership and the exact Space support profile, consumes a scoped ticket, bounds and hashes the model download, then waits for the renderer before showing **Equipped**. The accepted profiles are `universal/vrm-humanoid-v0` and `universal/vrm-humanoid-v1` with matching VRM formats. A renderer failure is visible and never reports success through a bundled fallback.
- Sessions stay in memory. Disconnect, expiry, transferred ownership, revoked support and a new selection clear the previous paid model. The existing guest/custom-avatar tools remain separate from verified purchase claims. Realtime presentation URLs are public model references, not DRM or proof of entitlement for remote clients.

- Every GLB/VRM goes through `@ekza/avatar-renderer`: pristine model bounds are normalized to Core's `2.5` world-unit player height and feet are anchored to the physics capsule.
- An optional explicit `Avatar Height Scale`/`Height Scale` NFT trait, bundled manifest value, or `extras.ekza.avatar.heightScale` inside the glTF supplies a model-owned real-height multiplier. Temporary instance scale is kept separate.
- **Avatars → Built-in** works when Hub is unavailable. **Import → Use profile NFT** restores the connected profile's on-chain `avatarMint`. Profile cache entries are scoped to wallet and Solana network.

## Engine Roadmap

- Replace the room builder demo storage with smart-contract-backed world state and permissions.
- Add an asset manager around `src/assets/avatarAssets.ts` for `useGLTF.preload`, shared model cache, LOD, and memory limits.
- Continue moving reusable rendering/simulation behind `src/engine` contracts; keep Solana, Socket.IO, routing, chat, persistence, and editor UI in host adapters.
- Exercise every engine seam through both `/demo` (offline) and `/space/:id` (networked) before publishing it as `@ekza/world-runtime`.
- Make the realtime server authoritative for game-like worlds that need anti-cheat, collision validation, or deterministic simulation.
- Add quality tiers for mobile/low-end GPUs beyond grass count: particles, shadows, model complexity, and physics collider detail.
- Keep `npm run ts:check` and `npm run build` passing before merging architectural changes.

Read more about [ekza project](https://ekza.io) and join the community on [Discord](https://discord.gg/uqZkxw8M).
