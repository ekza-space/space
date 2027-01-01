# Run the Ekza Compute pilot locally

Snapshot as of December 31, 2026. [Architecture](README.md) · [Protocol](protocol.md) · [Milestones and acceptance criteria](rollout.md)

One Orbit Kitten responds to two visitors through different installations. This test runs Room, Guide, SQLite, kepos-npc, Compute and PostgreSQL. Two deterministic functions stand in for local generation. A local fixture supplies the blockchain state for room admission. Headless Socket.IO clients exercise routing, conversation memory and delivery. The results cannot measure GPU performance.

[Orbit Kitten test budget and settlement export](kitten-billing.md)

[Switch Orbit Kitten to the Runpod fallback and back](cloud.md#reproduce-the-test) uses the same temporary room and separate test assignments.

## Run the tests

Check out the [room server](https://github.com/ekza-space/ekza-rust-server/tree/007662682766d02cff8f2d0ad6ddc0d2e53a26b6) next to the client as `ekza-rust-server`. The test uses revision `0076626` on `feature/compute-pilot`. Install the Space dependencies, Node with `node:sqlite` (tested on 25.6.1), Rust 1.89, Docker with a local `postgres:17-alpine` image and the Kepos NPC executable supporting `kepos.npc/1`. Set `EKZA_NPC_BINARY` to its absolute path if it lives outside the sibling `Kepos` or `dev-os` checkout.

Run these commands from the client root. For a fresh server checkout, first run `git clone --branch feature/compute-pilot https://github.com/ekza-space/ekza-rust-server.git ../ekza-rust-server`.

```sh
(
  cd ../ekza-rust-server &&
  cargo test --locked --lib compute:: &&
  cargo build --locked --features compute --bin compute &&
  cargo build --locked --bin server &&
  node --test e2e/compute/pilot.test.mjs
)
node --test scripts/testing/compute-pilot.integration.mjs
node --test scripts/testing/*guide*.test.mjs scripts/testing/compute-agent.test.mjs
npm run ts:check
```

Each integration test starts its own temporary PostgreSQL instance on a random IPv4 loopback port with disposable credentials. The server test applies the schema and checks ten API operations, races, worker loss, scheduler restart and database export. The second test connects two clients to room 1. Cleanup stops the test processes and removes only their data. The harness runs independently of user services and Supabase.

## Observed results

| Condition | Automated check |
|---|---|
| Concurrent requests | The first simulated worker waits for the second to start. They get different jobs with separate histories. |
| Alice’s worker loses access | Another installation handles her next question. Its context includes Alice’s first message and excludes Bob’s. |
| Lost acknowledgement | The same ID returns the same result. Different text under that ID produces a conflict. Only one reply appears. |
| Bob acknowledges someone else’s reply | The count stays unchanged. Two deliveries acknowledged by the author count once. |
| History cleared before completion | The request is cancelled. The second client receives no late reply. Reading the original user’s history again returns an empty list. |
| Compute disabled | A mushroom question opens the forest hint. An open-ended question gets a local hint. Neither earns credit. |

## Implementation

1. The Rust scheduler ranks ready installations by predicted latency and recency of use. It bounds pending requests and retries at most once on another node. Each installation has one trusted group and one slot. The region allows six outstanding requests. The operator supplies timing estimates.
2. Agents receive text only after accepting the offer. Local mode pins the model, weights digest, parameters and response schema. Before taking live work, the CLI checks Ollama and runs a test generation. A second agent under the same user cannot share the group. If Ollama may still be running after a disconnect, keep `~/.ekza/compute/slot-0.lock` until an operator checks. The `~/.ekza/compute/pause` file suspends new assignments.
3. Build the Compute binary with the `compute` feature. The scheduler holds an ownership lock on a single PostgreSQL connection. Text lives in memory within the time budget. Losing the owner closes outstanding jobs. State, token counts and the selected worker remain available for reconciliation.
4. Enable the route in Guide and Room together with `EKZA_GUIDE_COMPUTE=1` and a private `EKZA_GUIDE_CALLBACK_PORT`. Without the flag, routing stays unchanged. The browser receives no service keys. Guide commits the decision and events in one SQLite transaction. The author’s client acknowledges receipt after the chat record commits. Guide retries a lost acknowledgement with the same ID. Navigation works without generation.
5. This local test uses two simulated workers. Opening the network and using independent GPUs require a separate drill.

### Prevent two Guide workers from running together

In standalone mode the [legacy worker](../../scripts/characters/guide-worker.mjs) and [Compute agent](../../scripts/characters/compute-agent.mjs) hold [the same lock](../../scripts/gpu/slot.mjs) for their lifetime. This protects updated processes sharing a home directory. A second process exits before registration, polling or warm-up. A different Ollama port adds no capacity. Only Compute observes `pause`.

To switch, stop dispatch on the old route, then let the process finish its request and exit on SIGTERM. Verify that both the process and local computation have stopped before starting the replacement. A forced stop can leave a lock directory behind. Never delete it automatically on a timer. Reverse the sequence to roll back. Never compare both versions on live messages.

Enable the [local manager](shared-gpu.md) to share capacity across updated clients. It holds the group lock. The Compute agent reserves the GPU before receiving text and protects its registration separately. Other home directories, older versions and third-party Ollama clients remain outside this protection. A web release leaves the active Guide server and GPU untouched.

## Accounting and limits

The temporary server exposes `compute.operator_totals` for reconciliation. In Guide, `node scripts/characters/guide-report.mjs --compute` reads `hall.sqlite` under `EKZA_STUDIO_DATA` and groups unique browser profiles, acknowledgements and tokens by UTC day and operator. Deleting a profile’s history removes its contribution from this local report. Compute retains attempt counters. They neither identify people nor determine payouts.

A [separate drill on two physical GPUs](hardware.md#2026-12-31-drill) uses two trusted computers, a protected channel and a temporary database. The Room integration test above still runs on localhost with simulated generation. Shared hosting for personal Kepos and Education, automatic Hub enrollment, scheduled PostgreSQL metadata cleanup, payouts and cross-region failover are outside this pilot. Never run a second agent alongside the live kitten on GPU-1.
