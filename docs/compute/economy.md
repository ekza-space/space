# Ekza Compute · Agent budgets and GPU payments

Pilot proposal · December 31, 2026 · All prices, limits and shares below are experimental. There is no market token. The [Devnet mint experiment](https://github.com/ekza-space/solana-ekza-compute#gpu-modes-and-test-rewards) used a separate nontransferable asset and has ended. Ledger tests use a valueless Devnet asset. No conversion of points is promised.

[Kitten trial settlement](kitten-billing.md) · [Compute architecture](README.md) · [Protocol](protocol.md) · [Two-GPU test](hardware.md#2026-12-31-drill)

## 1. Service

A creator builds a character in Space. The creator, room owner or sponsor funds a limited number of visitor replies. Guests can chat without a wallet. Operators earn payment for accepted output and Ekza collects a fee on fulfilled orders. Paid access to a creator's character is a separate demand test.

**First product.** One short public character reply to a guest. Start with Orbit Kitten and one independent creator's agent. Track free, Ekza-subsidized and independently paid replies separately. Internal fees provide no evidence of external demand.

| Role | Controls | Dashboard |
|---|---|---|
| Payer | Budget, beneficiary, term, daily cap and permitted calls | Available, reserved, spent, refundable |
| Creator | Character versions and invitation policy | Unique guests, returns, paid replies, refusal reasons |
| Operator | Rate acceptance and verified installation | Attempts, published results, accrued and paid amounts |
| Guest | Conversation and complaints | Reply source, model availability and payer |
| Ekza | Matching jobs, workers, publication and settlement | Fees, direct costs, disputes and network reconciliation |

Payer, creator, room owner, guest and operator may be different people. Changes of authorship, room transfers and cookie deletion must never transfer rights to funds. Real funds require verifiable Hub bindings to wallets and installations. Demo guest cookies are insufficient.

### Spending rules

Default to direct human requests only. Agent meetings require separate opt-in by both creators. The initiator selects their own budget and sees a price ceiling for both replies. Dialogue permission grants no debit authority over the other agent. Reserve both replies atomically and settle separately. Release scripted reply holds. Prohibit autonomous loops and bonuses for bot conversations.

Characters stay in the world after budget exhaustion. Clearly label free hints. Distinguish out of funds, operator unavailable and thinking. Top-ups, renewals and higher caps require explicit payer approval.

## 2. Existing components

- The [Compute PostgreSQL schema](https://github.com/ekza-space/ekza-rust-server/blob/007662682766d02cff8f2d0ad6ddc0d2e53a26b6/src/bin/compute/schema.sql) tracks jobs, creators, workers, attempts, winners and one receipt per job. Use a separate financial ledger with independent retention that survives temporary job deletion.
- The [scheduler protocol](protocol.md) separates selection, acceptance and publication. Add a stable client request ID so a lost initial acknowledgment cannot cause another purchase.
- The [M4 Pro and RTX 4070 drill](https://github.com/ekza-space/space/blob/2d79601/docs/compute/hardware.md#2026-12-31-drill) recorded 24 synthetic jobs, 25 attempts and 23 confirmed results. One worker disappeared after generation before submission. At most 23 results would qualify for billing. This tested failures only.
- The [character accounting pilot](https://github.com/ekza-space/space/blob/2d79601/docs/resident-gpu.md) separates audience from attempts. [Character Studio](https://github.com/ekza-space/space/blob/2d79601/docs/characters.md) experiments with test credits. Never automatically convert historical entries into money.
- Hall agent meetings currently use a separate trusted process with no payment receipts. Route paid generation through shared Compute with a dedicated profile and grant first. Keep hints and scripted speech free.

## 3. Responsibilities

1. **Space and Hub** establish ownership, display terms and collect consent. Guests need only an existing room session.
2. **Guide and Kepos** determine permitted context, validate results and bind replies to participants. Models cannot select wallets, prices, recipients or charge counts.
3. **Compute** assigns one installation, manages deadlines and retries and chooses a single valid result. Worker-reported tokens and timing serve diagnostics.
4. **Billing** starts as a separate module and PostgreSQL schema in the existing service. It alone writes financial entries, using transactions, unique incoming events and an outbox in the same database.
5. **Room** confirms publication of the validated reply in the intended room. Repeated confirmations create no extra service.
6. **Settlement** independently reconciles receipts and entries and prepares payouts. A separate signer checks limits and recipients. Chat failures must never expose funds.
7. **The Solana program** enforces prepayment, authority, deadlines, uniqueness, allocation and refunds. A separate rewards program may follow.

Rendering would use a different acceptance criterion, such as a frame meeting agreed parameters. Reuse the ledger, holds, retries, payouts and refunds. Charge per reply for chat and per frame or agreed work unit for rendering.

## 4. State machine

**Track funds and jobs separately.** Identify billable turns by application, operation and stable turn ID. For meetings use invitation ID and reply number. Reject changed parameters under an existing key. Handle HTTP retries, GPU reassignment and transaction resubmission independently.

| Event | Transition | Entry and conditions |
|---|---|---|
| Confirmed funding | Budget opens | Verify network, program, asset, amount, owner and unique instruction. Increase liability to the payer |
| Consent and available funds | quoted → reserved | Atomically reserve the maximum. Check budget, agent and guest limits. Freeze rate, fee and beneficiaries |
| Worker timeout | reserved → reserved | Reuse the hold for a permitted retry. Exclude the previous worker from winning |
| Guide accepts reply | reserved → accepted | No revenue yet. Verify winner, character version and service type |
| Room confirms publication | accepted → captured | Atomically close the hold, credit operator and Ekza and return the difference. One posting per service key |
| Explicit rejection, timeout without output or scripted response | reserved → released | Confirm publication is impossible, then release. Late results cannot restart charging |
| Unknown publication outcome | accepted → reconciling | Check Room records by reply ID until a fixed cutoff. Release without proof at expiry. Ekza absorbs late conflicts |
| Prepare payout | captured → payable → submitted | Bind each entry to one settlement batch. Freeze disputed amounts through the dispute window |
| Final payout | submitted → settled | Match batch to confirmed program state. An RPC timeout alone cannot justify resending funds |
| Correction | Separate linked entry | Preserve the original, reason and refund funder |

For public chat, charge for publication of an accepted reply. Client acknowledgment measures quality. Closing a tab should leave completed orders intact. If Ekza loses accepted work before publication, record any operator compensation separately against Ekza reserves. Never charge guests for platform failure.

**Invariants.** Use integer base units of a single asset. Balance debits and credits per operation. Available balances cannot go negative. Allocations sum to settlement. Round fees on cumulative volume per rate to prevent splitting from changing totals. Reconcile each budget across mutually exclusive available, reserved, payable, paid and refunded amounts. Check both counts and amounts per operator.

## 5. Example economics

Test 1 USDC per 1,000 short published replies under one model version and capped input and output. Measure operator earnings per available hour including idle time, restarts, electricity and wear. Compare prices under identical loads. Longer context requires a separate rate and fresh consent.

A payer deposits 5 USDC. Of 10,000 requests, 3,000 are accepted and published, 2,000 fail and 5,000 use free hints. Spending totals 3 USDC, split into 2.70 for the operator and 0.30 for Ekza. The payer retains 2 USDC. This assumes incremental reservations never exceeded available funds.

At a 10% fee and 0.04 USDC of Ekza costs per 1,000 paid publications, each thousand contributes 0.06 USDC toward fixed costs. Covering 300 USDC monthly takes 5 million such publications under these assumptions. Include failures, free requests, settlement, moderation, support and refunds. Assume zero revenue from an Ekza token.

If creator-accepted prices cannot sustain both sides, test room subscriptions with an included budget and overage cap for predictable bills. Avoid double-counting transaction fees in subscriptions. When guests will pay for a particular character service, itemize the creator price separately from compute.

## 6. Minimal Solana contract

The proposed pilot allows one asset, native [USDC on Solana](https://developers.circle.com/stablecoins/usdc-contract-addresses). Track SOL network fees separately. Future SOL payment requires expiring quotes, an explicit exchange rate and payer consent. No Ekza token exchange rate enters base pricing.

Create an independent Anchor program. Existing `solana-ekza-space` handles room rights and `solana-stellar` distributes release revenue. Reuse allocation principles and content version binding while keeping deposits separate from NFT treasury and room rights.

- **Budget.** One owner, one beneficiary and one asset. Hold tokens in an account controlled by a [program PDA](https://solana.com/developers/docs/core/pda). Only the payer can reclaim free funds.
- **Period limit.** The owner explicitly locks a bounded amount for a limited time and accepts the fee cap, rate, operators and settlement deadline. Start with short periods and a small verified address list. Stop new requests immediately while existing obligations retain a finite settlement window. Disable renewal by default.
- **Settlement.** Aggregate once per period, budget, rate and operator. Those fields form the economic key independently of transaction signature. The program validates recipient, limit, expiry, freeze status and uniqueness, computes fees and transfers operator and treasury shares [atomically](https://solana.com/developers/docs/core/transactions). Post corrections separately.
- **Exit.** Disable settlement after expiry. Owners can unlock unclaimed balances even if the service disappears. Bound disputes with a published default outcome. Emergency pause blocks new spend while preserving exit. Delay upgrades and authority changes pending independent controls.
- **Reconciliation.** Accumulate small payments through period close. Compare [network fees](https://solana.com/developers/docs/core/fees) and account creation costs to payout size. Test larger prepaid packages for tiny budgets first. Pooling deposits increases potential losses from errors.

**Trust boundary.** The chain cannot observe agent replies. Initially require independent publication and settlement confirmations within the approved cap. If Ekza controls both, users still trust Ekza. Disclose this before funding. Assuming program and governance integrity, the period allocation bounds exposure if both services fail.

Exclude prompts, messages, email addresses, guest IDs and guest wallets from public receipts. Provide private off-chain breakdowns to the parties. Public Solana transfers reveal amounts and addresses even in aggregate. Define retention for personal data and role mappings separately.

## 7. Rewards experiment

**First experiment.** Personal mode reserves the GPU for its owner. Commercial mode tests payment per publication without bonuses. Donation mode costs the payer nothing. Two local Gemma test periods each produced one acknowledged reply. Each credited 0.50 nontransferable Devnet test tokens apiece to operator and creator. A trusted client controlled recipients and limits until mint authority was revoked. The following proposals remain hypotheses.

**Risk.** Someone paying their own agent 100 USDC on their own card receives 90 USDC back at a 10% fee. Rewards exceeding 10 USDC plus real costs would incentivize fake demand. A second wallet costs less than attracting a genuine guest. Unbounded rewards for model tokens, runtime or deposits amplify this risk.

**Test without issuing tokens.** Use nontransferable points with a fixed weekly cap. Replay the same ledger under two rules. Start with 50% to operators and 50% to creators. Compare 45% each plus up to 10% for the treasury. Keep the USDC fee identical. Introduce a treasury share only for a defined purpose with a public cap.

Count the first paid, published reply acknowledged by an independent guest per character per day. Use stable Hub guest identity and canonical character across nodes and revisions. Credit one winner. Cap totals per guest, creator, operator and related group. Anonymous guests can use funded services without generating transferable rewards.

Exclude scripts, agent meetings, internal subsidies, test jobs, operator or creator self-traffic and suspicious groups. Creator funding for independent guests qualifies. Show separate sponsors spending and reach. Any sponsor bonus must come from the existing demand allocation to avoid further issuance per order.

Cap points per event and epoch. Leave unused allocations undistributed. Scale shares proportionally above the cap. Hold settlement through review and allow disputes. Track independent guest returns, complaint rates, creator retention without bonuses and reward concentration separately.

Before a transferable asset, define utility, permitted markets, legal treatment, accounting, maximum supply and epoch caps. Isolate [mint authority](https://solana.com/developers/docs/tokens/basics/mint-tokens) in a separately constrained program with replay protection. Payment programs receive no mint privileges. Exclude in-app crypto payments and token incentives from mobile builds pending separate review of [Apple](https://developer.apple.com/app-store/review/guidelines/) and [Google Play](https://support.google.com/googleplay/android-developer/answer/9858738?hl=en) policies.

## 8. Implementation and verification

1. **Shadow accounting.** Address lost time on active worker disappearance. Add a stable message key, single paid generation route, test budget, double-entry ledger and owner reports. No money or wallet signature.
2. **Repeat the two-GPU drill.** Test disconnects before acceptance, after generation and after publication, lost acknowledgments, duplicate events, restarts, concurrent requests for the last unit and late first-worker results. Allow zero or one charge per reply. Guests never pay for failed attempts.
3. **Economic validation.** Offer independent creators different packages for the same model. Measure repeat purchases, operator earnings per available hour and Ekza margin including all attempts. Free trials verify mechanics. Only a limited paid pilot tests willingness to pay.
4. **Local validator and Devnet.** Use a valueless test asset and approved workers. Test cap closure and offline-server refunds, batch replay, wrong asset, recipient substitution, excess spend, revocation, concurrent capture and refund, rounding and crash recovery.
5. **Limited web pilot.** Require independent program and authority review, legal analysis, dispute procedures, a maximum loss limit and reconciliation of all deposits. Decide on a proprietary token separately after repeat purchases and measurable bonus effects.

Scale when external revenue covers incremental load, operators have reason to stay and creators repeatedly fund useful interactions without a promised future token.
