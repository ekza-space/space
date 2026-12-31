# Ekza Education compute sharing

The classroom panel exposes a public room, **Ask AI**, **Chats** and **Contribute**. All four are available from Agora, math and piano in the connected site. Existing presenter codes control only the separate stage lecture. Public lessons still use the designated teacher. They never enter the volunteer queue.

For a personal Kepos instance and reusable local inference API, see [Private GPU](private-gpu.md).

## Study

Sign in with Ekza Hub and open **Ask AI**. By default, only a designated Ekza computer can receive the question. To include volunteers, select the consent checkbox. Changing that setting starts a fresh conversation. The computer serving a request receives the subject, language, question, a random lease ID and up to two prior exchanges in this conversation. It gets no account ID, session token or device address. A machine operator can see text sent to their machine and may run modified software. Avoid private information. Treat answers as unverified, especially those labelled as volunteer answers. Answers are plain text. The audience sees only chats started in public mode.

Each learner can have one request in progress. The server holds up to two previous exchanges in memory for 15 minutes after the last answer. The current browser displays up to six turns. **New chat**, changing subjects, leaving the world or losing the connection resets the session. Closing the panel keeps the session open. No question or answer text is stored in the score database.

## Following and retention

In **Ask AI**, choose a mode before sending the first question. Private (the displayed default) saves the transcript for the signed-in author. Unsaved skips the archive. Public publishes the author name and accepted exchanges to everyone, including guests, under **Chats** in that classroom and uses designated machines only. Start a new chat to change visibility. Changing mode clears the previous model context. Older clients without a mode stay unsaved. A stage lecture still has its own in-memory history.

The archive is read-only. Lists refresh every five seconds and readers check for new pairs every three seconds. The live badge means the author's session still holds that conversation in memory. An active session may appear live for up to 15 minutes after its last reply. Chats split into chapters of up to 40 accepted exchanges. The author can delete a chapter under **Chats → Mine**. Previously seen text cannot be retracted from viewers or their copies.

The relay stores accepted text, account ID, display name, subject and visibility in DATA_DIR/dialogues.sqlite3 for 90 days after the latest answer in each chapter. The relay checks ownership on each private read and excludes expired records. Physical pruning runs at startup and hourly. Protect database files, WAL and backups as personal data. Deletion affects the active database. Operators must handle backup retention separately.

The existing authenticated Pulse report reads 30 days of hourly totals per subject for accepted requests, answers, public answers, confirmed off-topic requests and output tokens. It does not expose transcripts or account identifiers. The counts include unsaved sessions and remain after deletion. Requests and answers count in their own hours.

## Topic limits

A designated Ollama worker performs a second, stricter input review when the normal topic check explicitly rejects the question. Only a confirmed off-topic input for the active lease can cause a warning. A failed check, rejected model output or volunteer report cannot trigger one. These checks are probabilistic. Two warnings precede a pause on the third strike. Pauses increase from 5 minutes to 30 minutes, 2 hours and finally 24 hours. An account's warning count resets after 24 hours without a strike and its escalation level after seven days. The lock covers all practice subjects and survives reconnects. Reading and other gameplay remain available.

## Donate a session

1. Install Node 22 or later. Run Ollama on 127.0.0.1:11434 and install the pinned Gemma build with `ollama pull gemma4:26b-a4b-it-q4_K_M`. The client will not pull models or start a cloud provider.
2. Open the [GPU connection guide](https://space.ekza.io/space/1#compute-guide) in the server room and download [the desktop program](https://space.ekza.io/ekza-education.cjs). It bundles the [entry point](../scripts/teachers/volunteer.mjs), [pool client](../scripts/teachers/pool.mjs) and [teacher logic](../scripts/teachers/inference.mjs) with Socket.IO. Use a terminal in the download directory.

```sh
node ekza-education.cjs all gemma4:26b-a4b-it-q4_K_M 60 --gpu
```

3. Use `agora`, `math`, `piano`, `garden` or `all` as the subject. For `all` or `agora`, sign in to Ekza Hub from the server room guide and enter the terminal code to register the computer for 90 days. To register from a classroom instead, use **Contribute** in any classroom served by the worker. Do not share that code. It expires in five minutes. The browser does not need the donor's API credentials or network address. The worker initiates an outgoing connection. No port forwarding is required.
4. The number after the model limits the session to 1–480 minutes, default 60. The session can consume electricity and GPU memory. Run one worker per independent compute device. Each worker handles one question at a time. Ctrl+C ends the session. Unlinking in the browser stops all volunteer sessions for that account. After a disconnect, restart the program. A registered installation reconnects automatically. The optional `--gpu` flag reports the count of NVIDIA cards to the server room and does not affect scoring.

Each profile may register up to three installations. A registration only attributes work to the approved account. The worker stores a private grant in `~/.config/ekza-teachers/volunteer.grant` and the relay stores its digest. Unlinking all computers from the guide invalidates saved grants even if the machines are offline. After expiry or revocation, use a fresh terminal code. Keep the grant private and do not copy it between machines.

## Admission and answer review

Registration is separate from permission to receive questions. Only the exact local Ollama model and manifest in [model.mjs](../scripts/teachers/model.mjs) are accepted. The standard client checks the installed build on startup and before and after each job. A modified client can falsify these claims. The server independently requires an operator key or an operator-reviewed installation. New registrations are pending. See `docs/education-review.md` in the server project for the operator procedure. Reconnect after approval.

On a designated machine, the worker uses a separate classification call to review the input and proposed output together after generation. Volunteer answers always require another review on an Ekza machine. This is a separate inference call using the same Gemma build, so the checks can share blind spots. The relay never sends a draft to the learner without a positive verdict. The reviewer can reject a draft for spam, abuse, irrelevant material or apparent errors. Rejection suspends that installation until reviewed again. No rejected draft is saved as a conversation turn or credited. A missing reviewer leaves volunteer processing unavailable.

## Credit

Linking a machine opts the account into public attribution. Other people's completed answers add output tokens to the contributor's Ekza card. The UI shows totals reported by workers. Input, classification passes, redirects generated by the topic guard, rejected responses and self-service do not count. Untrusted workers can misreport token usage within the bounds checked by the relay. The totals do not prove which hardware or model was used.

A learner may thank the provider of their last eligible response once. A thank you earns one enlightenment point. Each learner can award a given provider at most ten points per UTC day. Ranking sorts first by delivered output tokens and then by thanks. The card shows accepted answers and output tokens for each model, with any earlier unattributed tokens displayed separately. This is a social acknowledgement with no monetary value. The relay keeps account totals and the daily limits in DATA_DIR/education.sqlite3. Old daily limits are pruned on the next credited thank you. Unlinking stops further contributions and keeps existing totals.

## Operate a designated machine

Use the [teacher settings and per-topic key](teachers.md). The practice node accepts local Ollama only. A designated machine can answer before a person claims its credit. The separate public presenter still uses the original worker.

```sh
node scripts/teachers/steward.mjs agora
```

Set top-level `"sharedSubjects": ["math", "piano", "garden"]` in the settings of an Agora node to share its single execution slot. Each additional subject needs a matching key on the server and worker. The primary machine configuration selects the local model. Each job selects only its subject's local focus and guide. One code and one owner cover all subjects. For a new game, register its subject, translations, key and tutor policy on the server and worker before wiring the game to Education. Never accept a command, prompt template or endpoint from player input.

For a designated Agora service with the default configuration, run `node scripts/teachers/login.mjs` as its OS user. Use `--ssh` in an interactive SSH terminal to display the Hub approval link and open it on another device. Verify the signed-in profile, approve Ekza Space and keep the terminal open until confirmation. The short-lived login process never writes the Hub session to disk. The worker stores its registration in `~/.config/ekza-teachers/agora.grant`. Alternatively, enter the current private code from `~/.config/ekza-teachers/runtime/agora.code` in the server room guide. The code file is removed after successful pairing. Disconnecting an account from the designated machine removes attribution. To end its compute service, stop the process itself.

## Scheduling and storage

The Rust scheduler in `ekza-rust-server/src/realtime/education.rs` owns a bounded queue and active leases for /education. It runs on its own thread and never calls an inference provider. The oldest compatible job goes to the least recently used idle node. The model runs on one machine per generation. Volunteer drafts consume a second lease for review. Jobs for other learners can run in parallel. There is a 32-request waiting limit, 100-second maximum queue wait and 120-second lease. On failure or disconnect, the relay retries once on a different eligible machine, without widening the learner's consent. The client cancels inference after 110 seconds. A late answer, an answer from a different socket or a second answer for an old lease cannot update credit.

Run one scheduling owner per pool. Replicating this relay without shared coordination would split the queue and totals. To scale horizontally, shard by subject or use shared atomic leases, a shared durable ledger with unique delivery and acknowledgement IDs, and cross-replica delivery. Multiple inference hosts work with the existing single relay.

With the Rust debug binary built in a sibling checkout, run `node scripts/smoke-education.mjs` and `node scripts/smoke-teachers.mjs` from the Space repository root. They use isolated databases, synthetic accounts and a local inference fixture.

## Server room

Open [Compute](https://space.ekza.io/space/1#compute) from the portal map or Contribute. WASD moves the first-person camera, dragging looks around, Shift runs, R resets, E opens telemetry. The display and floor use the same units across hosts. Each amber rack represents one reported GPU up to the first 24. The exact reported total remains on the monitor. When more than 32 devices are connected, one monitor cell represents a group.

A read-only Socket.IO client requests a snapshot every three seconds. The relay counts connected, paired workers and designated machines across subjects, including machines on cooldown. Running means assigned jobs, not utilization. The local graph shows up to 30 samples of jobs and queue depth. No history is persisted by this view. The public payload contains integers only.

The optional NVIDIA inventory runs once per connection. For volunteers, use `node ekza-education.cjs all gemma4:26b-a4b-it-q4_K_M 60 --gpu`. For designated machines, set `defaults.reportGpu` to true. The worker reads NVIDIA UUIDs with nvidia-smi, filters CUDA_VISIBLE_DEVICES and sends only per-process salted hashes to the relay for deduplication (up to 16 per worker). Raw device IDs stay local. Restart the worker after changing devices. Nodes without this diagnostic, unsupported drivers and older workers appear separately. Reports are self-declared and do not prove actual model placement. They have no effect on scheduling or credit.

## Kepos Garden

The [garden](garden.md) uses the same worker slot and moderation path. Configure a matching `garden.key` on the relay and designated worker. Questions use temporary mode. Tree publication is an independent, explicit action.
