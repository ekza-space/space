// Disposable Registry fixture bound to loopback. The server still runs its real
// session validation and shares the socket identity across namespaces.
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import { withRoomServer } from "./room-server.mjs";

export async function withAccounts(run, options = {}) {
  const tokens = new Map();
  const registry = createServer((req, res) => {
    const session = tokens.get(req.headers.authorization);
    if (req.url !== "/v1/account/session" || !session) {
      res.writeHead(401);
      res.end();
      return;
    }
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify(session));
  });
  registry.listen(0, "127.0.0.1");
  await once(registry, "listening");
  const accounts = new Map();
  async function login(socket, username) {
    if (!accounts.has(username)) accounts.set(username, randomUUID());
    const token = randomUUID();
    tokens.set("Bearer " + token, {
      projectId: "ekza-space",
      account: { id: accounts.get(username), username },
      expiresAt: "2099-01-01T00:00:00Z",
    });
    const reply = await socket.timeout(5000).emitWithAck("ekza request", { op: "session", token });
    if (!reply?.ok) throw Error("Session rejected: " + reply?.status);
  }
  try {
    await withRoomServer((ctx) => run({ ...ctx, login }), { ...options, registryPort: registry.address().port });
  } finally {
    registry.closeAllConnections();
    registry.close();
  }
}
