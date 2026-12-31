# Room backups and rollback

The [offline tool](../scripts/room-snapshot.mjs) copies the JSON records in
a Rust server's `DATA_DIR/rooms`. Run it with Node 22 or later, on storage
where you have permission to read those records. Keep backups private.
Records may contain author identifiers and asset URLs. The files for
external assets, database services, server credentials, guest approval
lists and web bundles need their own retention policies.

## Before enabling a new writer

1. Record the server and web revisions, previous deployable site, mobile
   builds, and the guest allowlist for **that server**. Keep the server
   version capable of reading the highest world format in use.
2. Pause edits or use a consistent filesystem snapshot. An inventory scan
   cannot freeze writes across rooms. Resolve any leftover temporary files
   before using the tool. For a first deployment with no rooms, the tool
   refuses to treat an empty directory as a successful backup.
3. Set `DATA` to the source data directory. Choose unused sibling paths for
   `BACKUP` and `TRIAL`. Their parents must exist. Run from the Space repository root.

```sh
node scripts/room-snapshot.mjs backup "$DATA" "$BACKUP"
node scripts/room-snapshot.mjs verify "$BACKUP"
node scripts/room-snapshot.mjs restore "$BACKUP" "$TRIAL"
node scripts/room-snapshot.mjs compare "$BACKUP" "$TRIAL"
```

The backup includes a manifest with IDs, revisions, schema versions, object
counts, byte lengths and SHA-256 checksums. Retain a trusted copy of the
manifest separately. Checksums detect changes relative to that manifest.
The tool checks record headers, names and exact bytes. Test the restored
copy with the intended server binary for complete room validation. Open
known rooms of each version, including the largest one, and verify the
objects and permissions. Confirm the correct target before any rollout.

A nonzero exit stops the rehearsal. Exit 1 indicates an invalid input or
failed operation. An interrupted copy may leave a staging directory.
Use a new destination for each attempt. Exit 2 from `compare` reports
changes. Review every added, missing, advanced, regressed or changed
record, including a new payload with an identical revision number.

## If the website must roll back

Return to the previous web build and keep the current v3-capable server
and room data. Confirm v1 and v2 can still load and save. Ensure older
writers cannot downgrade v3 levels. Return to a compatible web build
to edit or play v3. Rolling back the website does not require restoring
room files.

If storage itself was damaged, stop writers and preserve all recoverable
edits before considering a restore. Compare the verified backup with
the current data. A parse failure is a recovery issue and must not be
interpreted as an empty world. Reconcile later revisions on a separate
copy, retest and explicitly re-review the guest revisions. Retire the
old in-memory guest server when changing the approved data. Never point
a running process at partially restored files. The tool does not change
an active data directory or switch servers.

## Local browser rehearsal

From a checkout with full Git history, installed Space client dependencies, a built
sibling Rust server, Chromium and WebKit, run the following command.

```sh
node scripts/smoke-room-rollback.mjs
```

The test restores three synthetic worlds into fresh storage before the
server starts. It builds the current website and the last pre-v3 revision
`904248e` with their respective lockfiles. When they differ, the script runs
`npm ci` in the temporary archive of the older client.
Allow space for its dependencies and access to npm and GitHub on a cold
cache. The working checkout stays untouched. It swaps the built directories at
a constant local origin, checking the actual HTML and the objects returned
after clearing each local cache entry. Both browser engines evaluate the
JS scene probes from the previous native revision `5c10998`. A temporary
authorized editor built from the old source edits v1/v2 and attempts a
v3 overwrite. After returning to the current web client the test compares
the on-disk changes with the backup. It never writes to real server data.

The temporary editor page uses the original React hooks and a throwaway
wallet. Never include that page in a distribution build. This test covers
the old document contract. It cannot establish behavior of installed apps,
production caching or a live reverse proxy. Repeat the rollout on the test
host with installed previous builds before expanding distribution.
