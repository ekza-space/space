# Compute v1 contract and storage invariants

[Architecture](README.md) · [OpenAPI 3.1 schemas](openapi.yaml) · [Acceptance tests](rollout.md)

This proposal covers the first end-to-end implementation. The new service's `/v1` routes are pending deployment. The existing `/api/characters/guide/worker` remains a separate protocol. The first clients are the server-side Guide adapter and a trusted owner agent. Browsers never contact Compute directly.

## 1. Two access boundaries

| Interface | Client | Permissions |
|---|---|---|
| Internal | Guide over a private channel with its own application identity | Create, inspect, cancel and confirm jobs for its application |
| Worker | Agent using a revocable per-installation key over outbound HTTPS | Open its own session, report status, request offers, accept and finish its own attempts |

Use separate listeners or strict ingress rules. Block browsers, cookies and redirects on both. Authorize every object on every request. Return `404` for another client's ID. The server determines permitted profiles, region, owner, application and trust. Device claims can only narrow eligibility.

An administrator provisions an `installation`, `resource_group` and `grant` for `guide.v1`. The pilot uses one key per installation. Store owner reference, current grant version and expiry. Never give installations permanent Hub or database keys. Network launch requires managed short-lived sessions, revocation and key rotation. Reject the shared production Kitten key.

The pilot supports `guide.gemma4.v1`. Its manifest pins the model digest, Kepos version, template, languages, action JSON schema, context and generation limits. Allow 4,096 context tokens, at most 192 new tokens and 240 speech characters. Disable tools and link access. Verify the approved manifest revision. Changes require a new revision and compatibility test. A reported digest alone establishes no trust.

## 2. Node lifecycle

1. `POST /sessions`. The key identifies one installation and its sole pilot resource group. Return a random `session_id` and increasing `epoch`. Reusing the active `boot_id` is idempotent. A concurrent different `boot_id` receives `409`. A closed session's boot ID cannot take over a new session.
2. Start in `warming`. Check local model, cloud-disabled mode, profile and test response. Heartbeat every 5 seconds and on state change. After 15 seconds of silence close the session, increment its epoch and release only its own assignments. A new `boot_id` may connect. Idle shutdown can wait for the same timeout. Stay in `warming` throughout cold loading, outside the player's budget.
3. Only a ready agent with a free local slot holds one long poll on `POST /sessions/{session_id}/offers` for up to 10 seconds. Return `204` if empty. Retry disconnects with backoff and jitter. Hold no database transaction while waiting.
4. Offer a profile, `attempt_id`, generation counter `fence`, relative acceptance deadline and remaining budget without text. After local acquisition call `POST /attempts/{attempt_id}/accept`. Recheck permissions, job state, policy version, session, deadline and slot. Provide only `system` and `prompt` for the allowed profile. Exclude guest IDs, destinations, arbitrary settings and file access.
5. Call `POST /attempts/{attempt_id}/finish` with output or a typed error. Retain one result in memory until acknowledgment or expiry. Resend the identical packet if acknowledgment is lost. Repeated `accept` must never start another generation. Use a single local handler per `attempt_id`.
6. A heartbeat response can cancel the current attempt. Enforce a local timeout even offline. Report `ready` and poll again only after generation actually stops. A delayed `ready` cannot clear an active server assignment.

Include `epoch` in every subsequent packet and increasing `seq` on heartbeats. Ignore stale signals. Both `draining` and `paused` stop intake. The former lets work finish and the latter requests cancellation. Report personal Kepos usage as `busy` without content or reason. Reconnect after session loss. Revocation stops dispatch, invalidates pending attempts and blocks registration with the revoked key.

## 3. Turn lifecycle

```mermaid
sequenceDiagram
    participant G as Guide
    participant C as Compute
    participant A as Agent
    participant R as Room
    A->>C: Long poll for a free slot
    G->>C: POST /jobs with idempotency key
    C-->>G: job_id
    C-->>A: Offer without text
    A->>C: accept with epoch and fence
    C-->>A: Permitted context
    G->>C: GET /jobs/{job_id} with bounded wait
    A->>C: finish with candidate reply
    C-->>G: One candidate, its attempt_id and expiry
    G->>G: Validate with Kepos, save reply and outbox
    G->>C: committed
    G->>R: Publish with stable reply_id
    R-->>G: published, then requester acknowledgment
    G->>C: published and acknowledged
```

**Identifiers.** Assign `turn_id` once when accepting a question and bind it to the server's `messageId`. Room currently uses 32 lowercase hex characters. Identical texts with distinct IDs are separate requests. Client retries before initial acknowledgment require a separate `client_message_id` and Room mapping scoped to a verified session. Disable automatic retries of unconfirmed questions until then.

Set `Idempotency-Key` to `turn_id`, unique per application and operation. Store a server-keyed fingerprint of the normalized packet. Changed bodies return `409`. Create `job_id` only on first acceptance. Retries never extend deadlines. Each `guide.v1` turn has one job. A future Education review child gets its own operation type and parent reference.

| Compute state | Transition | Constraint |
|---|---|---|
| `queued` | Quota check passed or sole permitted retry | Text only in current owner's memory. Mark `expired` if no slot fits |
| `offered` | Reserve slot and attempt with new `fence` | Metadata only. Loss or refusal consumes an attempt |
| `running` | Offer accepted and data released | Limited by job deadline and installation version |
| `candidate` | First valid attempt returns structured output | Selection final. No reassignment. Application can reject content |
| `cancelled`, `expired`, `failed` | Cancellation, budget exhaustion, owner loss or failure with no retry | Terminal, ineligible for credit |

`candidate` fixes the winning attempt. The application separately records `committed` or `discarded`. Expired or lost in-memory bodies return `410`. Keep metadata for reconciliation. Guide recovers publication from its database if already recorded, otherwise uses a hint. Never regenerate this turn.

### Time budget

Current nested limits are 15 seconds for the model, 18 for Kepos, 22 for the Rust bridge and 25 for the client. Load-test these tighter pilot targets.

| Stage | Limit from Compute intake |
|---|---|
| First dispatch | Up to 1,200 ms. Use a hint immediately if capacity is known to be unavailable |
| Offer acknowledgment | Within 800 ms of dispatch and within the overall deadline |
| Candidate returned to Compute | 14,500 ms total across all attempts |
| Candidate delivered to Guide | 15,000 ms. Reserve time for validation, persistence or a hint within 18 s |

Before first submission Guide computes `budget_ms = min(15000, remaining_kepos_ms − 2500)` once. Skip Compute below 1,000 ms. Set `expires_at = current UTC time + budget_ms`. Retry with unchanged body and key. Compute takes the earlier of `expires_at` and local receipt time plus budget. Reject expired requests with `410`. Never extend the original deadline. Synchronize server clocks and stop dispatch if skew exceeds 250 ms. Guide also enforces a local timer. Shorten every limit to fit. Use database time for persisted deadlines and monotonic time for waits. Send remaining milliseconds to client and agent. The agent deducts transfer margin and uses the smaller of remaining budget and local limit. Heartbeats never extend deadlines.

With a 15 s budget, A accepts and reports model failure at 2 s. Close the attempt, temporarily exclude A and evaluate B. With a 6 s estimate and enough margin, B receives a higher `fence`. Reject any late reply from A. At 13 s the same retry would be futile. A silent worker can exhaust the deadline, so failover is conditional.

## 4. Storage schema

These names define a future migration contract. Store UTC timestamps in a private Compute PostgreSQL schema without direct client access. One Guide instance keeps conversation memory in its own SQLite database initially.

| Entity | Minimum fields | Invariant |
|---|---|---|
| `installations` and `grants` | installation_id, operator_ref, region, resource_group, scope, profile, grant_version, expires_at, revoked_at | Grants expire and carry a version. Revocation increments it |
| `sessions` | session_id, installation_id, group_id, boot_id, epoch, last_seq, last_seen_at, status, closed_at | UNIQUE(installation_id, boot_id). One open session per group. Ignore stale signals |
| `regional_owners` | partition_id, owner_id, epoch, valid_until | One active dispatcher per group. Compare database version on update |
| `resource_slots` | group_id, slot_no, installation_id, session_id, epoch, current_attempt, revision | Unique (group_id, slot_no). Pilot slot_no = 0. New owners receive a new epoch |
| `jobs` | job_id, app_id, operation, turn_id, fingerprint, subject_ref, author_ref, region, partition_id, owner_epoch, profile, policy_version, state, fence, created_at, deadline, winner_attempt_id | UNIQUE(app_id, operation, turn_id). One winner. Separate index on state and deadline |
| `attempts` | attempt_id, job_id, installation_id, group_id, slot_no, session_id, epoch, grant_version, fence, phase, offered_at, started_at, expires_at, ended_at, reason, finish_digest | UNIQUE(job_id, fence). One open assignment per job and per physical slot |
| `usage_attempts` | attempt_id, operator_ref, profile, reported_input, reported_output, measured_ms, result, provenance | One row per attempt. Unknown usage is NULL. Late reports cannot change the winner |
| `receipts` | app_id, job_id, attempt_id, reply_id, subject_ref, author_ref, committed_at, published_at, ack_at, eligible | UNIQUE(app_id, job_id) and UNIQUE(app_id, reply_id). References come from the trusted app and registry |
| `inbox` | app_id, event_id, digest, processed_at | UNIQUE(app_id, event_id). Reject changed content on replay |
| Guide · `memory_heads` | owner, memory_version, changed_at | Version survives text deletion, even for the last turn. Reapply newer deletion markers after restore |
| Guide · `turns` and `outbox` | messageId, reply_id, owner, visit, memory_version, profile_version, final_kind, job_id, attempt_id, operator_ref, event_id, event_type, next_send | Unique messageId and reply_id. Text in turns. Store only references and metadata in the outbox |

For open attempts (`offered`, `running`) use two [PostgreSQL partial unique indexes](https://www.postgresql.org/docs/17/indexes-partial.html) on `job_id` and `(group_id, slot_no)`. Lock group owner, grant, session, slot, job and attempt in that order, sorting rows of each type by ascending key. Stale processes cannot commit after regional_owners epoch change or expiry. On conflict reread state and select again.

**Dispatch transaction.** Check group ownership epoch, grant, job state and slot availability. Increment `fence`, insert the attempt, update job and slot, then commit before returning the offer. Keep network and model calls outside the transaction. Recheck on acceptance immediately before sharing context.

**Completion transaction.** Match job ID, current attempt and `fence`, session, installation, active grants, regional epoch and deadlines. Atomically close the attempt, record usage, release its slot and select one candidate. On failure allow at most one retry on another eligible installation within the original budget. Identical accepted packets return the previous response without side effects. Changed bodies conflict. Late results cannot release another assignment's slot.

**Guide transaction.** Compare current memory, profile and guest consent versions against the initial snapshot. Recheck permission to use the candidate. Save the selected reply, `reply_id` and events for Room and Compute atomically. If permission cannot be confirmed, publish only an allowed hint. Clearing history increments memory version, invalidates tickets and cancels pending jobs and publications. Check versions before dispatch and commit. Already published messages remain visible to participants.

**Reconciliation without text.** Application-scoped `GET /turns/{turn_id}` returns `job_id`, state, outcome, usage permission and, for a winner, `winner_attempt_id` and `operator_ref`, even after a body returns `410`. An empty result before expiry permits identical resubmission. Verify winner and `use_allowed` before Guide commits. Reject revoked candidates. If the body is lost without a local decision, reconcile then record `discarded`. Revocation cannot undo previous disclosure. Delayed reports for committed events need no body retrieval.

### Room publication

Currently `src/realtime/guide.rs` waits synchronously on `/reply` and generates a random ID. Upgrade Room first. Register expected `turn_id`, room, requesting connection, deadline and protocol for each question. Keep the existing path in `legacy` mode. In v1, Room issues both IDs before privately sending `POST /v1/guide/turns` with `turn_id, reply_id, ticket, lang, message`. Guide atomically redeems the ticket and reserves the turn. Return an empty `202` or the original acknowledgment for identical retries. Room publishes nothing on `202`.

- Guide → Room, `POST /internal/guide/replies` with `turn_id, reply_id, message, action?`. Use a separate authenticated internal listener with no public route. Room verifies the expected pair, deadline, length and action. Its stored record determines the recipient. Return `published` after successful emit and the same confirmation on identical retries. Unknown or expired questions receive `410`. After restart without a restored binding, never infer recipients from Guide data.
- Client → Room, `guide received {reply_id}` after inserting the message. Room verifies the initiator and privately sends Guide `POST /v1/guide/acks` with `turn_id, reply_id`. Retries are safe. Guide holds early acknowledgments until `published` is recorded. Forward only model events to Compute.
- Pin one path before starting, including template replies and errors. On `/v1/guide/turns` timeout retry identically or show no response. Never invoke `/reply` concurrently. Keep the in-process ticket cache on one Guide until a shared transactional table exists.

### Cross-process consistency

- SQLite, PostgreSQL and Socket.IO share no transaction. Use a [transactional outbox](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html) and idempotent consumers. Retry event delivery without regenerating after winner selection.
- Room sets stable `messageId = reply_id`, verifies the question binding and accepts only Guide messages on this path. Clients deduplicate before insertion and may acknowledge the same ID again. Suppress late room-wide replay after 25 seconds.
- `committed` records accepted generation, `published` confirms room emission and `acknowledged` confirms requester client receipt. Verify original channel, question and reply. Receipt proves no human reading. Other listeners earn no extra credit. Legacy clients stop at `published`.
- Accept `committed → published → acknowledged` in order. Return `409` for premature events and retry after predecessors. `discarded` ends a rejected candidate. Repeated event IDs are safe. Reconcile missing outbound events by `turn_id`. Preset hints generate no inference receipt.
- After pilot restart give the new owner a fresh epoch. Close old jobs missing their bodies as lost. Release slots only on an exact assignment match. Reconcile previous candidates with Guide's ledger. Storage outages stop dispatch while ordinary chat remains independent.

## 5. Retention and reporting

Validate initial limits before launch. Keep text in Compute memory until cancellation or deadline, at most 15 s. Disable memory dumps, HTTP body recording and secret logging. Keep idempotency keys and attempt metadata for 30 days. Retry service events for 24 hours before reconciliation. Keep Guide browser history up to 30 days or until deletion. Never expose other players' records. Define backup expiry and reapply deletions on restore.

Measure busy time, known input and output tokens across attempts, accepted replies, acknowledged replies and unique profiles per period separately. Guide joins reconciled `operator_ref` with application, character and a daily visitor pseudonym. Keep the breakdown in the application. Send only aggregates without visitor IDs to Compute. Summing operators' unique profiles overcounts overlapping audiences.

Mark external measurements `reported`. The server measures intake and dispatch times. Track installations, profiles, creators, reviewers and operators separately. Exclude rejected replies, duplicates and self-requests from contribution. Guest sessions cannot reliably exclude self-service, so use telemetry only. No automatic payouts or asset issuance in v1.
