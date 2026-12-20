# Guest builds for internal testing

The guest client uses the same WebGL scene, Rapier physics, touch controls
and room presence as the full site. It starts from a dedicated Vite entry.
To try an isolated local rehearsal, [launch First Jump](../README.md#try-first-jump-locally).

## Prepare rooms

1. Use an authorized editor in the full client with a server advertising
   `maxWriterVersion: 3`. In an empty room select **Build starter course**.
   Alternatively add cubes and set **Block behavior** to a wall, a platform
   or a starting platform. The editor upgrades to v3 when physics is added.
   Older editors then lose write access.
2. Wait for **Saved on server**. Reopen the room as a second user. Check
   geometry, appearance, clearance at the starting point and the whole route.
3. Record the server identity, the room number and the exact revision of
   each reviewed snapshot. Include room 1, used for recovery. Back up
   the server data before a format upgrade. Keep a v3-capable server
   while any room uses v3.

## Start a separate guest server

Use `ekza-rust-server` at `9b01036` or newer with its own static and data
directories. Put only reviewed snapshots in the data copy. Give the server
the same room list as the client. For the example below set
`EKZA_GUEST_ROOMS='1@0,2@1'` for the guest process. Leave this variable
unset on the normal server. Empty or invalid values stop startup.

This process accepts Socket.IO on `/guest/socket.io` and offers read-only
snapshots. Its origin allowlist and on-chain room number check still apply.
A guest build does not fall back to the normal server on connection failure.
The server retains its first approved copy in memory. To withdraw or replace
a room, stop the old guest process and use a newly reviewed data copy.
Never reuse a revision for different content after a restore.

## Build

Use a fresh output directory. The example below assumes an empty first room
and a saved second room. An empty socket URL uses the origin serving the page.
Set it explicitly to avoid inheriting a full-site address from a local env file.

```sh
VITE_SOCKET_URL='' \
VITE_SPACE_GUEST_ROOMS='1@0,2@1' \
npm run build -- --mode guest --outDir dist-guest
```

The list uses `room@serverRevision`. An invalid list stops the build.
Keep the original files and generated `.gz` copies together when copying the
output to the guest server. Requests negotiate compression for scripts,
stylesheets and the ten built-in avatars. The guest build omits game releases,
the game catalogue, editor sample models and the standalone game player.

The guest process serves a fresh HTML document on each navigation. It marks
hashed Vite scripts, styles, fonts and WASM immutable for one year. Avatars
and other stable asset URLs require revalidation. Keep the same policies at
the proxy. When swapping releases, retain the previous hashed assets long
enough for open tabs to finish loading their modules. Keep them separate
from the HTML and the list of approved rooms.

For a phone test, use the HTTPS endpoint of the matching test server.
If the dedicated socket process is on another origin, set `VITE_SOCKET_URL`
to its HTTPS origin and allow the exact site origin on the guest process.
Use an isolated origin serving the guest files and SPA fallback. Preserve
the short-link preview route if available. Do not overlay a full site with a
guest build, since stale pages such as `play.html` could stay accessible.
The [phone shells](../mobile/README.md) follow their configured website.
Building guest assets locally leaves the installed apps unchanged.

## Check the scope

- `/space/2` and `/s/2` open the approved second room. Query parameters
  and fragments are removed. Unlisted rooms and other routes go to room 1.
- Changing a revision hides the affected room and disables play until
  it has been reviewed and included in a new build. A restored database
  can reuse revision numbers. Recheck the snapshots after a restore.
- Only built-in primitive geometry with three- or six-digit hex colors is accepted. The guest viewer ignores
  profile names, external avatars, chat, wallet, account and editor state.
  It offers local bundled avatars. It does not mount the analytics trackers.
- The guest server removes custom names, profile references and object
  metadata before broadcasting. It registers no account, chat or edit
  handlers. Check the actual socket messages and origin handling with
  `node scripts/smoke-guest-server.mjs`. This mode does not identify
  testers or limit who can reach the server. Access to a private test
  environment and moderation on the full site remain separate concerns.
- `node scripts/smoke-room-level.mjs --guest` checks both transfer encodings,
  a delayed or denied room and a playable route. The same command without
  the flag checks live edits and a moving starting platform in the full client.
- `node scripts/smoke-guest-recovery.mjs` blocks the socket, reconnects and
  checks movement with two missing models. The built-in backup is separate
  from strict Studio previews, which never substitute a model.
- `node scripts/smoke-guest-pair.mjs` runs Chromium and WebKit in one room,
  checks movement both ways and verifies departure and return. Install both
  browsers for Playwright or point `PLAYWRIGHT_WEBKIT_EXECUTABLE` at a local
  WebKit launcher. See the [test setup](mobile-production-checklist.md#повтор-локальных-проверок).
- `node scripts/smoke-guest-upgrade.mjs` swaps two guest builds at one origin
  with identical HTML timestamps. Chromium and WebKit keep their caches,
  verify the approved room list, load a model and join the server before
  and after each switch. Chromium also checks reuse of the Three.js chunk.
- `node scripts/benchmark-guest-startup.mjs 5` measures five fresh browser
  contexts and a second page in each context with HTTP caching enabled.
  Each JSON resource row lists path, transfer bytes, encoded body bytes,
  request start and response end in milliseconds from navigation.
  The WebGL renderer is software-based and the server runs on loopback.
