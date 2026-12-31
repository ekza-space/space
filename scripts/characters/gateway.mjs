import { createHash, randomBytes } from "node:crypto";

const random = () => randomBytes(32).toString("hex");
const error = (status, message) => Object.assign(new Error(message), { status });
const prefix = "/api/characters";
const workerPaths = new Set(["/worker/poll", "/worker/result"]);

async function parse(req) {
  if (req.method !== "POST" || req.headers["content-type"]?.split(";")[0] !== "application/json") {
    throw error(415, "Send a JSON POST request.");
  }
  let length = 0;
  const chunks = [];
  for await (const chunk of req) {
    length += chunk.length;
    if (length > 16384) throw error(413, "Request too large.");
    chunks.push(chunk);
  }
  try {
    const body = JSON.parse(Buffer.concat(chunks).toString());
    if (body && typeof body === "object" && !Array.isArray(body)) return body;
  } catch {
    /* Uniform error for malformed bodies. */
  }
  throw error(400, "Invalid JSON request.");
}

// A positive reading means the selected model occupies GPU memory on this
// host. It cannot tell us how many cards it uses or how other hosts run it.
async function metrics(nodes, ollamaFetch) {
  const snapshot = {
    nodes: nodes.length,
    gpu: 0,
    officialGpu: 0,
    busy: nodes.filter((node) => node.busy).length,
    waiting: 0,
    cooling: 0,
    unreported: nodes.length,
  };
  const local = nodes.find((node) => node.id === "local-operator");
  if (!local) return snapshot;
  try {
    const response = await ollamaFetch("http://127.0.0.1:11434/api/ps", {
      redirect: "error",
      signal: AbortSignal.timeout(800),
    });
    if (!response.ok) return snapshot;
    const { models } = await response.json();
    if (!Array.isArray(models)) return snapshot;
    const loaded = models.find((row) => (row?.model ?? row?.name) === local.model);
    if (Number.isSafeInteger(loaded?.size_vram) && loaded.size_vram >= 0) {
      snapshot.unreported -= 1;
      snapshot.gpu = loaded.size_vram > 0 ? 1 : 0;
    }
  } catch {
    // Unavailable, timed out or malformed is unknown, not evidence of CPU use.
  }
  return snapshot;
}

// Local pilot only. Never accept a player or operator identity in the body.
// The random session stays in an HttpOnly cookie. A public participant ID
// (also recorded on receipts) is not sufficient to authenticate that session.
export function createGateway({ studio, pool, origin, roomsEnabled, guide, residents, ollamaFetch = fetch }) {
  const keys = new Map();
  const cookie = "ekza_characters_" + new URL(origin).port;
  const recent = new Map();
  function pair(id) {
    const key = random();
    if (keys.has(id)) pool.disconnect(id);
    keys.set(id, key);
    return key;
  }

  async function handle(req, res, worker) {
    if (
      req.headers.host !== new URL(origin).host ||
      (!worker && req.headers.origin !== origin) ||
      (worker && req.headers.origin)
    ) {
      throw error(403, "Use the local studio address.");
    }
    const body = await parse(req);
    if (worker) {
      const match = [...keys].find(([, key]) => req.headers.authorization === "Bearer " + key);
      if (!match) throw error(401, "Pair this operator with the studio.");
      return pool.handle(req.url, { ...body, nodeId: match[0] });
    }
    const path = req.url.slice(prefix.length);
    if (path === "/metrics") return metrics(pool.nodes(), ollamaFetch);
    const resident = path.startsWith("/resident/");
    if (resident && (!residents || !roomsEnabled)) throw error(404, "Workshop offline.");
    // Public avatar polling has no identity or model access. Avoid overwriting
    // a first-time visitor's session when their first chat opens concurrently.
    if (path === "/resident/list" || path === "/resident/world") return residents.handle(null, path, body);
    const askingGuide = path.startsWith("/guide/");
    if (askingGuide && (!guide || !roomsEnabled)) throw error(404, "Hall guide is offline.");
    const token = (req.headers.cookie ?? "")
      .split(/;\s*/)
      .find((x) => x.startsWith(cookie + "="))
      ?.slice(cookie.length + 1);
    let session = token;
    if (!session || !/^[a-f0-9]{64}$/.test(session)) {
      if (!askingGuide && !["/state", "/resident/state", "/resident/history"].includes(path)) {
        throw error(401, "Open the studio first.");
      }
      session = random();
      res.setHeader(
        "Set-Cookie",
        cookie + "=" + session + "; HttpOnly; SameSite=Strict; Path=/api/characters; Max-Age=2592000"
      );
    }
    const user = createHash("sha256").update(askingGuide ? "hall:" + session : session).digest("hex");
    if (path === "/state") {
      const state = await studio.handle(user, path, body);
      return { ...state, paired: keys.has(user), roomsEnabled };
    }
    const now = Date.now();
    for (const [id, limit] of recent) if (limit.until <= now) recent.delete(id);
    const limit = recent.get(user) ?? { until: now + 60_000, count: 0 };
    recent.set(user, limit);
    if (++limit.count > 40) throw error(429, "Take a short break, then try again.");
    if (askingGuide) return guide.handle(user, path, body);
    if (path === "/pair") return { key: pair(user) };
    if (path === "/unpair") {
      pool.disconnect(user);
      keys.delete(user);
      return { paired: false };
    }
    if (resident) return residents.handle(user, path, body);
    return studio.handle(user, path, body);
  }

  function middleware(req, res, next) {
    const worker = workerPaths.has(req.url);
    if (!worker && !req.url?.startsWith(prefix + "/")) return next();
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("X-Content-Type-Options", "nosniff");
    handle(req, res, worker)
      .then((data) => res.end(JSON.stringify(data)))
      .catch((cause) => {
        res.statusCode = cause.status || 500;
        res.end(JSON.stringify({ error: cause.status ? cause.message : "The studio is unavailable." }));
      });
  }
  return { pair, middleware };
}
