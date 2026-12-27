# Public lessons

For individual questions and volunteer GPU sessions, see [Ekza Education](education.md).

Open Agora from the Portal Hall or at `/space/1#agora`. Walk with WASD, hold Shift to run, drag to look around. Press E or select the Oracle to open the discussion. Math and piano have an AI button in their room controls. Prepared examples run locally and never enter the public conversation.

## Run a teacher

Use Node 22 on the inference machine. Install the core dependencies first. The worker initiates a WebSocket connection to the Ekza server. Keep Ollama or another local inference service on loopback. It needs no public port.

1. Copy [example.json](../scripts/teachers/example.json) to `~/.config/ekza-teachers/settings.json`. Set the exact model ID shown by your installation. The example name is a placeholder. Each of `agora`, `math` and `piano` overrides the defaults independently. Use `focus` to narrow a subject, for example to quadratic equations. Restart the worker after edits.
2. On a new deployment, provision an independent random 32-byte secret encoded as hex per subject. Supply matching private files at `DATA_DIR/teachers/<topic>.key` on the Rust server and beside the settings file on the worker. Use mode 600 with the correct service owner, outside static roots. Restart the server after provisioning or rotating secrets. Without a configured secret the subject has no host.
3. Test the model privately, then start the room. Keep the process running for the duration of the lesson.

```sh
node scripts/teachers/worker.mjs agora ~/.config/ekza-teachers/settings.json --test
node scripts/teachers/worker.mjs agora
```

Choose **I’m the host** inside the discussion and enter the current one-time code from the terminal. It expires in five minutes. Keep it off screen shares. Only the paired browser can ask or clear. Closing the panel preserves the role. Leaving as host, disconnecting or stopping the worker cancels a pending question and revokes access.

## Inference and privacy

For a rented endpoint use a per-topic override such as the following in settings. Supply the actual token via the named environment variable on the worker.

```json
{
  "math": {
    "provider": "openai",
    "baseURL": "https://provider.example/v1",
    "model": "your-deployment-id",
    "apiKeyEnv": "MATH_PROVIDER_KEY",
    "focus": "Quadratic equations and the discriminant"
  }
}
```

The OpenAI-compatible provider needs Chat Completions. Ollama uses the server root without /api. HTTPS is required outside loopback. A remote provider receives lesson content, including up to three prior exchanges. Its own retention and charges apply. The private test bypasses Ekza but still calls the selected model. A full turn can require three calls for classification, generation and review. Topic checks are probabilistic. Verify explanations before relying on them.

## Transport and scale

Each /teacher/{agora,math,piano} Socket.IO namespace has a single worker, one presenter, one outstanding generation and a room-wide audience. A dedicated worker can run on a different GPU per subject. A speculative draft stays in the presenter browser. Submitted questions travel through the relay to the worker. Successful question and answer pairs are published together. Everyone in the namespace, including later visitors, can read the last 12 pairs until cleared or the relay process restarts. Worker disconnect alone does not clear public history. Clear before changing providers if prior turns should stay out of new requests.

Stage ownership, pending IDs, revisions and history reside in a single relay process. Keep a single owner per namespace. Before scaling the relay horizontally, route each subject to one owner or use shared state, atomic leases and cross-node fanout. Sticky sessions per viewer alone cannot synchronize a class. A new subject needs a server namespace, private key, worker policy, client topic, translated examples and a room entry point.

Run `node scripts/smoke-teachers.mjs` with the sibling Rust debug binary to exercise both inference protocols against a fixture, role restrictions, cancellation by disconnect, topic separation and public readback. Run `node scripts/smoke-portal-hall.mjs` with WebKit for the map and physical walk-through.
