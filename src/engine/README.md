# Ekza engine boundary

`src/engine` is the reusable web-world runtime being extracted from the Space client.
It owns device-neutral input, the R3F/Rapier viewport, player simulation,
world-space avatar sizing policy and portable runtime contracts.

Dependency direction is deliberate:

```text
Space app (routing, Solana, Socket.IO, chat, editor)
  -> engine (input, simulation, viewport)
     -> Three / R3F / Rapier
```

Engine modules must not import `chain`, `features/realtime`, React Router,
wallet adapters, room persistence or Space UI. Host adapters translate engine
events such as `PlayerPose` into application protocols.

The existing `@ekza/avatar-renderer` remains a separate leaf package. It owns
GLB/VRM loading and presentation; the engine may compose it through a host
character component but does not resolve NFT ownership or metadata.

Avatar sizing deliberately has two layers: the engine resolves an effective
world height (`baseHeight × avatarHeightScale × instanceScale`), then the
renderer measures pristine model bounds and applies the absolute geometry
scale. Model-owned scale is stable metadata; instance scale is temporary.

This boundary stays internal until `/demo` and `/space/:id` both run through it
and its contracts have tests. Only then should it move to `@ekza/world-runtime`.
