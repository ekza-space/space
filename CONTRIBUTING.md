# Contributing to Ekza Space

Start a topic branch from the latest [public main](https://github.com/ekza-space/space/tree/main). This repository contains the web client and both mobile shells. The [project history](docs/history.md) explains how the public archive was prepared.

Use the [service map](https://github.com/ekza-space/.github/blob/main/profile/architecture.md) if a change spans repositories.

| First change | Read | Check |
| --- | --- | --- |
| Player movement or camera | [Engine](src/engine/README.md) | Reproduce on desktop and a touch viewport. Keep movement tests deterministic. |
| A small game | [Pulse Cube](examples/pulse-cube.mjs) and [experience contracts](docs/experiences.md) | Run locally, close the game and reopen the saved session. |
| Room chat | [Client protocol](src/realtime/protocol.ts) and [Rust handlers](https://github.com/ekza-space/ekza-rust-server/tree/main/src/realtime) | Use two local sessions. Check join, leave, reconnect and duplicate delivery. |
| Orbit Kitten or GPU routing | [Compute pilot](docs/compute/pilot.md) | Use the temporary database with synthetic messages and the two simulated backends. |

1. Install the pinned dependencies with `npm ci`. Start the client with `npm run dev`.
2. Keep unrelated edits separate. Include a regression test for bug fixes.
3. Run `npm run ts:check`, `npm test` and `npm run build`. For a player-facing change, add an entry to [Unreleased](CHANGELOG.md#unreleased).
4. Describe what changed, how to reproduce it, the checks you ran, and any compatibility impact. Include screenshots for visual changes. Link related client and server changes.

For a web release, follow the [release checks](docs/web-releases.md).

Use synthetic data and a local test server. Keep service keys, private messages, signing files and local databases out of commits, screenshots and logs. Review the [asset terms](ASSETS.md) before adding media. For a sensitive issue, follow [private reporting guidance](SECURITY.md).
