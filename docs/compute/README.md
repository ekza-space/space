# Ekza Compute · Distributed inference for characters

**[Connect a GPU on Windows, macOS or Linux](connect.md#start-with-the-graphical-panel)** · [Model library](connect.md#model-library) · [Compute points](connect.md#compute-points) · [History, levels and leaderboard](connect.md#history-levels-and-leaderboard) · [Open Compute](https://compute.ekza.io)

**Open the server room in Space** · [English](https://space.ekza.io/space/1?lang=en#compute-guide) · [Russian](https://space.ekza.io/space/1?lang=ru#compute-guide) · [Simplified Chinese](https://space.ekza.io/space/1?lang=zh#compute-guide)

[Public device onboarding and rollout](connect.md) · [Local GPU sharing](shared-gpu.md)

**RFC 01 · Target architecture · December 31, 2026**

[Cloud fallback and Runpod](cloud.md) · [Agent economy and GPU payments](economy.md) · [Shared local GPU limit](shared-gpu.md) · [Milestones and results](rollout.md#shared-gpu) · [Local pilot](pilot.md). [Two physical GPUs](hardware.md#2026-12-31-drill) handled 24 test jobs. We confirmed 23 replies with no double counting. Losing a worker after generation caused one timeout. Production routing remains unchanged.

The first milestone is serving two guests concurrently as Orbit Kitten on two trusted machines. If one sleeps, the other replies within the original deadline or Space provides a hint. History contains one reply. Metrics show the cost of each attempt and credit the worker whose reply was accepted.

[Contract and storage](protocol.md) · [Pilot OpenAPI](openapi.yaml) · [Rollout, sizing and tests](rollout.md)

## 1. Design

**Separate the character, job and compute resource.** A character has a creator, version, rules and memory. The application creates one job per generation. A machine offers execution time for a specific model profile. Policies and preferences associate characters with machines. The scheduler selects a machine at dispatch.

One machine generates a complete reply. Another may handle the next turn. Independent conversations run concurrently while each conversation advances sequentially. Matching model versions and settings reduce variation without guaranteeing identical text.

Start with a separate Rust process in the room server repository, a regional PostgreSQL instance, the existing Node.js Guide and one agent per machine. Deploy and limit the process independently of movement, chat and physics. The pilot can use a separate binary in the same Cargo project. Isolate its code and database role from Registry. Supabase, a PostgreSQL driver, credentials and infrastructure require separate decisions before implementation.

```mermaid
flowchart TB
    Guest["Space guest"] <-->|"Chat and acknowledgment"| Room["Rust · room server"]
    Room <-->|"Message with single-use ticket"| Guide["Guide · rules and Kepos NPC"]
    Guide <--> History[("Conversation history and publication outbox")]
    Guide <-->|"Internal API · one job"| Scheduler["Ekza Compute · regional scheduler"]
    Hub["Ekza Hub · owner, installations, revocation"] --> Scheduler
    Scheduler <--> Store[("PostgreSQL · assignments, deadlines and accounting")]
    AgentA["Agent A · GPU-1"] <-->|"Outbound HTTPS"| Scheduler
    AgentB["Agent B · second machine"] <-->|"Outbound HTTPS"| Scheduler
    AgentA --> ModelA["Local Ollama"]
    AgentB --> ModelB["Local Ollama"]
    Private["Personal Kepos"] -. "Reserve a local slot without sending text" .-> AgentA
```

This diagram shows the target design. An operator preregisters two installations for the pilot. Hub self-service and local arbitration for personal Kepos arrive in stages. Home machines need outbound connections only. Players need no Compute credentials, node addresses or extra accounts.

### Responsibilities

| Component | Decisions | Stored data |
|---|---|---|
| Room | Hall membership, eligible questions, recipient, publication, acknowledgment | Presence, message-to-visitor mapping, recent publication IDs |
| Guide and Kepos NPC | Personality, allowed memory, hints, speech validation, final reply | Per-browser history, memory and profile versions, turn ID, pending publications |
| Hub and installation registry | Device owner, allowed apps, expiry, suspension and revocation | Owner-installation binding and per-app grants. The pilot uses an allowlist |
| Regional Compute | Compatibility, priorities, deadlines, retries and late result rejection | Job metadata, sessions, attempts, usage and acknowledgments. Text lives briefly in memory |
| Local agent | Physical availability, owner limits, warm-up, pause, model switching | Local settings, registration and active job. No conversation written to disk |

Server privileges are separate. Agents receive a bounded text request and their attempt number. They cannot change characters, post to rooms, follow links, invoke tools or award points.

## 2. Baseline

Reviewed revisions are Space `5b5bcc3`, room server `9dbb329` and Kepos NPC protocol `kepos.npc/1` at `920b261`. Server module paths are relative to the sibling `ekza-rust-server` repository.

| Current behavior | Reuse | Change |
|---|---|---|
| [Guide](../../scripts/characters/guide-service.mjs) holds one waiting worker and one active request, allowing 550 ms for reconnection between polls | Injected inference function in [guide-brain](../../scripts/characters/guide-brain.mjs) | Add a feature-gated Compute adapter. Never send a live request down both paths |
| [Guide Worker](../../scripts/characters/guide-worker.mjs) initiates outbound HTTPS and checks model readiness and warm-up | Local inference via the [validated adapter](../../scripts/characters/local-model.mjs), restricted schema, no redirects | Replace the shared key with installation registration, deadlines, cancellation and local resource control |
| [Kepos](../../scripts/characters/guide-kepos.mjs) receives conversation context from [Guide](../../scripts/characters/guide.mjs) | Up to four previous pairs within 15 minutes in the same session. History available for 30 days | Version memory and prevent duplicate publication. Exclude the database, internal state and guest IDs from remote payloads |
| `src/realtime/education.rs` has a single-threaded pool, 256 nodes, 32 waiters, one retry and a 30-second cooldown | Extract pure compatibility, idle selection and result checks | Remove SocketRef, subjects and points from shared code. Preserve [Education](../education.md) deadlines |
| [Workshop](../resident-gpu.md) assigns nodes to characters and [tracks usage](../../scripts/characters/npc-meter.mjs) | Worker settings, creator limits and visitor consent | Count assigned characters and simultaneous generations separately |
| [Personal Kepos](../../scripts/gpu/relay/README.md) binds the machine to its owner | Keep the encrypted channel and local library | Request only local device time. Private request contents stay outside Compute |

**First risk — counting GPU-1 twice.** Several processes can see the same Ollama instance and card. Even a limit of one per process allows concurrent requests. Mark capacity as shared with no availability guarantee while independent clients use the same resource.

## 3. Life of a turn

1. Room checks presence and returns a question ID. Guide atomically redeems the short-lived ticket and checks the addressee and limits. Other chat stays in Room.
2. Guide answers navigation questions with a preset reply and verified button. For conversation, [Kepos NPC](https://github.com/wotori/Kepos/tree/920b261/tools/kepos-core/npc) prepares personality and context. Bind the memory and permission snapshot to the turn.
3. Guide submits under its own identity in the conversation's home region. Reusing the key returns the existing job. The scheduler checks budget and quota before queuing text.
4. An idle agent pulls a short-lived offer without text. It reserves the device locally and confirms readiness. A fresh authorization check precedes payload delivery.
5. The agent runs the model and returns structured output and available measurements. The scheduler accepts one result under a valid assignment. Guide checks format and safety, finishes the Kepos turn and chooses the final reply.
6. Guide saves the reply and outbox record atomically. Room publishes with a stable `reply_id`. The requesting client acknowledges processing. Missing acknowledgments never retrigger generation.
7. Measure compute, acceptance and delivery separately. Duplicate receipts, spectators and notification retries earn no extra credit.

## 4. Worker eligibility

Apply policy before ranking. Every candidate must satisfy the application, device owner, creator, visitor, region and model profile. An empty intersection yields a safe hint or refusal. Retries can only narrow eligibility.

| Workload | Eligible workers | Data and validation |
|---|---|---|
| Initial `guide.v1` | Trusted Ekza owner devices explicitly approved for Guide | Permitted turns from the current guest and Kitten personality. Validate speech. Guide determines actions |
| Public character on a volunteer GPU | Creator permission and explicit guest consent to a specific machine or described pool | First experiment shares only current text and public profile. Independent trusted validation. No prior conversation |
| Education | Existing service nodes and volunteers in approved modes | Keep separate authorization and moderation. Public and community are currently incompatible. Official nodes check volunteer drafts |
| Personal Kepos | Owner-selected device with current registration | Private library and context stay on their existing channel. The scheduler sees at most a busy signal |
| External application | Future separate registration with quotas | Reviewed versioned job type only, dedicated policy and output limits |

Public chat visibility grants no permission to process messages on someone else's machine. An operator could read or retain text or substitute a model or response. Revocation stops new assignments and blocks late results. Already shared text cannot reliably be recalled. Explain this before mode selection.

### Connect a machine

- The pilot administrator issues distinct revocable grants for two installations under one owner. Never reuse Guide, Hub, Education or personal Kepos secrets.
- At public launch the owner confirms one-time pairing in Hub. The machine displays account, applications, approved models and processing terms. Owners can revoke or pause an installation, schedule hours and limit daily runtime. New apps require opt-in.
- The agent connects to its assigned region, advertises profiles and runs a local check and test generation before offering capacity. Show status and rejection reasons to the operator.
- Group devices and processes that cannot carry independent loads. A model spanning two cards may consume one slot. Start with one slot per group and one arbiter holding an exclusive local lock. A server limit adds protection against double assignment.
- Owner tasks take priority. For a personal session, stop offering slots and finish or cancel current work under the agreement. Emergency stops take effect immediately. Keep the slot occupied until the local engine confirms release.
- Allow only locally approved profiles. The pilot pins text-only Gemma 4 26B by digest, parameters, template version, output schema and languages. A model change needs quality testing and a separate version. Never switch models opportunistically for a single message.

## 5. Worker selection

**Check permission first, deadline feasibility second and fairness third.**

1. Filter by region, authorization, profile version, warm-up, fresh connection, local availability, free slot and absence of blocks. Exclude the previous installation entirely on retry.
2. Reserve independent shares for live chat and answer review. Background work uses spare capacity. Guarantees apply at the next slot release. Long background jobs need a dedicated group.
3. Take the oldest compatible job in the pilot. Before adding organizations, introduce per-organization and creator quotas, then weighted queuing by expected execution seconds. Allow one outstanding turn per guest and character.
4. Estimate completion using observed network latency, generation time for the profile and validation margin. With sparse measurements use conservative benchmark estimates. Avoid adding network time twice to end-to-end measurements.
5. Among workers that can finish, shortlist estimates within 110% of the fastest. Choose the least recently used and break ties randomly. Cap each operator's public pool share to prevent virtual device counts from crowding others out.
6. Reject overload early. If no worker fits, publish a prepared hint. Distinguish ready, busy and hints-only in the UI. Keep operator details private.

Creators can pin a machine, trusted group or preapproved pool. Prefer an owner's GPU only among eligible candidates. A creator may publish thousands of rarely used characters. Concurrent model requests and their duration determine capacity.

## 6. Regional scaling

| Stage | Design | Transition condition |
|---|---|---|
| One region | One active scheduler, one PostgreSQL writer, several outbound agents and one Guide | Demonstrate no duplicate replies or context leaks on two machines |
| Multiple regional groups | Partition by profile and trust. Scale gateways independently. One active dispatcher per group | Optimized scheduler or gateway fails at twice target peak load |
| Multiple regions | Regional APIs, scheduler, database and capacity. Global directory holds region status, permitted routes and aggregates | Sustained regional demand, measured latency overrun or locality requirement, plus trusted spare capacity and support |
| Open pool | Hub installation verification, explicit mode choice, independent checks and limits | Revocation, moderation, abuse controls and regional review in place |

**Choose the home region when a conversation starts.** Consider permitted processing locations, then measured latency and spare capacity. Shared chat stays with its Room owner until controlled migration. A nearby node does not move the chat. Visitors abroad may see public messages regardless of processing location.

Each installation has one regional registration and ownership epoch, static in the pilot. To migrate later, stop dispatch, drain or expire assignments, revoke the old epoch and register again. During a partition the new region cannot take active jobs. Block dispatch if current permissions cannot be verified. Strict locality requires verified facilities because volunteer network location and self-report are insufficient.

**During a regional outage**, offer local hints if Room and Guide remain available. Show reconnection status if the hall goes down. Never move an active conversation to an arbitrary host. A new session elsewhere requires policy approval and no silent memory copy. Test leader loss and backup restoration before automatic failover.

### Queue placement

Initially a short queue lives in one regional process. PostgreSQL holds assignments, deduplication and reconciliation data. In-memory text disappears on restart, appropriate for short-lived replies. Recoverable background work needs a separate job type and retention policy.

- With multiple dispatchers, consider partitioning first. [PostgreSQL SKIP LOCKED](https://www.postgresql.org/docs/17/sql-select.html#SQL-FOR-UPDATE-SHARE) supports concurrent queue reads. Transactions and constraints enforce integrity independently of row skipping.
- Consider RabbitMQ for independent durable background queues or decoupled intake and processing. Messages carry expiring references. Compute retains assignment, authorization, deduplication and deadline control. [RabbitMQ redelivery](https://www.rabbitmq.com/docs/reliability) requires idempotent handlers.
- [Kafka](https://kafka.apache.org/41/getting-started/introduction/) fits long-term event replay by independent consumers such as analytics and reconciliation. Use a PostgreSQL event log until needed. Never put dialogue text on a shared stream.

## 7. Success criteria

Visitors get prompt predictable replies, creators select trusted workers and operators can pause and distinguish execution from delivery. Test one Kitten, two machines, two concurrent conversations and worker loss with a retry that produces no duplicate reply.

Mass volunteer enrollment, cash payments, splitting a single model across home networks and arbitrary creator code are outside this release. See the [plan](rollout.md) for sequencing and opening criteria.

## Localized web resources

The GitHub documents and API examples are in English. Use the language links above for the in-app guide. The downloadable scripts are the same in every language.

| Provider page | Russian | Simplified Chinese |
| --- | --- | --- |
| [Google Play payments](https://support.google.com/googleplay/android-developer/answer/9858738?hl=en) | [Open](https://support.google.com/googleplay/android-developer/answer/9858738?hl=ru) | [Open](https://support.google.com/googleplay/android-developer/answer/9858738?hl=zh-Hans) |
| [Apple App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/) | Unverified | [Open](https://developer.apple.com/cn/app-store/review/guidelines/) |
| [AWS transactional outbox](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html) | Unverified | [Open](https://docs.aws.amazon.com/zh_cn/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html) |
| [Solana fees](https://solana.com/developers/docs/core/fees) | [Open](https://solana.com/ru/docs/core/fees) | [Open](https://solana.com/zh/docs/core/fees) |
| [Solana program derived addresses](https://solana.com/developers/docs/core/pda) | [Open](https://solana.com/ru/docs/core/pda) | [Open](https://solana.com/zh/docs/core/pda) |
| [Solana transactions](https://solana.com/developers/docs/core/transactions) | [Open](https://solana.com/ru/docs/core/transactions) | [Open](https://solana.com/zh/docs/core/transactions) |
| [Solana token minting](https://solana.com/developers/docs/tokens/basics/mint-tokens) | [Open](https://solana.com/ru/docs/tokens/basics/mint-tokens) | [Open](https://solana.com/zh/docs/tokens/basics/mint-tokens) |

The linked Circle, Runpod, Kafka, PostgreSQL and RabbitMQ references are in English. Equivalent Russian and Chinese pages were not verified. The optional personal GPU flow also links to Kepos, whose sign-in page currently opens in Russian even when Space uses Chinese.
