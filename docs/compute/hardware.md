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
