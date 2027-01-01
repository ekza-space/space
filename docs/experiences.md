# React Three Fiber games in Ekza Space

To launch the built-in example, **Computronium · The First Habit**, open `/play.html?game=computronium`. To try it in a room, open **Room Builder → Games**, select **Place** for Computronium, position the stand and close the editor. Select **Play** on the stand. The native game renders in the stand's local coordinate system.

The local Vite server lets you edit a room draft. To sync a placement to a shared room, you need permission to edit that room and a realtime server that supports room document v2.

![Computronium running in the standalone R3F player](computronium.jpg)

For a reviewed listing in **Map → Games**, follow the [community game submission guide](game-portals.md). Listings use an isolated frame even when an approved native component also exists for room placements.

## Build a game in your own repository

The public SDK includes a CLI for local development and release builds, the source for Computronium, and a published manifest you can paste into Room Builder. Start with the [Game SDK quickstart](https://github.com/ekza-space/space-game-sdk#build-your-own-game) or follow the [Computronium walkthrough](https://github.com/ekza-space/space-game-sdk/tree/main/examples/computronium).

## Game module contract

The Pulse Cube example exports `createExperience({ React, THREE, fiber })`. The factory returns the following three members. [Pulse Cube source](../examples/pulse-cube.mjs)

| Member | Responsibility |
| --- | --- |
| `createSession({ saved, save })` | Create state for one instance of the game. Read its previous JSON snapshot from `saved` and call `save(snapshot)` to persist changes. Return a session object with an optional `dispose()` method to release timers, audio and subscriptions. |
| `Scene({ session })` | Return an R3F tree in the placed object's local coordinates. The initial camera frames an object roughly three world units across. |
| `Hud({ session, onExit })` | Return DOM controls above the Canvas. Let the background pass pointer input through to the 3D scene and let controls receive it. Call `onExit()` to return to the host. The host also provides its own exit button. |

Compile JSX with your preferred build tool. For native execution, emit a single ES module that exports the factory and uses the React, Three and Fiber instances the host passes in. Bundle the game's other dependencies and assets into the release. The native runtime profile for experience protocol v1 is `react18-fiber8-three185`. Space also ships a standalone R3F player.

## Install a community release

To build a community release using the tools in a Space checkout, install the dependencies and run these commands from the repository root. They write the files you will host to `build/community`.

```sh
npm run experience:frame -- examples/pulse-cube.mjs build/pulse.html
npm run experience:publish -- --source examples/pulse-cube.mjs --frame build/pulse.html --mode frame --id pulse-cube --title "Pulse Cube" --out build/community
```

1. Upload the generated directory to an HTTPS host that allows cross-origin GET requests for the manifest and game files.
2. In **Room Builder → Games**, paste the HTTPS URL of `releases/<releaseId>/manifest.json` into **Community game manifest URL** and select **Verify and place**. The room pins the SHA-256 digest of that manifest.
3. Close the editor and select **Play** on the stand. The author can publish from their own account and hosting service. The room editor only needs the manifest URL and permission to edit the room.

Games installed from an author's URL run in an isolated iframe. Its single HTML file contains R3F, CSS, game code and assets. The loader verifies the file's hash, applies a Content Security Policy and creates a document with an opaque origin. The host and player exchange `ready`, `start`, `save` and `exit` messages over a dedicated message port. Space provides the author-side adapter. [Isolated player implementation](../src/experiences/isolatedPlayer.tsx)

## Publish an approved game to the shared 3D scene

A host operator can review a module and approve a specific release to run inside the host Canvas. To add Pulse Cube to an already built site, run the following commands from the Space repository root.

```sh
npm run build
npm run experience:publish -- --source examples/pulse-cube.mjs --id pulse-cube --title "Pulse Cube" --out dist/experiences
npm run preview
```

Open `/play.html?game=pulse-cube`. An open Room Builder refreshes its catalog when the window regains focus. The host verifies the release again each time a player launches it.

During development, Space serves its catalog from `public/experiences`. Running `npm run experience:publish` with its defaults reproduces the bundled native Computronium release from source. On a deployed host, preserve both the catalog and the immutable release directories across host builds.

The catalog selects the execution mode for each release hash. Native modules run with the page's JavaScript privileges. A host operator approves native code, while a room editor controls which games to place. Existing placements keep their pinned version when an author publishes an update. To block future launches of a release, add its hash to `revokedReleaseIds` in `catalog.json`. Revocation also applies to direct community manifest URLs.

## Embed a game in another host

To embed the standalone player as a page, use `/play.html?release=<releaseId>` for a host-approved release. For a community release, append `&manifest=<URL-encoded manifest URL>`.

To integrate directly with another compatible R3F host, use Space's host adapter. Mount `ExperienceProvider` above the Canvas. When the player activates a game, call `useExperience().open(releaseId, instanceId)` for a catalog release or pass the community manifest URL as the third argument. Mount `ExperienceStage` inside the placed object's transformed group. Serve `experiences/catalog.json` from the app's base URL. Both hosts can use the same manifest and module files. Suspend the surrounding world's camera controller, player controls and keyboard shortcuts while the game is active. [Host adapter](../src/experiences/ExperienceHost.tsx)

## Room placements and saved games

The room document stores the object's ID, transform, label, `kind: "experience"` and `releaseId`. Community placements also store `manifestUrl`. Entering a room renders a lightweight stand. Game code loads when the player selects **Play**. The browser stores saves by space, instance and exact release. Placing a different release starts a separate game.

Adding the first game upgrades the room document to v2. The Rust realtime server checks the client's supported version and the document revision on writes. Existing v1 rooms remain compatible. Shared placements in a published world require a client, realtime server and publish handler that all support room document v2. Experience protocol v1 covers local game sessions. Networked matches and shared game simulation are outside its scope.
