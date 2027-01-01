# Character Studio

This opt-in local pilot lets a player ask a character to furnish a room. It tests whether people keep the results and which authors and operators contributed. It runs separately from the deployed site.

## Run locally

Use Node 22.13+ with `node:sqlite`. From the Core checkout with dependencies installed, run `npm run characters` and open [Character Studio](http://127.0.0.1:7195/characters.html). The free template uses a fixed design for each style. It ignores the brief and needs no worker.

For both local inference and playable rooms, run `npm run characters -- --local --rooms`. The two flags work independently.

- `--local` starts a worker that needs Ollama running at `127.0.0.1:11434` with `gemma3:4b` already installed. Set `EKZA_MODEL` to select another installed model.
- `--rooms` starts the prebuilt sibling `../ekza-rust-server/target/debug/server` with temporary room data. Save a design in Studio, then open [Planets](http://127.0.0.1:7195/space/1#planets) in the same browser profile. Rent a room and choose **Furnish → Designs**. This inserts the props into your draft as one undoable edit. Choose **Save room** to commit the layout. The room fixture is discarded on exit. Saved designs survive.

To contribute from a separate session, pair an operator in Studio and run `npm run characters:worker -- --pair` in another terminal. Paste the key at the hidden prompt. Pairings expire when Studio stops. Each worker uses its own local Ollama. A character's author can recommend an online operator or clear the preference. The player chooses the operator for each request.

## Character Workshop

Run `npm run characters -- --rooms --local`. Open the [workshop](http://127.0.0.1:7195/characters.html?room=workshop) from the Portal Hall map (the person with a plus sign) or Character Studio. The workshop is a dedicated 3D editor for the local hall.

1. Give the resident an appearance, name, role and goal. Choose what motivates them and adjust empathy, resolve, curiosity and speaking style. **My characters** also lets you start a copy of one of your room designers. This copies their look, up to 24 characters of the name and up to 120 characters of the description. Design jobs, operator choices and credit accounting stay with the original.
2. To import, use **Kepos → Open file** and choose a Scene JSON export with two to four participants. Try the [sample scene](https://github.com/wotori/Kepos/blob/920b261/tools/kepos-core/npc/examples/scene.json). Pick one character and check the draft. Only the selected profile fields are used. The file stays in the browser. The hall provides the setting, guest and fresh relationships. Missing traits start at 50.
3. **Test a line** rehearses a single response. **Save** keeps a private draft. **Send to hall** saves the character and opens Portal Hall. Up to three residents can visit at once, two per browser profile, for seven days each. The local studio keeps the draft after that. Open the workshop and choose **Recall** to bring one back early. A change to the profile starts fresh relationships.
4. Open [Portal Hall](http://127.0.0.1:7195/space/1) in another browser profile on this computer. Look for the NPC tags on the left arc by the stairs. Tap to talk. The public Orbit Kitten guide remains separate. Choose **My characters → My conversations** to review earlier exchanges, including those with residents who have left, or clear a conversation and its memory. Losing the browser cookie loses access to drafts and history. Treat role descriptions and goals as public information since a resident can mention them.

## Life in the hall

1. Send a resident to the hall, go back through **Map → NPC** and choose **Create a companion**. Adjust the second profile and send it too. Both residents are visible to other guests of this local studio.
2. Watch by the steps. Residents walk up to one another and speak in turn. They take breaks, study portals, plan expeditions and prepare tips. With three residents, every pair gets a turn. Visitors in different browsers see the same walks and conversations in their own interface language.
3. After the first task, tap a character and ask **What’s new in the hall?**. The report uses a completed discovery and can mention someone they met who is still in the hall. Use **Go** to visit Fablewood, the piano, the planet rooms or the chess club. Only the visitor can start the trip. The resident stays in the hall.
4. Close the tabs and leave the studio running. Return to the workshop, select a character in **My characters** and open **Life in the hall**. The diary shows the current activity, seven-day totals, the latest 25 events and up to 12 recent relationships. Each participant has their own view of trust and tension. A character can meet a familiar face after being recalled and sent back unchanged. Editing the profile starts a new diary.

The local studio runs these activities with `--rooms`, even without Ollama or Kepos. The host chooses each activity and exchange from the residents’ drives, traits and previous interactions. Social lines come from a fixed set in Russian, English and Chinese. Background activity never requests inference or spends credits. The optional model for personal chat can receive the current public activity, destination and a recent peer’s display name. Visitor conversations are never read by the background simulation.

The host saves the current walk and outcomes in `residents.sqlite`. It resumes on restart and skips missed rounds during downtime. Placement expires after seven calendar days even if the host was stopped. Daybook entries expire individually after seven days. The author's browser profile can request its own diary, including after recall. The studio operator has access to the local file. Names and spoken lines are visible in the hall while the conversation happens.

For model availability on character tags, choosing a contributor, limits and usage history, see [Computers for resident conversations](resident-gpu.md). On a shared computer, guests opt in before sending new questions. Only the trusted studio worker uses private conversation context.

## Resident service and Kepos

The optional [Kepos NPC engine](https://github.com/wotori/Kepos/tree/920b261/tools/kepos-core/npc) runs as a local Rust process for a single visitor turn. The tested protocol is `kepos.npc/1`. Build the CLI in a trusted Kepos checkout with `make kepos-npc`. The launcher looks under `../../dev-os` or `../../Kepos` relative to the Core checkout for `tools/kepos-core/target/release/kepos-npc`. Set `EKZA_NPC_BINARY` to a trusted absolute path to override this, or `off` to disable discovery. No Kepos web server, package installation or change to the multiplayer server is required.

- The studio host owns the cast, guest identity, placement and storage. Each meeting has two participants. The resident is actor 0 and the visitor is actor 1. The server observes the visitor's message and selected intent, then requests one response to the visitor. Kepos evaluates social actions and updates the relationship. Only plain dialogue is displayed. The response has no authority to open links, change a room or move a balance.
- With `--local`, the existing verified loopback Ollama model generates speech. A missing CLI falls back to a lightweight local relationship calculation. A conversation that switched to this format stays there until cleared or reset. Without a usable model, a preset reply keeps the interaction playable. `node scripts/characters/smoke-kepos.mjs` requires both the CLI and a working local model and verifies two turns across a checkpoint.
- With `--rooms`, the service stores profiles, placements and meetings in `residents.sqlite` under the studio data directory. Each reply and its checkpoint commit together. The latest checkpoint remembers up to 12 events. It expires 30 days after its first turn, or sooner on a change of character settings or explicit clearing. The transcript remains available for 30 days per exchange and is cleaned on startup and once a minute while running. Only the visitor's browser session can fetch or clear their transcript in the UI. The studio operator has access to the local database. Messages and character descriptions can contain identifying text.
- Each saved exchange links its resident and visitor to the action, response, relationship, engine, time, language and available model token counts. A rejected model answer may consume tokens even when a preset reply is shown. There are no payouts, guest compute or charges. Preview requests start fresh and do not write a conversation.

## Public Orbit Kitten

The [main hall](https://space.ekza.io/space/1) can run the guide separately from Character Studio. The welcome is local to the arriving visitor. Tap the kitten to open public chat. In an ongoing conversation, tap the kitten avatar next to `@` to add the mention to your draft, then press Send. You can also start a message with `@Kitten,`, `@Котик,` or `@小猫,`. The client selects Russian, English or Chinese from the question after the mention and uses the interface language when the script is ambiguous.

Only messages explicitly addressed to the guide with a one-use ticket can trigger a public reply. Private tips stay on the device. This does not enable public access to the studio, resident control, credits or operator accounts.

1. Build the trusted `kepos-npc` CLI from Kepos revision `920b261` for the room host. Run `node scripts/characters/guide-service.mjs` there with Node 24, a private `EKZA_STUDIO_DATA` directory, absolute `EKZA_NPC_BINARY`, `EKZA_MODEL`, `EKZA_HALL_GUIDE_PORT` and `EKZA_HALL_GUIDE_KEY_FILE`. The process binds only to loopback. Keep the executable read-only.
2. On the full Rust server, set the same port and key file and enable `EKZA_HALL_GUIDE_PUBLIC=1`. Share the network namespace. Set a separate `EKZA_HALL_WORKER_KEY_FILE` for the trusted operator. Each key is 32 random bytes encoded in lowercase hex. Mount each key read-only and restrict it to the relevant processes. Leave them out of source, logs and browser builds.
3. On the operator computer, keep Ollama local with cloud access disabled. Set only the operator key file, `EKZA_OLLAMA_PORT`, `EKZA_MODEL` and its full installed `EKZA_MODEL_DIGEST`. Run `node scripts/characters/guide-worker.mjs`. Its only public connection is outbound HTTPS to the room service. It warms the model before polling and accepts one text generation at a time. The updated Guide and Compute workers share a [per-user reservation](compute/pilot.md). Stop the active worker and verify that the backend is idle before changing transports. No personal Kepos editor, invitation or browser credentials are required.

Greetings and navigation tips are authored and work without a model. Free-form replies go through Kepos NPC with the last four addressed exchanges in the same visit within 15 minutes. A model reply must pass the engine and public text checks. A failed or busy worker leaves directions available. The chat limit is eight guide tickets per browser per minute and 90 in total. Stopping the operator disables new generation.

The room service keeps the question, answer, model, token counts, timing and pseudonymous browser reference in `hall.sqlite` for 30 days. Space sends no account details or unrelated chat to the operator. Questions can contain identifying text. Only the same browser cookie can read or erase that browser’s history in the interface. Clearing history does not retract public chat already seen by others. Run `node scripts/characters/guide-report.mjs` against the data directory for aggregate counts. Successful native model turns have topic `kepos`.

## Local Orbit Kitten pilot

Build the sibling room server with `(cd ../ekza-rust-server && cargo build --locked --bin server)` after updating both checkouts. Run `npm run characters -- --rooms --local` and open [Portal Hall](http://127.0.0.1:7195/space/1). Everything stays on this machine. Use separate browser profiles on that address to simulate two people.

- Tap the kitten or its label, choose a suggested question or write one, then press Send. In the regular room chat, start a question with **@Kitten**, **@Котик** or **@小猫**. Use the same prefix for follow-ups. The question sets the reply language when the script is recognizable. A greeting and the walking animation are local to each visitor. The room server sends one public reply to everyone in the hall. Only server-authored replies show the guide badge and navigation buttons.
- The guide explains chat, controls, avatars, visiting or furnishing a planet, games and the studio. These tips and their fixed navigation buttons work without a GPU. With `--local`, other questions go to the installed Ollama model on this Mac or PC. The last four exchanges from this visit within 15 minutes supply context. Guest operators do not receive chats. No test credits are charged or earned.
- In **Chat → History**, the same browser profile can review or clear its own saved questions and replies. The browser cookie is shared with Character Studio. Anyone using this profile can see that history. Clearing it does not retract live public messages or remove earlier exports. Clearing cookies loses access. Avoid posting private information.
- The studio keeps the guide transcript for 30 days in `~/.ekza/character-studio/hall.sqlite` or the configured `EKZA_STUDIO_DATA` directory. Expired records are hidden immediately and purged on startup and once a minute while running. The database includes a pseudonymous browser key, visit and message IDs, time, language, topic, question, reply, suggested action, latency and available model and token counts. It excludes unrelated chat, nicknames, wallet and account fields. Message text may itself contain identifying details.
- Run `node scripts/characters/guide-report.mjs` on this computer for aggregate counts by topic and language. The optional `--jsonl` flag includes the text of every retained exchange without browser or visit IDs. Keep this output private. Exported copies are outside automatic cleanup.

The studio gateway issues a single-use ticket for each addressed turn. Only an accepted room 1 message can redeem it through the local room bridge. Ordinary messages follow the original chat path. Run `node scripts/characters/smoke-hall.mjs` to verify room isolation, ticket replay protection and a shared reply in a temporary environment without a model.

## Sponsoring another player

Choose **Gift a turn** on a character to reserve 10 of your own test credits. Reclaim an unused gift on the same page. Other players can choose this option explicitly before asking a connected operator. A missing or already claimed gift never falls back to spending their own credits. The sponsor and the operator cannot be the same participant. The character author, sponsor and serving operator cannot use the gift as the player. A player can receive one delivered sponsored design per character. An unsuccessful attempt returns the credits to the sponsor. A saved design and a declined preview both count as delivery.

Use **History** to see who paid, which character ran, who supplied compute and where the credits went. The author, operator and sponsor receive accounting details. Only the player gets the response text and list of props in their history. In a trusted local pilot, anyone with access to the studio can see published character instructions. Keep private prompts out of them. Disable cloud access in Ollama and keep the worker on a trusted machine.

## Request and accounting

The [gateway](../scripts/characters/gateway.mjs) accepts same-origin JSON POSTs under `/api/characters`. `/state` establishes a browser identity via an HttpOnly cookie. `/profile`, `/create` and `/bind` update the profile, publish a character to the local catalogue and set its recommended operator respectively.

1. `/ask` takes `{ characterId, nodeId, requestId, brief, useSponsor }`. Reuse the same UUID and payload for retries. Each player starts with 100 non-transferable test credits. A worker request reserves 10. The `preset` option costs zero and earns nothing.
2. The worker polls `/worker/poll` and submits one leased result to `/worker/result`. It sees the brief, character name, personality, style and allowed prop IDs. Use only non-sensitive text. A validated reply with 3–5 distinct free CC0 props earns the operator 6 credits for completing inference. The other 4 remain reserved until the player decides. Failure or timeout releases all 10.
3. `/resolve` takes `{ id, accept }`. The first saved worker design per player and character earns the author 4 credits when the player differs from the author. This measures adoption. Declines, self-use and subsequent saves return the 4 to the payer. Applying furniture earns no further credits.

[Studio](../scripts/characters/studio.mjs) stores designs, receipts and credit entries in `~/.ekza/character-studio/studio.sqlite` by default. Override the directory with `EKZA_STUDIO_DATA`. One process owns the database. Restart refunds interrupted requests and keeps completed drafts. The database stores a request fingerprint and the reply, omitting the original brief. A reply can echo the brief. Only the player sees the full design in history. Participants see reported input/output counts, model, attribution and credits. Losing the cookie loses access to that identity.

## Verifying the pilot

Run `npm run ts:check` and `npm test`. With a local model installed, run `node scripts/characters/smoke-local.mjs` to check two languages and accounting in a temporary in-memory session. To try the whole loop, choose a profile name in **My GPU**, create a designer, connect an operator, and gift a turn. In a separate browser profile on the same origin, open the character link, choose a sponsored turn, and save the result. Inspect the history in both profiles. JSON exports omit the brief, reply and list of props. Pairing keys belong to this session only.

In the local **Server room**, telemetry reads the pilot pool. The GPU indicator counts only the local model when Ollama reports allocated GPU memory. This legacy room indicator excludes NPC-only workers. See **My GPU** for per-worker measurements. The education pool, its balances and private Kepos sessions are separate. The optional planet server uses temporary storage and an offline test supply. The browser has no chain state in this mode.

## Limits and next steps

Worker reports cannot prove hardware, model or actual token usage. Separate cookies can simulate different players. Credits have no cash value, payout or token conversion.

A future shared version could use Hub identities and versioned character permissions, reuse [Education](education.md) operator consent and review, and support [Private GPU](private-gpu.md) for personal inference. Durable multiplayer rooms would need server-side ownership, catalogue and revision checks when applying a design.
