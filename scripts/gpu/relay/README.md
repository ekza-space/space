# Personal GPU connections

Sign into [Kepos](https://kepos.ekza.io/) with an Ekza account. Click **Подключить GPU**. Download the [standalone host](https://kepos.ekza.io/kepos-gpu.mjs) on your GPU computer. It requires Node.js 22.13+ and local Ollama. Run as your own OS user on a trusted machine. Do not expose Ollama to the internet.

```sh
ollama pull gemma4:26b-a4b-it-q4_K_M
node kepos-gpu.mjs "My GPU" 11434
```

Set the actual loopback port if different. The host verifies the exact approved model digest. Enter the code printed by the host in Kepos within five minutes and pick an access mode. Check the username and mode on the computer before typing YES. Do not enter a code from a stranger. Keep the host running, or use the same command to reconnect. No Hub credentials are required on the machine.

- **Только я** is the default. Only the owner can use the full Kepos editor and the local library.
- **Друзья** lets the owner generate one invitation at a time in **Доступ**. A friend signs in, chooses **У меня приглашение** and redeems the code within five minutes. Each code works once. The owner can revoke access per account. Leaving this mode clears the invitations and friend list.
- **Сообщество** lists the computer under its chosen label for signed-in Kepos users. Do not include personal details in the label. Guests get temporary chat only. They cannot read, change or export the owner's library. An untrusted host can read, log or alter messages. Never submit sensitive information to a shared computer. Sharing consumes electricity. There is no reward or quality review in Kepos. The moderated Ekza Education pool has separate enrollment and scoring.

Guest channels use the same encrypted transport as the editor. The authorization server assigns the role. The host permits only /temporary for guests, strips all model controls and suppresses local energy and memory information. One request at a time, four recent exchanges, 2,000 characters per question and 512 generated tokens per answer. A mode change invalidates guest tickets and live guest channels. A legacy host stays private until its worker is upgraded.

## Storage and recovery

The standalone host saves its credentials at ~/.config/ekza-kepos/personal.json with owner-only permissions on POSIX. Use a private OS profile. Do not share that file. Each enrollment has a separate ~/.local/share/ekza-kepos/history-DEVICE_ID/kepos.sqlite. Unlinking disconnects the computer and revokes tickets without deleting history. Export important trees before unlinking. To enroll again, run the command with --new as the final argument and confirm NEW. This archives the old credentials and starts an empty library. It does not transfer previous conversations to another owner.

## Operators

Build from a trusted checkout of Ekza Space core with dependencies installed and a compatible checkout of vibe-reactor-console (tested with 31d1acf, with make kepos-build completed).

```sh
cd scripts/gpu/relay
npm ci
npm test
node build.mjs /path/to/vibe-reactor-console /path/to/output
```

Serve the generated public directory at /app/public. The gateway needs Node.js 22.13+ with node:sqlite. Mount a persistent, private directory writable by the unprivileged gateway at /state. Back up devices.sqlite. Mount /data/devices.json read-only with the legacy array or [] for new sites. The initial SQLite transaction imports that list exactly once. A revoked legacy entry is never reimported on restart. Never reinitialize a deployed registry from an outdated file. The legacy run.mjs worker keeps its existing device.json and history directory when upgraded. Never run two hosts against one library.

Keep one gateway process until active channels, single-use codes and rate limits move to shared infrastructure. Up to 16 computers per account, 32 friends per computer and three concurrent guests per computer. Pending codes expire on restart. The server verifies Hub profile UUIDs on account requests. A 30-second single-use ticket binds the origin, role, account, browser key and host. Refresh every minute. The browser and host trust the gateway for identity and key distribution. It sees session metadata and encrypted frames. Do not log codes, keys, tickets, cookies, chat URLs or messages.

Run server.cjs on port 8791 on the private reverse-proxy network. Route kepos.ekza.io to its /kepos/ prefix without forwarding cookies, and the Hub path /api/studio/ekza/ unchanged with WebSocket upgrades and a proxy-controlled X-Real-IP. Preserve Origin. Disable request logs and caching. Keep /state and /data out of static directories. Only the trusted Ekza login origins handle passwords. Only Kepos can change enrollment and access.

### Personal Apple MLX host

Existing devices and new registrations without a model argument use the original Q4_K_M build. To use the pinned Gemma 4 26B NVFP4 build on Apple Silicon, run the following in this source directory with Node.js 22.13+ after `npm ci`. The short Ollama tag may refer to another build. Verify the digest and MLX metadata before creating an identity.

```sh
set -eu
umask 077
cfg="$HOME/.config/ekza-kepos"
mkdir -p -m 700 "$cfg"
test ! -e "$HOME/.local/share/ekza-kepos/history"
test ! -e "$cfg/device.json"
test ! -e "$cfg/registration.json"
node --input-type=module -e 'import {privateGpu} from "../local.mjs"; await privateGpu({port:11434,model:"gemma4:26b"}).check()'
(set -C; node provision.mjs "$cfg/device.json" "Mac M4 Pro" gemma4:26b > "$cfg/registration.json")
```

This is the manual worker for a trusted operator's initial registry import. Give only the registration record to that operator, who must set its `owner` to your verified Hub profile UUID before the first import. Keep the device file private. The portable pairing flow and the education worker still use the original Q4_K_M build.

After registration, use a trusted Kepos checkout with its native relay built. This command runs the relay from that checkout. A standalone JavaScript download alone cannot launch the native relay. The launcher reads the pinned model from the local configuration. Without an explicit option, it uses the separate relay library under `~/.local/share/ekza-kepos/history`.

```sh
node run.mjs /path/to/Kepos 11434 "$HOME/.config/ekza-kepos/device.json"
```

Append `--desktop-history` only on your own private device to grant the signed-in device owner **read and write** access to your existing Kepos conversations. Back up the library and stop other writers first. This mode blocks all guest requests, including temporary chat. It is unavailable for portable enrollments. The launcher requires a private, existing `conversations/kepos.sqlite` under `~/Library/Application Support/QwenRunner` on macOS and Linux. Linux uses `~/.local/share/kepos` when the older conversations directory is absent. The conversations directory and database must be owner-only and free of symlinks.

## Optional voice input on a personal host

Only the owner can dictate in a regular or temporary chat. The browser sends up to 90 seconds of mono PCM over the encrypted device connection when you choose **Отправить** or **В черновик**. At the time limit, recognition starts in draft mode. Whisper runs on the host CPU, leaving VRAM for Ollama. The host pipes audio through memory without writing a recording. Only submitted text enters the ordinary chat history. Temporary chats keep their existing retention behavior.

Install the optional runtime once under the same OS user as the host. For example, on Linux with Python 3.11+ and a local copy of a CTranslate2 Whisper model such as Systran/faster-whisper-medium, run the following with the actual model directory.

```sh
base="$HOME/.local/share/ekza-kepos"
mkdir -p "$base"
python3 -m venv "$base/whisper-env"
"$base/whisper-env/bin/python" -m pip install faster-whisper==1.2.1
ln -s /path/to/faster-whisper-medium "$base/whisper-model"
```

Restart the updated host and reconnect in Kepos. The directory must include model.bin, tokenizer.json and config.json. The worker runs offline and accepts one transcription at a time. Use HTTPS and allow microphone access when prompted. Select **В черновик** to check recognition before sending.
