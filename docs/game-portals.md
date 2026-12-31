# Game portals

[Open OMOBA](https://space.ekza.io/space/1#omoba) or select **OMOBA** on the
Portal Hall map. The hall and its room presence unmount before the arena
starts. The lobby previews your Space avatar. **Play** starts a local 5v5
practice match. Arrow keys move, Q/W/E/R use skills, Space attacks and
1–7 start new rounds as different classes. On touch screens use the stick,
ability buttons and game menu. Exit with the arrow or **Leave game** to
return to the same gate. There is no matchmaking or persistent match state.

## Trust and data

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

## Adding another game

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
