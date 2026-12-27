# Personal GPU connections

[Open Kepos](https://kepos.ekza.io/) on a phone, choose **Войти через Ekza** and select an online computer. Sign in with the account registered for that computer. The Ekza entrance uses the existing Hub account service. If using Google in another tab, return to the Ekza tab after login. Space still requires its own project consent.

By default, the personal host stores the library in the same `~/.local/share/ekza-kepos/history` directory as the Tailscale host. Only run one host against that directory. A paired account can read, import, edit and delete conversations. Temporary chat does not enter the library. Private calls do not enter the education queue or earn points. Multiple services using one Ollama daemon still share capacity.

## Share the desktop library on the same machine

To continue the same conversations on a phone and the desktop, append `--desktop-history` to the personal host command. The paired account gains read and write access to the existing desktop library, including deletion. Only use this with your own trusted account.

```sh
node run.mjs /path/to/kepos 11434 ~/.config/ekza-kepos/device.json --desktop-history
```

This requires a checkout with `tools/qwen-runner/kepos/desktop.mjs` and an existing owner-only SQLite library. The host opens the desktop database in place. On macOS it lives under `~/Library/Application Support/QwenRunner/conversations`. The two interfaces share changes after commit. Reopen an already loaded conversation to see changes from another device. Removing the flag returns to the independent Ekza library. Neither operation merges or deletes older histories.

## Boundaries

* The Ekza login document is served independently of the landing site's analytics. A dedicated route under Hub's existing cookie path forwards only session, login and logout actions to the account backend. Only the two Ekza landing origins may request login or logout. The Kepos origin may read its display name, enumerate its own devices and request a ticket. The server matches the verified profile UUID. Neither email nor a browser-supplied user ID is an authorization key.
* The gateway and UI delivery are trusted for identity and key distribution. This is not an independently verified peer-to-peer link. The service sees connection times, identities, public keys, packet lengths and machine metadata. It routes chat payloads as opaque frames. [TweetNaCl box](https://github.com/dchest/tweetnacl-js) uses a fresh browser key per visit, a registered host key, a random nonce per packet and checked session, direction and order. The service never receives either private key. The host can read the entire conversation.
* The user session stays in the account backend's HTTP-only cookies. A 30-second single-use ticket binds the browser connection to an origin, a browser key and one connected worker. The browser refreshes authorization every minute. A missing renewal expires after 150 seconds plus the cleanup interval. Leaving the editor closes its channel. Signing out via Ekza drops matching sessions. Never log cookies, credentials, tickets, frame contents or chat URLs.
* The host dials out over WSS and accepts only known Kepos chat actions. A process-local credential guards a random loopback port. No cloud requests can set a URL, launch models, release VRAM or create guest links. A failed connection never falls back to another computer.

## Operator installation

Machine enrollment is currently operator-managed. Build from the Ekza Space core checkout with dependencies installed, plus a trusted checkout of Kepos 0.66.0 or later with `make kepos-build` completed. Use Node.js 22.13+.

```sh
cd scripts/gpu/relay
npm ci
npm test
node build.mjs /path/to/vibe-reactor-console /path/to/output
```

Generate each machine identity **on the GPU computer**. Keep the newly created owner-only file on that machine. The registration record on stdout contains a verifier and a public key.

```sh
umask 077
mkdir -p ~/.config/ekza-kepos
node /path/to/output/provision.cjs ~/.config/ekza-kepos/device.json "My GPU"
```

After confirming ownership, add the registration record with an additional `owner` field containing the immutable, verified Ekza profile UUID to the relay's private JSON array at `/data/devices.json`. Use a unique identity per computer. Never check this configuration into source control. Restart the relay to apply changes. To revoke access remove the record and restart. Re-enroll with fresh keys after a loss.

Run `server.cjs` as an unprivileged user with the generated `public` directory mounted at `/app/public`. Bind port 8791 only to the internal reverse proxy network. Route HTTPS on kepos.ekza.io to its `/kepos/` prefix without forwarding cookies, and route only the Hub path `/api/studio/ekza/` unchanged with WebSocket upgrades and a proxy-controlled X-Real-IP. Preserve the request Origin. Keep access logging off. Disable caching for account requests and configure certificate renewal. The broker owns only ephemeral connections. Use one process until connection routing is shared.

Run the account host instead of the Tailscale host, specifying the local Ollama port. Stopping this process takes the computer offline.

```sh
node /path/to/output/run.mjs /path/to/vibe-reactor-console 11434 ~/.config/ekza-kepos/device.json
```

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

Give only the registration record to the operator. Keep the device file private. After enrollment the usual run command loads the model choice from the device file. The education worker still requires the original Q4_K_M build.
