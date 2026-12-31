# Private GPU for Ekza Space integrations

[Coordinate this host with other local Ekza workloads](compute/shared-gpu.md) on macOS and Linux.


The [server room guide](https://space.ekza.io/space/1#compute-guide) distributes [ekza-gpu.mjs](https://space.ekza.io/ekza-gpu.mjs). This Node ESM module is built from `scripts/gpu`. Importing it starts no listener. Both the personal client and the education worker use the Gemma model and build check in `local.mjs`. Public enrollment, scheduling, moderation and credit remain in the education worker. A private request has no relay, volunteer fallback or score.

## Sign in with Ekza

For an enrolled machine, open [Kepos](https://kepos.ekza.io/) and select your computer. The phone needs no Tailscale or terminal code. See [account host and relay](../scripts/gpu/relay/README.md) for access boundaries, enrollment and revocation.

## Run Kepos on Linux with Tailscale

Use Node.js 22.13+ and a trusted [Kepos checkout](https://github.com/wotori/vibe-reactor-console#ekza-gpu) built with `make kepos-build`. Run Ollama on loopback with cloud access disabled and install `gemma4:26b-a4b-it-q4_K_M`. Use a personal, untagged Tailscale account with MagicDNS on the host and phone. In the Ekza Space checkout run the following in separate terminals.

```sh
npm run gpu:kepos -- /path/to/vibe-reactor-console 11434
npm run gpu:code
```

With the standalone download, use `node ekza-gpu.mjs /path/to/vibe-reactor-console 11434` and `node ekza-gpu.mjs --code`. The path is trusted local code loaded into the process. The port selects a local Ollama instance. Use its actual port if different. Both apps compete for the same inference capacity when using the same daemon.

Open the printed address in the phone browser while connected to Tailscale. Enter the 12 digits within five minutes. Each new code supersedes the last unused one. Five failed attempts expire a code. Phone sessions last up to twelve hours and bind to the device. Pairing again on the same device replaces its prior session. Stop or restart the host to revoke every session. Access includes reading and editing the entire personal library.

The host binds only its Tailscale IPv4 on port 8787. The local [Tailscale CLI](https://tailscale.com/docs/reference/tailscale-cli) identifies the connecting socket. It must belong to the same user. The browser uses HTTP inside the [Tailscale tunnel](https://tailscale.com/docs/how-to/set-up-https-certificates). Do not port-forward it, put it behind a proxy or enable Funnel. The control socket is in the host user's private directory. Protect that account and the device. The host stores regular chats in `~/.local/share/ekza-kepos/history` as local data, without application-level encryption. Temporary chats do not enter the Kepos library. The local model still processes their contents.

## Use the local adapter from another trusted Ekza application

```js
import { privateGpu } from "./ekza-gpu.mjs";

const gpu = privateGpu({ port: 11434, contextSize: 4096 });
const { tokens } = await gpu.generate(
  [{ role: "user", content: "Explain the golden ratio." }],
  { signal: AbortSignal.timeout(90000), maxTokens: 256, onText: text => process.stdout.write(text) },
);
```

Call this on the host, never in the browser. The app supplies context, authenticates readers and owns retention. The adapter checks the local model before every generation, accepts only text, bounds work and rejects incomplete streams. The optional token count comes from Ollama. Persist a turn only once the promise resolves. See `scripts/gpu/kepos.mjs` for the Tailscale listener and local pairing control socket.
