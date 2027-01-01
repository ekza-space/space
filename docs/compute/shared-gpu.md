# Share one local GPU across Ekza apps

[Configure in Space](https://space.ekza.io/space/1#compute-guide) · [English](https://space.ekza.io/space/1?lang=en#compute-guide) · [Russian](https://space.ekza.io/space/1?lang=ru#compute-guide) · [Simplified Chinese](https://space.ekza.io/space/1?lang=zh#compute-guide)

[Compute pilot](pilot.md) · [Roadmap](rollout.md#shared-gpu)

The optional manager coordinates one local Ollama resource group on macOS or Linux under a single OS account. It allows one model operation at a time. A personal Kepos request takes the next available slot. Running work finishes first.

The manager opens a private Unix socket. It has no public port, account, model credentials or prompt log. Only use it with trusted programs running as your own OS user. A process running as you can claim a workload name. The manager controls local capacity. Your app still decides whom to trust, which model to run and what data can leave the machine.

## Start with one computer

1. Use Node.js 22.13 or later. Install the local model required by each app. Stop older workers and make sure no previous generation is running. Use updated clients from this repository or the corresponding Space downloads. Server updates and the separately hosted Kepos download have independent releases.
2. Open **Compute → How to connect a GPU** in Space. Download [ekza-gpu-manager.mjs](https://space.ekza.io/ekza-gpu-manager.mjs) and select the extra workloads you want to permit. In a checkout, replace `ekza-gpu-manager.mjs` with `scripts/gpu/manager.mjs` in the commands below.
3. Start the manager from the download directory and leave this terminal running. This example enables only personal Kepos and Education.

```sh
node ekza-gpu-manager.mjs start education
```

4. In **each** participating worker terminal, run the following command first. Then start that app normally with its own account, permissions and configuration. Repeat this step after opening a new terminal.

```sh
export EKZA_GPU_SHARED=1
```

For example, download the updated [Education worker](https://space.ekza.io/ekza-education.cjs) into the same folder and run the following in a second terminal. The worker asks for a separate Education registration if needed. The example runs for 60 minutes.

```sh
EKZA_GPU_SHARED=1 node ekza-education.cjs all gemma4:26b-a4b-it-q4_K_M 60
```

| Argument after `start` | Eligible work |
| --- | --- |
| No arguments | Personal Kepos only, including the [private host](../private-gpu.md) |
| `guest` | Temporary Kepos guest chats with an updated [relay host](../../scripts/gpu/relay/README.md). Desktop history mode always blocks guests |
| `education` | Local classroom generation and review. Existing approval rules still apply |
| `studio` | Character Workshop, room designs and [residents](../resident-gpu.md) |
| `guide` | Orbit Kitten on the [Compute pilot](pilot.md) or direct local Guide. The old standalone Guide process is exclusive and cannot join this manager |

Combine the arguments as needed. Selecting a workload does not enroll a computer, grant remote access or start a worker. Initial permissions come from the start command. Controls and statistics below last for that manager session.

## Inspect and control

Run these commands in another terminal. No shared-mode environment variable is needed for control commands.

```sh
node ekza-gpu-manager.mjs status
node ekza-gpu-manager.mjs pause
node ekza-gpu-manager.mjs resume
node ekza-gpu-manager.mjs disable education
node ekza-gpu-manager.mjs enable education
```

- `active` names the current reservation. `waiting` counts local waiters. `enabled` lists permitted workloads. `paused` stops new non-owner work, including guest chats. An active operation drains normally. Re-enabling a workload requires that it was allowed at startup.
- `totals` lists completed local transfers and time holding reservations in milliseconds. This includes model checks within a reservation and warm-ups. It measures neither GPU utilization nor delivered replies. A review or continuation can require multiple calls. Delivery and contribution accounting stay with the application.
- Guide checks for an immediately available slot before fetching visitor text. Other clients can wait up to 30 seconds, subject to their own deadlines. A paused or disabled role cannot enter the queue. The manager cannot stop an older client, a different OS user or another application that does not participate.

## Stop, recover or revert

Stop participating clients first. Use Ctrl+C in the manager terminal to drain current work and exit. A client with shared mode enabled fails closed when the manager cannot be reached.

If a running client disappears or generation ends in an uncertain state, `blocked` becomes true. A hard shutdown can leave `~/.ekza/compute/slot-0.lock` behind. The Compute agent also has a registration guard in `~/.ekza/compute/guide/slot-0.lock`. Pause and resume do not clear them. Stop the workers and manager, verify the local backend has finished outstanding work, then have the operator clear only the confirmed abandoned reservation. Never clear a lock on a timer. If the state is unclear, leave the reservation in place.

To revert, drain the group, stop the manager, unset `EKZA_GPU_SHARED` in the participating terminals and restart one standalone worker. Running independent workers against the same card can oversubscribe it again. Keep existing application registrations and personal libraries intact.
