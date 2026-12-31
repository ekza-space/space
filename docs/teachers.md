# Public lessons

For individual questions and volunteer GPU sessions, see [Ekza Education](education.md).

Open Agora from the Portal Hall or at `/space/1#agora`. Walk with WASD, hold Shift to run, drag to look around. Press E or select the sculpture to open the discussion. Switch between first-person and avatar views with V or the camera button. Math and piano have an AI button in their room controls. Prepared examples run locally and never enter the public conversation.

The [Socrates scan by Rama](https://commons.wikimedia.org/wiki/File:Socrates-MAHG_19575-High-poly-001.stl) depicts MAHG 19575 in Geneva. Keep the optimized model and [attribution](../public/models/agora/CREDITS.txt) together in both builds. The adapted model is distributed under [CC BY-SA 3.0 France](https://creativecommons.org/licenses/by-sa/3.0/fr/).

## Run a teacher

Use Node 22 on the inference machine. Install the Space client dependencies first. The worker initiates a WebSocket connection to the Ekza server. Keep Ollama on loopback. It needs no public port.

1. Copy [example.json](../scripts/teachers/example.json) to `~/.config/ekza-teachers/settings.json`. Install the pinned build with `ollama pull gemma4:26b-a4b-it-q4_K_M`. Keep the model ID from the example. Each of `agora`, `math` and `piano` overrides the defaults independently. Use `focus` to narrow a subject, for example to quadratic equations. Restart the worker after edits.
2. On a new deployment, provision an independent random 32-byte secret encoded as hex per subject. Supply matching private files at `DATA_DIR/teachers/<topic>.key` on the Rust server and beside the settings file on the worker. Use mode 600 with the correct service owner, outside static roots. Restart the server after provisioning or rotating secrets. Without a configured secret the subject has no host.
3. Test the model privately, then start the room. Keep the process running for the duration of the lesson.

```sh
node scripts/teachers/worker.mjs agora ~/.config/ekza-teachers/settings.json --test
node scripts/teachers/worker.mjs agora
```

Choose **I’m the host** inside the discussion and enter the current one-time code from the terminal. It expires in five minutes. Keep it off screen shares. Only the paired browser can ask or clear. Closing the panel preserves the role. Leaving as host, disconnecting or stopping the worker cancels a pending question and revokes access.

## Inference and privacy

The connected stage requires the pinned local Ollama build and the private subject key. The OpenAI-compatible adapter is available for independent tests only. A second inference pass checks the proposed answer. Rejected exchanges are withheld from the public stage. An automated filter can still make mistakes.

## Transport and scale

Each /teacher/{agora,math,piano} Socket.IO namespace has a single worker, one presenter, one outstanding generation and a room-wide audience. A dedicated worker can run on a different GPU per subject. A speculative draft stays in the presenter browser. Submitted questions travel through the relay to the worker. Successful question and answer pairs are published together. Everyone in the namespace, including later visitors, can read the last 12 pairs until cleared or the relay process restarts. Worker disconnect alone does not clear public history. Clear before changing providers if prior turns should stay out of new requests.

Stage ownership, pending IDs, revisions and history reside in a single relay process. Keep a single owner per namespace. Before scaling the relay horizontally, route each subject to one owner or use shared state, atomic leases and cross-node fanout. Sticky sessions per viewer alone cannot synchronize a class. A new subject needs a server namespace, private key, worker policy, client topic, translated examples and a room entry point.

Run `node scripts/smoke-teachers.mjs` with the sibling Rust debug binary to exercise both inference protocols against a fixture, role restrictions, cancellation by disconnect, topic separation and public readback. Run `node scripts/smoke-portal-hall.mjs` with WebKit for the map and physical walk-through.
