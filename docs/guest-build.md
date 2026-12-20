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

Use `ekza-rust-server` at `9f64946` or newer with its own static and data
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
- Only built-in primitive geometry with three- or six-digit hex colors is accepted. The guest viewer ignores
  profile names, external avatars, chat, wallet, account and editor state.
  It offers local bundled avatars. It does not mount the analytics trackers.
- The guest server removes custom names, profile references and object
  metadata before broadcasting. It registers no account, chat or edit
  handlers. Check the actual socket messages and origin handling with
  `node scripts/smoke-guest-server.mjs`. This mode does not identify
  testers or limit who can reach the server. Access to a private test
  environment and moderation on the full site remain separate concerns.
- `node scripts/smoke-room-level.mjs --guest` exercises the guest build with
  a local Rust server. The same command without the flag checks live edits
  and a moving starting platform in the full client.
