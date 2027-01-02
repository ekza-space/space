# Ekza Compute · Connect your own GPU

Ekza Compute owns device registration, permissions, capacity, jobs and accounting. Ekza identity authenticates the owner. Space is the first consumer. Hub remains the place for publishing content. A future catalog entry can reference a Compute profile without obtaining a device credential.

## Public product

- One web console, reachable directly and from the Space server room. Avoid separate enrollment flows for each entry point. The first release uses the Space website build, existing identity session and room service infrastructure. Keep the console and device protocol independent of the 3D client.
- A downloadable agent checks a local model and connects outbound. Only the computer needs to run the agent. The owner can approve it from another device.
- An owner grants a specific workload and can pause, resume or revoke the installation. Operator review is separate. Pairing alone never releases other people's messages.
- The initial workload is Orbit Kitten. Use a local test question before any live traffic. The first production rollout permits one reviewed installation at a time. No payments, token rewards, general-purpose execution or private Kepos indexing.
- Keep the existing two-worker scheduler [pilot](pilot.md) and [shared capacity manager](shared-gpu.md) as distinct layers. A local slot protects a machine. A scheduler routes a job. Neither substitutes for owner authorization.

## Delivery sequence

1. **Enrollment.** Give each installation a random credential stored only on its machine. Keep a verifier server-side. Link it to an authenticated owner with a short-lived single-use code and explicit confirmation of the model and workload. Bound requests, outstanding codes and installations. Reject wrong owners.
2. **Console and agent.** Show prerequisites, installation, test results, review state, last contact, GPU utilization and accepted replies. Distinguish an offline device from idle hardware. Make the ordinary download the production executable.
3. **First migration.** Verify on an isolated server, including restart, duplicate claims, denial before review, pause, revoke and late results. Preserve the running worker for rollback. Pair the first operator computer through the public UI and test locally. Review its identity separately. Drain the legacy poll before starting the new route. Verify model replies, telemetry and other workloads. Keep the legacy grant disabled after cutover, including when a device pauses.
4. **Next operators.** Introduce short-lived rotating grants, per-installation audit records and recovery. Confirm resource limits and isolation on each supported platform. Migrate Guide dispatch to the [scheduler](protocol.md) with job ownership and deadlines. Repeat the two-machine loss drill using real enrolled identities.
5. **Open pool.** Offer jobs with no visitor data first. Require clear consent, data minimization, independent result checks and abuse controls before sending visitor requests to third parties. Show each operator their own usage history. Introduce capacity offers and a marketplace only after accounting and dispute handling work.

## Acceptance

A contributor can download a published build, verify the local model, identify the correct machine, authorize it, run a test and remove it without server access or copying a service key. Approval of a device for live dialogue remains an operator function. A new approved worker must stop receiving work after pause or revocation. No account token, device credential, pairing code, message or user identifier belongs in public logs or product analytics.
