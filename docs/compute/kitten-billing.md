# Orbit Kitten · Trial settlement

[Economy plan](economy.md) · [Run Compute](pilot.md) · [Devnet program and crank](https://github.com/ekza-space/solana-ekza-compute)

Each run uses a temporary PostgreSQL database. A guest writes to a local room. Guide processes the request through Kepos and Compute, and Kitten replies in public chat. On publication, the ledger credits test units to the winning operator and Ekza. Live chat, production balances and mobile clients remain untouched.

## Run

Install Space dependencies, Node 24, local Docker with `postgres:17-alpine`, Kepos NPC and two binaries built from the sibling server repository. See the [pilot instructions](pilot.md) for exact versions and setup. For a custom Kepos location, set `EKZA_NPC_BINARY` to the absolute path of a trusted local binary.

```sh
node --test scripts/testing/kitten-billing.integration.mjs
dir=$(mktemp -d)
EKZA_KITTEN_REPORT="$dir/kitten.json" node --test scripts/testing/compute-pilot.integration.mjs
cat "$dir/kitten.json"
```

The first check exercises budget exhaustion, reassignment, restart, revocation, expiry and ledger protection. The second uses two sessions, the real room server, Kepos and two deterministic workers. Expect three billed test publications and one released reservation. Operator assignments can vary.

For a live check on **one** GPU with a locally installed Ollama model, run a separate experiment. The service listens at 127.0.0.1:11434. The temporary profile establishes no production compatibility. Standard Guide slot acquisition applies.

```sh
EKZA_KITTEN_LOCAL_MODEL=gemma3:4b EKZA_KITTEN_REPORT="$dir/local.json" \
  node --test scripts/testing/compute-pilot.integration.mjs
```

The test waits for one published model reply, acknowledges delivery twice and asks for directions to the forest. The hint is free. The result file is created only at the requested path with mode 0600 and no overwrite. Temporary data and service keys disappear with the test environment.

## Reconciliation

The [SQL](../../scripts/characters/billing/kitten.sql) accepts only an explicitly marked empty `ekza_compute_pilot` database. Each trigger runs in its event transaction. Trigger failure rolls back the Compute event too. This schema is for tests only.

- The budget starts at 5,000,000 integer units. Each reply reserves 1,000 per job across all attempts. One unit represents one millionth of a demo asset with no monetary value.
- In shadow mode insufficient funds mark the job `unfunded` without a debit. Paid execution requires a balance check before dispatch.
- `committed` binds the reply to its winner. Only `published` credits 900 to the operator and 100 to Ekza. Repeat ACKs have no financial effect. Rates stay fixed throughout the experiment.
- Cancellation, rejection and failure release reservations. In ambiguous cases `reconcile()` releases the hold one day after the deadline. Until then `seal()` refuses to close an incomplete period.
- At close, payouts plus fees and remaining funds must equal the initial budget. Ledger records exclude conversations and survive cascading cleanup of temporary jobs. The test container is destroyed after verification.

## Solana verification

The crank is a separate schedulable command. It reconciles the period ID, budget and cumulative counters with the program. Space needs neither wallet. The summary contains only the period, a fixed agent name, amounts and two placeholder operator IDs. It grants no debit authority.

Follow the [contract instructions](https://github.com/ekza-space/solana-ekza-compute#readme) to replay a closed period with test assets. Today the replay creates the deposit after the experiment closes. Prepayment requires confirmed opening before dispatch, Hub recipient binding, a persistent reconciliation record and a dispute process. The crank remains trusted. Commercial mode disables reward issuance and credit conversion.

## Devnet results on December 31, 2026

Both periods closed. A local Gemma reply cost 1,000 base test units, with 900 for the operator and 100 for Ekza. Three simulated publications paid 1,800 and 900 to the two operators and 300 to Ekza. Two deposits of 5,000,000 returned 4,999,000 and 4,997,000. Transaction replay left balances unchanged.

Verify [signatures and results](https://github.com/ekza-space/solana-ekza-compute/blob/main/deployments/devnet.json) in the program repository with `npm ci --ignore-scripts` followed by `npm run verify:devnet`. Read-only network access suffices without a wallet. Compute verifies execution and the crank vouches for counters. The network cannot attest to reply provenance.

Each settlement transaction cost 5,000 lamports. Each closed budget leaves 952,750 lamports in a separate replay protection account. Before scaling, evaluate reusing a sponsor-agent account with a monotonic period number and an archive of closed receipts.


## Experimental connection modes

Choose one mode per run. Bare `npm run gpu:pilot` selects personal mode. Running node settings stay unchanged. Both shared modes use the disposable database, local room server and test participants above.

| Command | Accepted jobs | Settlement |
| --- | --- | --- |
| `npm run gpu:pilot -- personal` | Owner's local requests through GPU Manager only | No Compute registration, charges or rewards |
| `npm run gpu:pilot -- commercial` | Orbit Kitten test pool | 900 to the operator and 100 in fees per publication, no minting |
| `npm run gpu:pilot -- donation` | Orbit Kitten test pool | Zero sponsor spend, contribution counted after guest acknowledgment |

Personal mode holds a local slot until Ctrl+C. Start the owner client with `EKZA_GPU_SHARED=1` in another terminal. The manager limits Ekza clients sharing that slot and leaves system Ollama settings unchanged.

Shared modes run a check and exit. The default uses two simulators. Specify an installed Ollama model to use one physical local worker.

```sh
dir=$(mktemp -d)
EKZA_KITTEN_LOCAL_MODEL=gemma3:4b EKZA_KITTEN_REPORT="$dir/donation.json"   npm run gpu:pilot -- donation
```

Commercial and donation ledgers are mutually exclusive. The isolated pool fixes its mode before the first worker joins. Mixed pools and mid-job rate changes are unsupported. Production scheduling must bind each installation's permission to the mode before dispatch and require consent for paid execution.

The `ekza.kitten.donation/v1` report contains only the period, test character and creator identifiers and operator counters. It counts winning replies published and acknowledged by the requester before close. Duplicate and late acknowledgments add nothing. The pilot lacks visitor authentication and collusion protection. Reports grant no mint authority. Space receives no keys and the test sends no transactions.


## Verify the donation mint

Two local Gemma runs produced two acknowledged publications. In a [separate Devnet experiment](https://github.com/ekza-space/solana-ekza-compute/blob/main/deployments/donation.json), a trusted client recorded these exact reports and credited 0.50 each to the operator and Kitten creator per report. Guests and both recipient addresses were test fixtures. Mint authority was revoked after the second credit. Further reports trigger no automatic issuance. Run `npm run rewards -- --devnet --verify` without keys in the program repository.
