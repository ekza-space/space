# Ekza Compute implementation plan

[Architecture](README.md) · [Protocol](protocol.md) · [Orbit Kitten budget](economy.md) · [OpenAPI](openapi.yaml)

<a id="shared-gpu"></a>

## 1. One GPU, one limit

**Owner goal.** Connect a computer once, separately approve Kitten and student assistance, inspect load and pause volunteer work. Keep personal chat available offline from Compute. Start with one computer, one local Ollama instance, one resource group and one concurrent model call. Extra ports and characters add no capacity.

### Existing code

| Area | Shared | Still separate |
|---|---|---|
| Server room and classroom onboarding | [Pairing, launch command and revocation](../../src/features/teachers/ComputerLink.tsx) | Assistance scope, NVIDIA inventory and Education grants. Space's Compute screen currently shows Education data |
| Ollama checks | [Local tag, build and text generation validation](../../scripts/gpu/ollama.mjs) | Education requires Q4, personal Kepos supports MLX, Guide pins a manifest and Workshop pins the first verified build |
| Two Guide connection paths | [Lock](../../scripts/gpu/slot.mjs) held for the updated process lifetime under one home directory | [Legacy route](../../scripts/characters/guide-worker.mjs) and [pilot](../../scripts/characters/compute-agent.mjs) remain alternatives for migration and rollback |
| Dispatch and acknowledgment | The [local pilot](pilot.md) exercises Room, Guide, Kepos NPC, Rust scheduling and PostgreSQL with two simulators | The [pilot server revision](https://github.com/ekza-space/ekza-rust-server/tree/007662682766d02cff8f2d0ad6ddc0d2e53a26b6) was on a separate branch before physical testing |

**December 31, 2026 check.** The [manager](../../scripts/gpu/manager.mjs) coordinates updated macOS and Linux clients in opt-in [shared mode](shared-gpu.md). Three processes made 50 calls to one Ollama simulator. Peak concurrency fell from three to one. The [application test](../../scripts/testing/gpu-workloads.test.mjs) covers all 50 calls and Guide refusal before text release. The [manager test](../../scripts/testing/gpu-capacity.test.mjs) covers contention, cancellation, worker loss and owner priority. Physical GPU performance required a separate drill.

**Remaining risk.** Without shared mode, personal Kepos, Workshop and Education can generate independently of Guide. Loaded models and VRAM use do not establish next-call rights. Even calls to one loaded model can compete. A lifetime lock around each client would let idle clients block others.

### Decision owners

| Decision | Sole authority |
|---|---|
| Remote job placement | Regional Compute scheduler. Each mode retains only its previous route until migration |
| Immediate GPU availability | One local process per resource group holds the lock, enforces aggregate concurrency and honors owner pause |
| Application eligibility and data sharing | Each adapter verifies its own grant. Education pairing grants no access to Kepos, guests or private history |
| Result attribution | Application confirms delivery. Compute distinguishes attempts from accepted output. Education points and character statistics retain separate rules |

### Sequence and current limits

1. **Reproduce contention.** Extend the [two-process test](../../scripts/testing/guide-slot.test.mjs) with a local Ollama simulator that holds the first request and counts concurrent calls. Exercise one model from the owner, Guide and Education. Keep metrics only. Record baseline and add T09 and T12 before connecting the first client.
2. **Separate process ownership from scheduling.** Decouple resource control from network sessions. One owner process holds the existing lock. Adapters request time over a private OS channel using workload class, request number and deadline. Keep text, library paths and keys in adapters. Grant one operation at a time, including warm-up and probes. Late responses cannot release other slots. If execution might survive disconnect, suspend grants until release is confirmed.
3. **Personal Kepos and Guide first.** Apply one limit to [personal generation](../../scripts/gpu/local.mjs) and [Guide](../../scripts/characters/guide-device.mjs). The owner gets the next free slot without interrupting active output. Temporary guest chat has no owner priority. Decline busy offers before receiving text. Local owner work survives scheduler outages. Shared mode blocks new calls if the local manager is down.
4. **Education, then Workshop.** Connect [volunteers](../../scripts/teachers/pool.mjs), [lead worker](../../scripts/teachers/worker.mjs) and [characters](../../scripts/characters/local-model.mjs) in order. Cover draft validation, cancellation and retry. Limit every local call, including direct offline use. Preserve volunteer checks, separate credentials, guest consent and host selection. Keep NPC assignment counts independent.
5. **Show one device state.** Owners have local controls, queue and statistics. The server room currently selects launch permissions without streaming live browser telemetry. Surface availability, occupied slots, per-app permissions and refusal reasons. Pause stops new volunteer work. Revocation targets a selected app. Separate busy time, attempts and delivered replies. Avoid counting devices by registrations. Show verified local data only until installations have shared identity.

### Definition of done

- [x] Fifty overlapping requests from competing processes using the same model peaked at one simultaneous call per test group.
- [ ] Repeat with a cold model, contention during real warm-up and after Ollama restart.
- [x] Busy Guide requests no text. Personal requests go next. Pausing or revoking one app grants others no extra rights.
- [x] On the [local rig](../../scripts/testing/gpu-workloads.test.mjs) a second Guide cannot register until the first exits. Lost acknowledgments retry delivery without regenerating. [Late release](../../scripts/testing/gpu-capacity.test.mjs) leaves the next owner unaffected.
- [x] In a joint Guide, Education and Kepos run the private marker reached only the local model. It was absent from manager commands, status, client output and Compute packets.
- [x] [Two physical nodes](hardware.md#2026-12-31-drill) handled parallel work, recovered from two disconnects and credited repeated acknowledgments once.
- [ ] **Before switching Guide**, bound the wait for workers lost after acceptance. One test expired after 14.53 s. Renew execution rights per attempt. On expiry exclude that attempt, check time left and allow at most one retry elsewhere. Test late output, stale heartbeat, logs and a healthy slow GPU.
- [ ] After each migration remove independent capacity decisions. Retain transport, authorization and business rules. Rerun Education, personal relay and end-to-end Kitten tests.
- [x] In eight concurrent pairs each computer took one job per pair. The [report](hardware.md#2026-12-31-drill) covers assignment latency, p50 and p95 to test-client receipt, utilization, accounting and recovery.
- [ ] Measure Room-to-player ACK latency and hint share under load per section 4. Physical tests covered only Compute and a test consumer.

### Checks from the Space root

The first two commands use fixtures. The relay has its own dependency file. Both Education scenarios need a prebuilt sibling room server and temporary accounts. PostgreSQL delivery requires the [pilot environment](pilot.md). These checks measure no GPU performance.

```sh
node --test scripts/testing/gpu*.test.mjs scripts/testing/compute-agent.test.mjs scripts/testing/guide-slot.test.mjs scripts/testing/guide-service.test.mjs
npm --prefix scripts/gpu/relay test
node scripts/smoke-teachers.mjs
node scripts/smoke-education.mjs
node --test scripts/testing/compute-pilot.integration.mjs
```

**Rollback.** Switch the whole group together. Stop dispatch, confirm resource release and restore one previous handler. Never run old processes alongside shared mode. Preserve bindings and history. Remove legacy Guide only after physical validation and an agreed observation period.

**Outside this iteration.** Public Hub registration, network Education scheduling, P2P, a broker, blockchain and payments remain separate decisions. Add rendering as a second workload after validating the shared local limit. Define safe scene formats, frame validation and how soon long jobs yield to owners. Reuse the scheduler.

## 2. Acceptance scenarios

| ID | Condition | Required result |
|---|---|---|
| T01 | Two ready installations and guests. Route guest A's third turn elsewhere | Two parallel jobs. Only A's next job contains A's marker. Both machines use the same profile revision |
| T02 | Two simultaneous requests for one slot, repeated `accept` and two identical `finish` calls | One active assignment, one final attempt, one cost row. Reject conflicting retries |
| T03 | A fails early, B finishes the retry and A replies late | Track known runtime separately. Only B wins. Late packets leave A's new slot intact |
| T04 | One tab asks and another clears history during generation | Candidate cannot restore history or trigger another publication. Test both clear and commit orderings |
| T05 | Warm-up over a minute, `busy`, no slot or explicit pause | Chat stays live. Agent receives no new text. Portal questions get the right button without inference |
| T06 | Revoke between offer and acceptance, then during generation | Withhold context in the first case and discard output in the second. New sessions and stale `epoch` cannot bypass revocation |
| T07 | Lose `POST /jobs` response, `finish` HTTP confirmation and post-publication ACK | One `job_id`, one accepted reply, one chat entry per client. Keep `published` until ACK |
| T08 | Stop scheduler before offer commit, after dispatch or after selection before body return | Retry keeps deadline. New leader excludes the old. Allow a hint if body lost. Preserve Guide's sole recorded decision |
| T09 | Run Guide, Education and personal generation on one group | Enforce concurrency, give the next slot to the owner and exclude personal text from Compute packets |
| T10 | 50 simultaneous clients, 2 slots, fixed 5 s generation, queue ≤ 1.2 s | Start two generations when free. Limit others or offer hints without backlog or deadline extensions |
| T11 | Disconnect database, recover and redeliver outbox events | Require persisted assignment before execution. Credit once. Every reconciled acknowledgment has a winner |
| T12 | Two processes on one installation, stale heartbeat after reconnect, restart during ongoing Ollama generation | Second process cannot steal session. Ignore stale signals. Resume only after confirmed release |
| T13 | Volunteer without consent, revoked consent, wrong region or incompatible model | No text even on retry. Personal mode remains private |
| T14 | Invalid volunteer text, inflated counters or unchecked draft. Reviewer offline | No publication or credit for unchecked drafts. Isolate suspect measurements. Review earns no second reply fee |
| T15 | Partition regions and try registering one installation on both sides | One active epoch. Suspend dispatch without current rights. Keep previous context in its region |

Check negative properties throughout. Keep message markers out of access logs, metrics, traces, analytics events, crash dumps and Compute storage. Use synthetic conversations only. Inject delays and failures for protocol tests and run performance tests independently without injection.

## 3. GPU sizing

Size each region, profile and trust combination separately using concurrent slots on warmed devices. Assume one slot per independent GPU or group until load-tested. Local hints avoid GPU demand.

```text
Q = model requests in the peak minute
S = mean slot occupancy per attempt in seconds
A = mean attempts per request including failures
U = target utilization, e.g. 0.65
N = ceil(Q × S × A / (60 × U)) + spare slots
```

| Scenario | Q | S | A | U | Warm slots including one spare |
|---|---:|---:|---:|---:|---:|
| Small pilot | 6 | 5 | 1 | 65% | 2 |
| Active room | 30 | 5 | 1 | 65% | 5 |
| Multiple rooms | 120 | 5 | 1 | 65% | 17 |
| Same rooms, longer replies and retries | 120 | 8 | 1.1 | 65% | 29 |
| Regional example | 1,200 | 5 | 1 | 65% | 155 |

These planning scenarios give no latency guarantee. Warm GPU-1 replies took roughly 3.5–6 seconds, insufficient for production p95. Include execution, transfer and release in slot occupancy. Account for peak online share and correlated operator downtime. Keep spares on independent hosts. Losing four slots on one host exceeds a single spare.

Sum measured throughput across compatible groups in mixed fleets. Measure groups above concurrency one at actual concurrency instead of extrapolating single-run throughput. Size reviewer capacity separately.

**Review bottleneck.** Volunteers handle 60 of 120 jobs per minute. At 5 seconds per generation and 2 seconds per volunteer review, trusted workers need `60 × 5 + 60 × 2 = 420` seconds per minute. At 65% utilization allow 11 active trusted slots and 8 volunteer slots plus separate reserves. Adding volunteers without reviewers can increase latency.

**Current Kitten limits.** Guide issues 8 tickets per browser and 90 per room per minute, allowing 6 active requests per process and one per browser. The Rust bridge has 8 slots. Even 17 ready GPU slots cannot bypass these limits. Keep them on the first two-node rig. For larger loads benchmark Guide ingress, scheduling and the full path separately. Relax limits only after measurement, preserving spam and cost controls.

## 4. Metrics before expansion

| Metric | Measurement | Initial pilot target |
|---|---|---|
| Latency | Room acceptance to client receipt. Separate hints, generations and errors | Warm trusted workers at design load deliver successful inference at p95 ≤ 12 s. Report missing client ACKs |
| Dispatch delay | Compute intake to first offer. Show refusal share alongside | p95 ≤ 1 s. Fall back promptly to hints without capacity |
| Success | Acknowledged model replies / eligible requests from ACK-capable clients | ≥ 95% at design load. Include refusals, timeouts and fallback hints in denominator |
| Integrity | Duplicate publications, cross-user context, slot overruns and duplicate credits | Zero for every counter in every scenario |
| Quality | Fixed short RU, EN and ZH prompts, conversation continuity and unwanted actions | Zero unauthorized actions or memory leaks. Review coherence manually before profile changes |
| Device state | Warm-up, slot reservation, active seconds, measured load, model and errors | Separate job occupancy from utilization percentage. Label missing sensors unknown |
| Cost | Measured costs of all attempts and reviews divided by acknowledged generations | Set budget before admitting external nodes. Compare against owner hardware baseline |

These are **proposed test targets**. Start with 1,000 synthetic turns, then at least 24 hours of repeated peaks and node loss. Report p50, p95, p99, sample size, rejection and hint rates over the same interval. Keep languages and workloads separate. Record slot, traffic, storage and validation costs. Exclude player, device and conversation IDs and full text from public metrics.

Correlate `turn_id → job_id → attempt_id → reply_id` in a restricted log. Provide dashboards by region, profile and state and emergency stops for generation, individual nodes, apps and the external pool. Stop dispatch immediately for cross-user memory, double slot assignment, consent bypass or double credit.

## 5. Release and rollback

1. **Baseline.** Keep current Guide routing. Measure durations and concurrent attempts. Compare the new scheduler using synthetic metadata without duplicating live requests.
2. **Isolated validation.** Use a separate test server and database, two simulators and then two independent trusted devices. Check restarts, limits and cleanup. Track usage without awarding points.
3. **Internal pilot.** Add a `legacy | compute | tips_only` switch. Choose per conversation and pin per turn. Dedicate a host or drain its previous handler first. Never poll both routes for one resource group.
4. **Limited release after separate approval.** Verify backup and restore. Migrate whole sessions in stages such as 5%, 25% and 100%. Without physically distinct capacity, switch through `tips_only`. A single host cannot run both pilot and production pools concurrently.
5. **Rollback.** Route new turns to `tips_only`. Stop dispatch, drain or expire jobs, close the agent epoch and confirm local release. Restore the previous process and `legacy` route. Reconcile IDs and history. Use additive migrations only and preserve real conversations.
6. **Next region.** Set regional thresholds and a minimum number of independent operators. Test twice peak load, node and failure-domain loss, backup restore and deletion reconciliation. Agree on data handling, support languages and on-call coverage before admitting real users.

### Decisions before a public pilot

- Select a second independent host and owner permitted to receive Guide context under the current notice.
- Choose PostgreSQL hosting, region, budget, recovery time and tolerated data loss. Verify Registry isolation, backups and restoration in a test environment.
- Assign incident and revocation responsibility. Name approvers for model revisions and moderation rules in each language.
- Decide whether acknowledged replies measure interest. Initially count unique profiles once per character per day, exclude verified self-interactions and report anonymous guests separately. This metric alone cannot justify automatic token issuance.
