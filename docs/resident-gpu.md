# Computers for resident conversations

The [Character Workshop](http://127.0.0.1:7195/characters.html?room=workshop) and [My GPU](http://127.0.0.1:7195/characters.html?tab=connect) run in the local studio. Start with `npm run characters -- --rooms --local` from the Space repository root. This uses the existing local room server and an installed Ollama model. See [the launch instructions](characters.md). No change to public servers, accounts or balances is required.

## Try it with two residents

1. Under **My GPU**, check which machines are online. The built-in worker starts with two character slots. Set `EKZA_NPC_SLOTS` to 1, 2 or 3 before launch to change this, or 0 to disable character generation on this worker.
2. In the workshop, select a computer and send the character to Portal Hall. Use **Create a companion** to add a second character. A resident can switch computers in the workshop while still in the hall. Choose preset replies to release the slot. Saving a draft does not reserve capacity. The current hall supports three residents total and two per browser profile.
3. Talk to a character from a second browser profile. The dot on their tag shows model availability. Green means ready, amber means busy, cooling or out of slots, and grey means offline or running without a model. Open chat to see the status in words. The resident still walks, meets others and gives preset replies without inference.
4. Open **Life in the hall** for that character's 30-day totals across computers. Open **My GPU** for computer usage and recent characters served. The studio shows the built-in host's totals locally. A paired contributor's detailed figures are visible to the paired browser profile. The operator of the local studio controls its databases.

## Contribute a computer

For a separate participant on the same machine, open **My GPU → Characters**, choose a limit and generate a temporary key. In the trusted Space checkout, run the displayed command and paste the key at the hidden prompt. For example, on a machine with a locally installed Gemma model run

```sh
EKZA_NODE_NAME="Studio 2" EKZA_MODEL="gemma3:4b" EKZA_NPC_SLOTS=2 EKZA_NPC_ONLY=1 npm run characters:worker -- --pair
```

For another computer, first provide a trusted private tunnel from that computer's loopback port to the studio's loopback port. A paired worker initiates all requests. The studio checks its own host and port, so preserve the origin, e.g. `http://127.0.0.1:7195`. Do not expose the studio or Ollama publicly. Use a separate browser profile per operator, run only one worker per independent device and disconnect with **My GPU** or Ctrl+C. Pairings expire on studio restart. A saved assignment can reconnect when the same operator pairs again with the same model and display name.

- With no slot setting, a paired worker still serves only room design jobs. Omit `EKZA_NPC_ONLY` to share one execution slot with those jobs. A worker requires a verified local Ollama completion model on loopback. The model name and optional port are configured on the operator's machine. A job cannot change the URL, model, tools or sampling budget.
- To show whole-device utilization, optionally set `EKZA_NPC_GPU_INDEX=0` on a paired machine running NVIDIA's local `nvidia-smi`. Choose the actual device index, 0 through 15. This reports a sampled percent every five seconds without device identifiers. It includes other programs using the card. The worker omits unsupported readings. Port overrides and built-in studio workers do not report local GPU percentages.
- For a computer you already manage over a trusted loopback tunnel to its Ollama, the studio can run a second, NPC-only worker. Set `EKZA_NPC_HOST_PORT` to the forwarded local port, `EKZA_NPC_HOST_NAME` to a stable display name, `EKZA_NPC_HOST_MODEL` to the installed model tag and `EKZA_NPC_HOST_SLOTS` to 1–3. Start the studio normally. Use a separate port for each machine across runs. Keep forwarding restricted to loopback on a trusted host. The port identifies the connection, so do not repoint it at another machine. This option reports model memory and response times. To collect device-level readings, run the paired worker directly on the GPU computer instead.
- Work donated to [Education](education.md) or paired with [Kepos](private-gpu.md) has separate permissions. Those workers have their own schedulers. Running multiple workers, the guide or an unrelated model workload on a single device can produce contention that this pilot cannot prevent.

## Disclosure and permissions

Only a character's author can select a shared computer. Visitors must separately opt in to sharing new questions during the open conversation. The worker can see the new question, visitor intent, response language, character name, role, goal, voice style and traits. The worker never receives the prior chat, Kepos checkpoint, diary, other characters' names from the diary, or guest and author IDs. Text the visitor types or the author writes may itself identify them. Use trusted operators. They can retain anything sent to their machine.

The studio checks the assignment again before handing over a waiting request. Clearing the conversation or changing the assignment prevents pickup of an unclaimed job. A message already received by an operator cannot be recalled. Late answers cannot re-create a cleared chat. The studio worker may use local conversation memory. Rehearsals use only that worker. A missing, busy or unapproved provider falls back to preset replies. The studio never routes to another contributor behind the visitor's back.

## Capacity and measurement

These conservative starting limits are tunable pilot choices. A slot reserves a character's access. All assigned residents share one active generation per worker. No backlog builds up behind a slow worker.

| Signal | Current behavior |
| --- | --- |
| Missing heartbeat | An idle worker expires after 6 seconds. A claimed request has its own deadline. |
| One active generation | Concurrent requests get immediate preset replies. A lease is valid for one result. |
| Slow response | The worker allows 22 seconds for inference, the studio allows 26 seconds including transport. |
| Two consecutive errors or turns of at least 12 seconds | Pause admission to that worker for 30 seconds. |
| Eight admissions in a rolling minute | Pause until the oldest admission leaves the window. Rehearsals share this limit. |
| Reduced capacity | Current hall slot order breaks ties. Excess residents stay on preset replies until a slot is available. |

**Busy time** measures the union of completed resident request intervals overlapping the last minute, including transport. It excludes ongoing work, previews, design jobs and unrelated apps. The live busy flag shows current work. **Model VRAM** is Ollama's reported allocation for that model. **Response time** is measured at the studio from admission to a returned answer, including pickup and transport. The 95th percentile uses delivered replies only. A worker can report incorrect token, model or hardware data.

To run a repeatable smoke check, execute `node scripts/characters/smoke-resident-gpu.mjs` with `EKZA_MODEL` and optionally `EKZA_OLLAMA_PORT`. It uses temporary in-memory accounts and jobs. Three characters make four real requests, two competing turns take the preset path, and the script verifies unique reach and counts. Use an idle machine. This short run checks behavior and cannot size a production deployment.

For planning, start each model on one character. Compare like-for-like workloads after at least 30 delivered answers and include concurrent guests. A candidate operating target is a 95th percentile below 5 seconds and fewer than 1 in 20 eligible requests falling back for capacity. Try a second or third slot only if the previous step stays within target. When latency or contention grows, move a busy character to another operator with explicit approval. Before a public launch, use rolling time windows by model and machine, a shared admission service across rooms and a stable device identity. A browser key cannot enforce physical capacity across independent studios.

## Contribution accounting

Each host-generated attempt ID has at most one receipt in `residents.sqlite`. A successful answer and the visitor's transcript commit together. Delivered means the studio accepted the reply into the conversation. The pilot has no display acknowledgement. Busy requests, failed jobs and rejected or stale results are counted separately. Tokens include available measurements for discarded work. Unknown amounts stay unknown in receipts. Preset tips, ambient conversations and rehearsals earn no reach. Deleting a conversation clears its text and checkpoint, while the independent usage receipt expires after 30 days.

- Receipts link a timestamp, operator and model, character and author, pseudonymous visitor, latency, status and token counts. They contain no prompt or response. The public hall gets availability only. The author sees their aggregate character activity. Each node report breaks out up to 12 recent characters.
- A qualifying interaction currently counts a guest profile once per character, node and UTC day, after a delivered model response. It excludes the author and the paired operator's own profile. A studio-hosted worker has no matching user account. New browser profiles and operator changes can inflate the signal. Distinct profiles are not verified people.
- For a future reward trial, use a fixed daily budget. Deduplicate guest, character and day across operators and split each qualifying encounter between the creator and the serving operator. If multiple operators served it, their shares must sum to one operator share. Keep conversation volume and tokens as cost evidence. Exclude self-interaction, automated traffic, unreviewed output and repeats. Require authenticated Hub identities, operator review, verifiable job acceptance and abuse controls before assigning transferable value. Compare return visits and cost per qualifying encounter before deciding the split.

There are no NPC credit transfers, token issuance, payouts or automatic links to the existing room design credit ledger.
