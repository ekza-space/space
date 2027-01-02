# Ekza Compute · Connect your own GPU

Ekza Compute owns device registration, permissions, capacity, jobs and accounting. Ekza identity authenticates the owner. Space is the first consumer. Hub remains the place for publishing content. A future catalog entry can reference a Compute profile without obtaining a device credential.

## Windows quick start

1. Open [Ekza Compute](https://compute.ekza.io/?lang=en) and select **Windows**. Use the same signed-in console tab throughout setup. You can also use [Compute inside Space](https://space.ekza.io/compute).
2. On a Windows 10 22H2 or Windows 11 x64 computer, install [Node.js 22.13 or later](https://nodejs.org/en/download) and [Ollama for Windows](https://ollama.com/download/windows). Start Ollama and check its [Windows requirements](https://docs.ollama.com/windows). This pilot requires GPU acceleration and a specific model. CPU-only generation will fail the local test.
3. Download **ekza-compute.mjs** from the console. Open its folder in File Explorer and use **Open in Terminal** or **Shift + right-click → Open PowerShell window here**. Run the commands below as your usual Windows user. No WSL, administrator privileges or execution policy changes are needed for the agent.
4. Keep the terminal open while serving. Press **Ctrl+C** once and wait for the command to finish before closing it. Closing the window during generation can leave a slot reserved.

Windows protects the entire device record under `%USERPROFILE%\.ekza\compute\device.json` using [Windows DPAPI](https://learn.microsoft.com/en-us/dotnet/api/system.security.cryptography.protecteddata.protect?view=netframework-4.8.1) for the current user. The agent calls built-in Windows PowerShell for this operation. If local policy blocks it, the agent will stop. The key is never saved as plaintext. Run every command from the same user profile. After reinstalling Windows or losing access to that profile, revoke the old device in Compute and pair again.

## Connect a computer

1. Open [Ekza Compute](https://compute.ekza.io), sign in with Ekza and download [ekza-compute.mjs](https://compute.ekza.io/ekza-compute.mjs) on your GPU computer. Use Windows, macOS or Linux with Node.js 22.13 or later and Ollama on loopback. Keep the Ollama port private.
2. In the download directory, run the commands below. Skip the pull if you already have this exact model installed.

   ```sh
   ollama pull gemma4:26b-a4b-it-q4_K_M
   node ekza-compute.mjs connect --name Studio
   ```

   Add `--port 11434` with your local port if needed. Optional `--gpu 0` shares whole-card NVIDIA utilization, including other programs. Ollama selects the hardware. This pilot runs one Guide worker per OS user. Stop competing Guide workers and the shared GPU manager before testing or serving.
3. Enter the device code only in your own console within ten minutes. Compare the name and model digest before allowing Orbit Kitten. If the code expires, repeat the same connect command. Your private credential stays in `~/.ekza/compute/device.json`. Never upload that file or pass a service key to the agent.
4. Run the local check. It generates a synthetic greeting and reports only elapsed milliseconds. Start the agent and leave it running.

   ```sh
   node ekza-compute.mjs test
   node ekza-compute.mjs start
   ```

5. Check the console or run `node ekza-compute.mjs status` in another terminal. **Review** means the machine is waiting without access to chat. **Active** means an operator has permitted this device to process real requests addressed to Orbit Kitten. A connected agent can be online during review. A missing GPU sample is unknown. The reply count records accepted results, including operator probes, and does not measure earnings.

Use **Pause** to stop new jobs. Resume a website pause from your account. Local controls are `node ekza-compute.mjs pause` and `node ekza-compute.mjs resume`. To remove the installation, stop the agent and run `node ekza-compute.mjs disconnect`. If you lose the machine, revoke it from the console. After 30 days without device activity a new pairing is required. Run disconnect before changing model build, port or telemetry settings.

There is no automatic admission, reward or payment. Only the reviewed pilot computer receives real requests. [Operator instructions](https://github.com/ekza-space/ekza-rust-server#ekza-compute-device-pilot) cover admission, backup and recovery.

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
