# ekza core

Ekza Core is the web client foundation for building social 3D worlds: React, Vite, React Three Fiber, Rapier physics, Socket.IO realtime presence, Solana wallet/profile integration, and NFT-driven avatar models. The current app is a client runtime for spaces, cosmos navigation, cube world selection, chat, and multiplayer movement.

<img src="https://ipfs.io/ipfs/Qmb64btGXcLwaW6kLJgxQYLJRV6VDsdYTcP1pys3GxsGwT" width="800">

## Architecture

- `src/components/ekza.tsx` is the app shell. It composes scenes, navigation, mobile controls, and chat UI.
- `src/features/profile/useUserProfile.ts` loads the Solana profile and resolves the selected NFT avatar model.
- `src/features/realtime/useRealtimeSession.ts` owns the Socket.IO connection, room membership, remote clients, and movement events.
- `src/features/chat/useWorldChat.ts` normalizes chat payloads and manages chat logs plus in-world bubbles.
- `src/features/scenes/sceneConfig.ts` centralizes scene constants, keyboard mapping, and performance budgets.
- `src/features/world-builder/` is a demo micro-app for local room customization, primitive asset placement, and future smart-contract-backed world state.
- `src/assets/avatarAssets.ts` centralizes IPFS, Arweave, HTTP, and NFT avatar model URL resolution.
- `sdk/` contains the Anchor client wrapper for the Solana user profile program.

## Configure

```bash
npm install
npm run dev
```

Useful scripts:

```bash
npm run ts:check
npm run build
npm run preview
```

Environment variables:

- `VITE_SOCKET_URL` - optional Socket.IO server URL. Defaults to the Vite proxy in development and `https://wss.ekza.io` in production.
- `VITE_SOLANA_NETWORK` - `devnet`, `testnet`, or `mainnet-beta`. Defaults to `devnet`.
- `VITE_SOLANA_RPC_URL` - optional custom Solana RPC endpoint. Overrides `VITE_SOLANA_NETWORK`.
- `VITE_IPFS_GATEWAY` - base URL for IPFS assets. Defaults to `https://ekza.mypinata.cloud/ipfs/`.
- `VITE_GRASS_INSTANCES` - desktop grass instance budget. Defaults to `50000`.
- `VITE_LOW_END_GRASS_INSTANCES` - mobile/low-end grass instance budget. Defaults to `12000`.

## Realtime Protocol

Socket event names and payload shapes live in `src/realtime/protocol.ts`. The client currently emits user data, chat messages, movement updates, and `join-space` / `leave-space` events. The server should treat `spaceId` as the room boundary so multiple worlds can scale independently.

## Room Builder Demo

The space scene includes a `Room Builder` panel backed by `localStorage` per room id. It can switch demo environments, add primitive 3D assets (`sphere`, `cube`, `torus`, `cone`), select objects in-world, move them with transform controls, and persist position, rotation, and scale. This is intentionally isolated as a micro-app so future world programs can replace `localStorage` with smart-contract or server persistence without coupling editor state to the core scene runtime.

## Engine Roadmap

- Replace the room builder demo storage with smart-contract-backed world state and permissions.
- Add an asset manager around `src/assets/avatarAssets.ts` for `useGLTF.preload`, shared model cache, LOD, and memory limits.
- Split rendering, input, networking, and simulation into explicit engine services so scenes can be composed like worlds/modules.
- Make the realtime server authoritative for game-like worlds that need anti-cheat, collision validation, or deterministic simulation.
- Add quality tiers for mobile/low-end GPUs beyond grass count: particles, shadows, model complexity, and physics collider detail.
- Keep `npm run ts:check` and `npm run build` passing before merging architectural changes.

Read more about [ekza project](https://ekza.io) and join the community on [Discord](https://discord.gg/uqZkxw8M).
