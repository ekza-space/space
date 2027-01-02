# Ekza Compute · Connect your own GPU

Ekza Compute owns device registration, permissions, capacity, jobs and accounting. Ekza identity authenticates the owner. Space is the first consumer. Hub remains the place for publishing content. A future catalog entry can reference a Compute profile without obtaining a device credential.

## Start with the graphical panel

[Open your account](https://space.ekza.io/compute?lang=en) · [Download the desktop ZIP](https://space.ekza.io/ekza-compute.zip)

During this pilot only one reviewed computer handles live Orbit Kitten requests at a time. Anyone can pair and run a local test. New devices wait for review and may receive no jobs. Joining does not enroll your GPU in paid work.

1. Install [Node.js 22.13+](https://nodejs.org/en/download) and start [Ollama](https://ollama.com/download) on the GPU computer. The panel requires the standard local Ollama port 11434 for new installations. Keep it private.
2. Extract the **whole** archive. Open the **Ekza Compute** folder. Launch **Windows.cmd** on Windows or **Mac.command** on macOS. On Linux, run `sh Linux.sh` in this folder. If your system restricts unsigned launchers or you installed Node elsewhere, use `node ekza-compute.mjs gui` with the same client. Keep the launcher window open.
3. The panel opens locally in your browser. If it does not, open the private loopback link printed by the launcher **on the same computer**. Do not send anyone the link, configuration file or device code. Each launch uses a new local session. The account website cannot directly control this local process.
4. If needed, approve the model download in the panel. This uses the [local Ollama pull API](https://docs.ollama.com/api/pull) for `gemma4:26b-a4b-it-q4_K_M` and requires several GB of storage. Name this computer. Optional NVIDIA telemetry shares whole-card utilization, including other programs. Ollama selects the hardware.
5. Choose **Get a device code** and open **Enter code in Ekza**. Sign in, enter the code, compare the name and model digest, and confirm only your own device. The owner can also use a phone to approve the code at [Ekza Compute](https://space.ekza.io/compute?lang=en#pair). The local panel detects approval of the link.
6. In the local panel, select **Run test**. When it passes, select **Start waiting** during review, or **Start sharing** once approved. See the approval instructions in your account. The same saved installation works with the command line. Run one worker at a time.
7. **Pause** blocks new jobs. A website pause must be lifted from the website. **Stop** ends this panel’s worker. **Quit Compute** also closes the local server. Closing the browser tab alone leaves the process running. **Unlink** revokes the installation. After remote revocation, unlink locally too.

## Model library

[Download the current panel](https://space.ekza.io/ekza-compute.zip) if your older copy has no **Model library**. Follow the launcher steps above. You can install a model before linking your account. The website cannot install weights on your computer.

| Model card and terms | Approximate size | Use |
| --- | ---: | --- |
| [`gemma4:26b-a4b-it-q4_K_M`](https://ollama.com/library/gemma4:26b-a4b-it-q4_K_M) | 18 GB | Required for Orbit Kitten. Education checks a specific build of this tag separately. |
| [`gemma3:4b`](https://ollama.com/library/gemma3:4b) | 3.4 GB | Local [character demos](../characters.md) and [residents](../resident-gpu.md). |
| [`gemma4:26b`](https://ollama.com/library/gemma4:26b) | 16 GB | Personal Kepos on Apple Silicon only. Requires the reviewed MLX build. |

Select **Check models** to refresh the list. Review the model card and free disk space. Choose **Download** on a missing entry and confirm the exact tag and size. Only one download runs at a time. **Cancel** stops the transfer. If it fails, check disk space, Ollama and your internet connection, then check models again. The launcher checks local text support after the download. It leaves installed tags in place and preserves the linked model digest.

Stop the worker before downloading. Installing additional models does not switch the public worker or enroll the computer in any other service. The space warning uses the drive holding the default Ollama models folder when available. Check the actual destination if you use custom storage. Running a model also requires available memory.

## Compute points

The signed-in [dashboard](https://compute.ekza.io) shows your all-time total, points since 00:00 UTC, and each linked device’s contribution. It updates every 15 seconds while visible. The local panel shows only this device’s counter. A dash means no reading. Sign into the same Ekza account to see totals on another device.

Each accepted non-empty Orbit Kitten result earns one point, including operator probes. Local tests, errors, duplicate submissions, idle time and reported GPU load earn nothing. An accepted result does not guarantee delivery in chat. Points have no cash value, cannot be exchanged for tokens and do not interact with wallets or Devnet.

The [room service](https://github.com/ekza-space/ekza-rust-server#ekza-compute-device-pilot) credits the account in the same transaction as the device counter. Revocation, expiry and device cleanup preserve the total. The initial import counts retained replies once. Earlier reply dates are unavailable, so only new results contribute to the daily counter. No message content is needed for scoring.

## History, levels and leaderboard

Sign in to [Ekza Compute](https://compute.ekza.io/compute?lang=en) and use the three controls under your account total. They are also available [through Space](https://space.ekza.io/compute?lang=en). Your local GPU panel only shows the contribution of that installation.

**History** shows private daily credits in UTC. Select 7 or 30 days, then use the arrows to browse previous periods. Select a bar to read the date and credited amount. A zero is a tracked day with no credits. The first page may be shorter when there are fewer tracked days. Older points with no known date are shown separately and still count toward your total and level. The calendar retains credits after you remove a device.

**Levels** shows the thresholds and your progress. Level 1 starts at zero. Your first accepted result unlocks Pilot. Levels are milestones only. They do not change review status, job priority or payments.

| Level | Name | Lifetime points |
| --- | --- | ---: |
| 1 | Cadet | 0 |
| 2 | Pilot | 1 |
| 3 | Navigator | 10 |
| 4 | Captain | 50 |
| 5 | Commander | 250 |
| 6 | Admiral | 1,000 |

**Leaderboard** shows the first 100 signed-up contributors by lifetime points. All signed-in users can view it. Matching totals share a rank, so two contributors tied for first are followed by third place. If you have joined, your own rank appears even outside the first 100.

Participation starts off. After earning a point, select **Join leaderboard**, review the username from your Ekza account and confirm with **Show my profile**. Other signed-in users can see your username, rank, level and total. They cannot see your daily history, email, devices or GPU measurements. The published username stays the same until you leave. Select **Leave leaderboard** to remove your listing while keeping all points and your level. Other open dashboards update on refresh.

The [server contract](https://github.com/ekza-space/ekza-rust-server#ekza-compute-device-pilot) describes the authenticated history and ranking actions.

## Windows command line

1. Open [Ekza Compute](https://compute.ekza.io/?lang=en) and select **Windows**. Use the same signed-in console tab throughout setup. You can also use [Compute inside Space](https://space.ekza.io/compute).
2. On a Windows 10 22H2 or Windows 11 x64 computer, install [Node.js 22.13 or later](https://nodejs.org/en/download) and [Ollama for Windows](https://ollama.com/download/windows). Start Ollama and check its [Windows requirements](https://docs.ollama.com/windows). This pilot requires GPU acceleration and a specific model. CPU-only generation will fail the local test.
3. Download **ekza-compute.mjs** from the console. Open its folder in File Explorer and use **Open in Terminal** or **Shift + right-click → Open PowerShell window here**. Run the commands below as your usual Windows user. No WSL, administrator privileges or execution policy changes are needed for the agent.
4. Keep the terminal open while serving. Press **Ctrl+C** once and wait for the command to finish before closing it. Closing the window during generation can leave a slot reserved.

Windows protects the entire device record under `%USERPROFILE%\.ekza\compute\device.json` using [Windows DPAPI](https://learn.microsoft.com/en-us/dotnet/api/system.security.cryptography.protecteddata.protect?view=netframework-4.8.1) for the current user. The agent calls built-in Windows PowerShell for this operation. If local policy blocks it, the agent will stop. The key is never saved as plaintext. Run every command from the same user profile. After reinstalling Windows or losing access to that profile, revoke the old device in Compute and pair again.

## Connect a computer from the terminal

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

Admission requires review. There is no financial reward or payment. Only the reviewed pilot computer receives real requests. [Operator instructions](https://github.com/ekza-space/ekza-rust-server#ekza-compute-device-pilot) cover admission, backup and recovery.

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
