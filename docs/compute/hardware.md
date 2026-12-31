# Two-device Compute drill

[Compute pilot](pilot.md) · [Local GPU manager](shared-gpu.md) · [Rollout](rollout.md#shared-gpu)

Run this drill only on two trusted machines with permission to use their GPUs. The controller starts a disposable loopback Compute process and PostgreSQL instance using the [pilot prerequisites](pilot.md). Each worker runs its own local manager, checks a pinned Ollama build and uses one Guide slot. The controller generates synthetic requests. It acts as the consumer for commit, publication and duplicate acknowledgement events. No room, player history, production credentials or payments are involved.

## Rehearse locally

From the Space checkout with the adjacent Rust server at the revision in the pilot guide, run the following command. The default uses two mock Ollama endpoints and isolated homes. Both the scheduler and the agent processes are real.

```sh
node --test scripts/testing/compute-pair.integration.mjs
```

Set `EKZA_PAIR_LIVE=local` for one real local MLX device and one simulated peer. The log field `hardware` distinguishes 0, 1 and 2 requested real endpoints. Confirm distinct physical hosts and sample actual GPU utilization separately. Model memory alone cannot establish that two cards ran.

## Connect a second host

1. Reserve both computers for the test. Stop incompatible workers gracefully and ensure any previous generation has finished. Plan independent automatic restoration before interrupting an active service. The test scripts do not control services.
2. On the controller, use Node 24, Ollama with the approved MLX build of `gemma4:26b`, Docker with the cached PostgreSQL image and the built Compute binary. On the peer use Node 22.13+ and the approved Q4 build of `gemma4:26b-a4b-it-q4_K_M`. See [model pins](../../scripts/gpu/local.mjs). Both models have separate manifests. Do not substitute a tag or bypass validation.
3. Put the same reviewed revision of the worker and its imports on the peer in a private directory. For a minimal archive, run this command on the controller and extract the archive in the peer directory.

```sh
git archive --format=tar HEAD \
  scripts/testing/compute-pair/worker.mjs \
  scripts/characters/compute-agent.mjs scripts/characters/compute-client.mjs \
  scripts/characters/guide-device.mjs scripts/characters/local-model.mjs \
  scripts/gpu/manager.mjs scripts/gpu/capacity.mjs scripts/gpu/ollama.mjs scripts/gpu/slot.mjs \
  > /path/to/private/peer.tar
```

4. Provide a trusted local executable launcher. It receives one argument, the disposable Compute port. It must preserve stdin for the one-time installation grant and fault controls and stdout for JSON telemetry. Keep SSH host key verification on. Verify beforehand that the reverse forward binds only IPv4 loopback on the peer. Use a fresh connection per worker and disable shell tracing. Adapt the alias and absolute paths in this example.

```sh
#!/bin/sh
set -eu
case "$1" in ''|*[!0-9]*) exit 2 ;; esac
exec ssh -T -o BatchMode=yes -o StrictHostKeyChecking=yes -o ForwardAgent=no \
  -o ExitOnForwardFailure=yes -o ControlPath=none \
  -R "127.0.0.1:$1:127.0.0.1:$1" trusted-peer \
  "exec /usr/bin/node /path/to/private/scripts/testing/compute-pair/worker.mjs $1"
```

5. Both local Ollama ports default to 11434. Set `EKZA_PAIR_LOCAL_PORT` and `EKZA_PAIR_REMOTE_PORT` independently if necessary. Only Compute crosses the tunnel. Keep Ollama private.

```sh
EKZA_PAIR_LIVE=1 EKZA_PAIR_PEER=/path/to/trusted-launcher \
  node --test scripts/testing/compute-pair.integration.mjs
```

6. Verify both workers drained, the temporary database exited, no tunnel remains and the original operators are healthy. If a lock remains, follow the [recovery procedure](shared-gpu.md#stop-recover-or-revert). Remove only the test files staged for this run.

## Interpreting the run

- Each pair contains two simultaneous independent jobs. Both start with the same six-second scheduling forecast. The test checks that each device wins one job. This does not predict the distribution of a stream of unrelated requests.
- In the first fault the peer receives an offer and exits before accepting. A second attempt can use the other slot after the 800 ms acceptance window.
- In the second fault the peer generates a real result and exits before sending it. The scheduler receives no failure notice. A new job checks the surviving device during the pending turn. The old session must expire before a fresh worker can register. The script tests process loss at protocol boundaries, without cutting power or stopping a GPU driver.
- Candidate time covers submission to retrieval by the test consumer. Assignment time uses the first offer timestamp in Compute. These exclude delivery to an actual player. Report failed and expired jobs alongside latency. The script checks receipts, contribution counts, empty active attempts and absence of the synthetic prompt marker from a database dump.

## 2026-12-31 drill

[Space 7477796](https://github.com/ekza-space/space/commit/74777969aa8fa3da8cd62a1c94078f71b595db5c) · [Rust scheduler 0076626](https://github.com/ekza-space/ekza-rust-server/blob/007662682766d02cff8f2d0ad6ddc0d2e53a26b6/src/compute/scheduler.rs)

Two physical hosts processed 24 synthetic jobs. The test consumer acknowledged 23 unique results. The database recorded 25 attempts, including one unaccepted offer and one accepted job that expired without a result. There were no duplicate receipts, open attempts or occurrences of the prompt marker in the database dump. Each accepted result was acknowledged twice with the same event ID.

| Measurement | A · Apple M4 Pro, MLX | B · RTX 4070, Q4 over SSH |
| --- | ---: | ---: |
| Warm-up including registration and probe | 489 ms, already resident | 10,674 ms, cold |
| Model memory reported at first probe | 15,365 MiB | 7,223 MiB |
| Peak device utilization sampled during the run | 100% | 99% |
| Wins in eight concurrent pairs | 8 | 8 |
| Acknowledged jobs across all phases | 15 | 8 |
| Reported input / output tokens for acknowledged results | 1,555 / 306 | 828 / 175 |

Host-wide utilization came from the macOS GPU counter and NVIDIA's management utility at roughly 250 ms intervals. It is not attributable exclusively to one process. The two builds, memory placement, network paths and response lengths differ. This is a routing experiment with short greetings. It does not rank GPU performance.

### Submission to candidate

Six initial pairs and one English pair after each reconnect. Times are nearest-rank percentiles in milliseconds. Each language had a small sample, so p95 and p99 both equal the slowest observation in each row. Compute assigned every initial offer in the admission tick at millisecond resolution. Network delivery to the agent took additional time.

| Requested language | Samples per device | A p50 | A p95 | B p50 | B p95 |
| --- | ---: | ---: | ---: | ---: | ---: |
| English | 4 | 565 | 687 | 2,370 | 2,484 |
| Russian | 2 | 617 | 621 | 2,256 | 2,296 |
| Chinese | 2 | 587 | 678 | 2,384 | 2,502 |

### Failure boundaries

1. **B exited before accepting.** The original job retried on A and reached the consumer after 1,460 ms total. A answered the next two in 591 and 660 ms. B rejoined under a new session and won one job in the next pair.
2. **B exited after generation, before reporting.** A completed another job in 613 ms while the original remained unresolved. The original expired after 14,533 ms without credit. A answered the next two in 595 and 613 ms. B rejoined and won another job. This differs from a lost acknowledgement of a finish already stored by Compute.
3. **Accounting.** B held local reservations for 30,620 ms across three sessions including warm-ups and probes. The scheduler measured 31,051 ms across started attempts including time waiting on the missing result. Neither measure is GPU execution time. Only eight B results earned a receipt.

### Decision

Keep the existing production route. The pilot allows 15,000 ms per job, reserves 500 ms for the return path and declares a session stale after 15,000 ms without a heartbeat. With 5,000 ms heartbeats and a six-second retry forecast, a silent loss after acceptance can leave too little time for a second attempt.

The next scheduler test should use a separate execution lease refreshed by the active attempt. If it expires and a different node can still finish, fence the first attempt and retry once under the original deadline. Reject late finishes and heartbeats from the old attempt, including across restart. Otherwise return an explicit fallback reason quickly. Test with slow healthy workers as well as disconnected ones before changing defaults. The drill did not measure a player-facing fallback, long conversations or sustained production load.
