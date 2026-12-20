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

## Build

Use a fresh output directory. The following numbers and URL are examples
for a local server with an empty first room and a saved second room.

```sh
VITE_SOCKET_URL=http://127.0.0.1:3001 \
VITE_SPACE_GUEST_ROOMS='1@0,2@1' \
npm run build -- --mode guest --outDir dist-guest
```

The list uses `room@serverRevision`. An invalid list stops the build.
For a phone test, use the HTTPS endpoint of the matching test server.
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
- Only built-in primitive geometry is accepted. The guest viewer ignores
  profile names, external avatars, chat, wallet, account and editor state.
  It offers local bundled avatars. It does not mount the analytics trackers.
- This is a client-side restriction. The underlying shared server can still
  broadcast messages and profile fields to the socket. Before wider testing,
  isolate the test server and verify its access, retention and moderation
  settings. The normal site's publishing and moderation work remains open.
- `node scripts/smoke-room-level.mjs --guest` exercises the guest build with
  a local Rust server. The same command without the flag checks live edits
  and a moving starting platform in the full client.
