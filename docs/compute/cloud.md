# Ekza Compute · Cloud fallback

[Architecture](README.md) · [Protocol](protocol.md) · [Economy](economy.md) · [Two physical machines](hardware.md)

Orbit Kitten chat is the first use case. The creator opts into cloud fallback, sets a limit and selects an allowed model. If the primary worker drops out, the cloud takes the next eligible attempt. Subsequent turns return to the primary when it recovers. Guide retains memory. Without permission or budget, guests get a local hint.

## Roadmap

1. **Isolated Runpod pilot.** Add a Serverless queue as a second worker in Rust Compute. Keep the model profile, response validation, one deadline, one reservation per turn and a single winner. Test with a local HTTP simulator without credentials or rentals.
2. **Kitten drill.** In a temporary room, test a normal turn, primary failure before acceptance and recovery. Verify a single visible reply and a single charge across retries using Room events, Kepos history and PostgreSQL entries. Test cancellation, delays and exhausted budgets separately.
3. **Controlled cloud run.** With separate approval, check service and data terms, pricing, model and handler image. Use an isolated endpoint with zero to one worker, a short idle timeout and an external spending cap. Send only synthetic dialogue. Verify costs and resource deletion through the API. Measure cold and warm starts separately.
4. **Resource management.** Record the Hub owner, provider, external ID, expiry and limit for each rental. Log creation, stop, deletion and reconciliation. Reconcile after restart and check for leftover disks. An uncertain creation outcome blocks another purchase until resolved.
5. **Hub dashboard.** Let owners choose personal, community or managed capacity, enable fallback, review characters and disable service independently. Show the actual worker, availability, latency, accepted turns, retry costs and remaining budget.
6. **External API.** After a limited pilot, expose the same operations with project permissions, quotas, idempotency keys and an audit log. Rendering gets its own profile and acceptance criteria.

## Boundaries

- Select compute providers and payment methods independently. Connecting a wallet grants no permission to share conversations. Exclude private jobs and history from other conversations. Real guests require explicit processing consent and a retention policy review.
- A request can have multiple attempts. Charge the client once on publication. Track provider costs separately, including incomplete attempts, model loading, idle time and storage. Cancelling HTTP may leave charges running. Hold uncertain costs until reconciliation.
- Ekza owns provider rentals under its account. Hub records project usage rights. Rentals under a customer's account require a separate authorized connection. Confirm resale and control transfer terms with the provider before launch.
- Keep the agreed model profile and verify the exact build before marking a worker ready. If time runs out after generation starts, the guest may only get a hint. Never publish results from an expired assignment.
- Report simulator, local GPU and rental metrics separately. Simulator results give no evidence of real Runpod availability, performance or price.

## First-run acceptance criteria

Deliver three replies in order without duplicates. Publish via fallback only when the primary is unavailable. Local hints are free. Synthetic tests leave production queues untouched and require no Rust protocol changes. Only the local scenario is available pending provider validation.

[Runpod queue](https://docs.runpod.io/serverless/endpoints/send-requests) · [Serverless pricing](https://docs.runpod.io/serverless/pricing) · [Endpoint management](https://docs.runpod.io/api-reference-v2/serverless/create-a-serverless-endpoint)

## Reproduce the test

Run from the Space root with Node.js 24 and [prebuilt pilot dependencies](pilot.md). The adapter test needs only Node.js. The room also requires Room, Compute and Kepos binaries, Docker and a local PostgreSQL 17 image.

```sh
node --test scripts/testing/runpod.test.mjs
npm run gpu:failover
```

Both workers are simulated by default. To use a physical primary, select an approved Ollama port on 127.0.0.1. For a remote machine, use a temporary loopback-only SSH tunnel with a verified host key. Substitute a free local port for 11434. Verify device availability and the [pinned Gemma build](../../scripts/teachers/model.mjs). Avoid conflicting workloads.

```sh
npm run gpu:failover -- --primary-port 11434
```

The port applies only to the primary. The [Runpod simulator](../../scripts/testing/compute-pair/runpod.mjs) runs on 127.0.0.1 with a disposable test key in both cases. The command has no paid mode and reads no Runpod key. Leave other pilot settings unset, including report export, shared manager and donation mode. The test uses isolated temporary slots, a synthetic guest, real Room, Guide, Kepos and Compute services and a disposable database. It makes no public payouts or on-chain exports of the test operator.

### What switches

The [scenario](../../scripts/testing/compute-pair/kitten-cloud.mjs) sets two estimated durations in the test database, 3500 and 6500 ms. The scheduler selects the faster ready worker. After turn one the test interrupts the primary upon receiving the second offer, before acknowledgment. After 800 ms Compute offers the same job to the fallback with a new attempt number, the original deadline and the same reservation. Rust selects the winner without database overrides.

Once the old session expires (15 seconds after the last heartbeat), the scenario registers the primary again and waits for readiness. The cloud still has capacity for one job. Turn three verifies primary selection and inclusion of the fallback reply in context. Reconnection time is excluded from turn three. Power and production services remain on. Disconnection after generation starts is a separate [scheduler limitation](hardware.md#2026-12-31-drill).

### Adapter boundary

The [queue client](../../scripts/gpu/cloud/runpod.mjs) sends one POST to `/run`, polls `/status/{id}` and tries `/cancel/{id}` on interruption. Never resubmit if the ID is unknown. The request carries only the profile, build ID and synthetic context. A custom endpoint must implement the [Guide handler contract](../../scripts/gpu/cloud/guide.mjs) with the same reply rules and token limits. Public models with a different response format are incompatible.

The pilot permits one concurrent generation and up to two requests per process. Deduct capacity before sending and keep it deducted after ambiguous failures. This local guard limits requests. A provider spending cap and persistent expense ledger are future work.

## Results on January 1, 2027

One synthetic conversation using a physical RTX 4070, local Gemma 4 Q4 and simulated Runpod. Chat latency runs from the guest request, including ticket acquisition, to receipt in Room.

| Turn | Worker | Adapter time | Chat latency | Input / output tokens |
| --- | --- | ---: | ---: | ---: |
| 1 | RTX 4070 | 4542 ms | 4887 ms | 490 / 54 |
| 2 | Local Runpod simulator | 128 ms | 1121 ms | Test fixture |
| 3 | RTX 4070 | 5240 ms | 5597 ms | 563 / 49 |

The model occupied 7223 MiB of GPU memory. Peak whole-device utilization reached 96%. These figures describe the local test only.

The ledger recorded four attempts, three unique deliveries and three charges despite repeated acknowledgments. Test credits totaled 1800 for the primary, 900 for the simulator and 300 for the protocol. The forest hint was free. There were no external Runpod calls or rental costs.
