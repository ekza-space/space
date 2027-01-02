# Offline island adapter

`prepare(outDir)` verifies the [catalog snapshot](https://github.com/ekza-space/space-games/blob/405eb6ff1375bc734d82de40c4d1e5cc72b0469b/catalog.json), each approved manifest and each frame before packaging. The app reads only local files at runtime. No account, telemetry, chat, purchase flow, URLs supplied by a child or remote code updates are part of this adapter.

For a network-free build, set `EKZA_KIDS_SOURCES` to a directory containing these five checkouts directly or one subdirectory down. The local mode fails if any exact artifact is missing. In the default build the same bytes come from immutable GitHub commit URLs.

| Repository | Revision | Included games |
| --- | --- | --- |
| [space-games](https://github.com/ekza-space/space-games/tree/405eb6ff1375bc734d82de40c4d1e5cc72b0469b) | 405eb6f | Approved catalog |
| [letter-isles](https://github.com/ekza-space/letter-isles/tree/4097d02a736fd3f1af3867c7b8bb8d52355e26f9) | 4097d02 | Letters |
| [counting-islands](https://github.com/ekza-space/counting-islands/tree/c0f46c48b3e4aba00679e1ad0537d6f7f6bf231c) | c0f46c4 | Maths |
| [logic-islands](https://github.com/ekza-space/logic-islands/tree/561b470c2eb6d65649c2aa627f87881bfe9517ae) | 561b470 | Match Pairs, Patterns |
| [moon-mail](https://github.com/ekza-space/moon-mail/tree/68b5934521d8da9d612723707a701cfa988467ed) | 68b5934 | Moon Mail |

The SDK, games and font notices remain inside the original documents. The counting, logic and Moon Mail repositories use MIT. Letter Isles and Orbit Kitten contain Ekza artwork. The host license grants no additional rights to their assets. Obtain permission from their owners for redistribution outside Ekza.

## Embedding

- Bundle the browser entry `index.js` into a host implementing the lesson lifecycle in [kit.mjs](../../kit.mjs). Serve the generated `islands/` folder next to the host page. Add the returned script hashes to the page's script policy as shown in [build.mjs](../../build.mjs).
- Select a course from `courses.mjs` and provide an empty, sized container and a language from `ru`, `en`, `zh`. Call the returned cleanup function when leaving. The host keeps an exit control outside the sandbox.
- Save the checkpoint under the stable course ID. Do not mix courses. Only a snapshot, completed-unit count, schema and up to three starter stars persist. The game receives only its own snapshot and the chosen language over a dedicated SDK port. Practice events stay in the frame protocol and are discarded on receipt.
- Check the current reviewed catalog and revocations before every public release. To upgrade, review the new games and their asset permissions, pin the approved catalog commit and SHA-256, reconcile course metadata and test all supported locales. Revocation of an offline build requires an app update.

## Checks

From this directory run `node --test tests/*.test.mjs`. For an optional browser check, run `node tests/browser.mjs` with an existing Playwright installation. Set `EKZA_PLAYWRIGHT` to its module entry and `EKZA_CHROME` to a local Chromium executable if needed. The test intercepts all requests, exercises each course, completes the first Moon Mail level, then verifies progress survives reloading and switching languages in Chromium and WebKit.
