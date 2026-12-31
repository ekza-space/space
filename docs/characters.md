# Character Studio

This opt-in local pilot lets a player ask a character to furnish a room. It tests whether people keep the results and which authors and operators contributed. It runs separately from the deployed site.

## Run locally

Use Node 22.13+ with `node:sqlite`. From the Core checkout with dependencies installed, run `npm run characters` and open [Character Studio](http://127.0.0.1:7195/characters.html). The free template uses a fixed design for each style. It ignores the brief and needs no worker.

For both local inference and playable rooms, run `npm run characters -- --local --rooms`. The two flags work independently.

- `--local` starts a worker that needs Ollama running at `127.0.0.1:11434` with `gemma3:4b` already installed. Set `EKZA_MODEL` to select another installed model.
- `--rooms` starts the prebuilt sibling `../ekza-rust-server/target/debug/server` with temporary room data. Save a design in Studio, then open [Planets](http://127.0.0.1:7195/space/1#planets) in the same browser profile. Rent a room and choose **Furnish → Designs**. This inserts the props into your draft as one undoable edit. Choose **Save room** to commit the layout. The room fixture is discarded on exit. Saved designs survive.

To contribute from a separate session, pair an operator in Studio and run `npm run characters:worker -- --pair` in another terminal. Paste the key at the hidden prompt. Pairings expire when Studio stops. Each worker uses its own local Ollama. A character's author can recommend an online operator or clear the preference. The player chooses the operator for each request.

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

In the local **Server room**, telemetry reads the pilot pool. The GPU indicator counts only the local model when Ollama reports allocated GPU memory. Physical card count and remote VRAM remain unknown. The education pool, its balances and private Kepos sessions are separate. The optional planet server uses temporary storage and an offline test supply. The browser has no chain state in this mode.

## Limits and next steps

Worker reports cannot prove hardware, model or actual token usage. Separate cookies can simulate different players. Credits have no cash value, payout or token conversion.

A future shared version could use Hub identities and versioned character permissions, reuse [Education](education.md) operator consent and review, and support [Private GPU](private-gpu.md) for personal inference. Durable multiplayer rooms would need server-side ownership, catalogue and revision checks when applying a design.
