import { localWhisper } from "./voice.mjs";
import { temporary, forwardReply } from "./guest.mjs";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import {
  closeSync,
  constants,
  lstatSync,
  mkdirSync,
  openSync,
  readFileSync,
  readSync,
  realpathSync,
} from "node:fs";
import { resolve, join } from "node:path";
import { homedir } from "node:os";
import { pathToFileURL } from "node:url";
import { privateGpu } from "../local.mjs";
import { sharedGpu } from "../capacity.mjs";
import { channel } from "./channel.mjs";

const paths = new Set([
  "/theme",
  "/tree/import",
  "/tree/export",
  "/read",
  "/branch",
  "/note",
  "/rename",
  "/delete",
  "/directions",
  "/memory",
  "/graph",
  "/search",
  "/sessions",
  "/projects",
  "/catalog",
  "/list",
  "/ideas",
  "/reflect",
  "/title",
  "/temporary",
  "/send",
]);
export function connect({
  url,
  secret,
  keys,
  token,
  origin,
  endpoint,
  guestEndpoint,
  closed,
  ready,
  whisper,
  model,
  ownerOnly = false,
}) {
  const socket = new WebSocket(url);
  socket.binaryType = "arraybuffer";
  const peers = new Map();
  const cancel = (id) => {
    for (const job of peers.get(id)?.jobs.values() || []) job.abort();
    peers.delete(id);
  };
  socket.onopen = () => socket.send(JSON.stringify({ secret, protocol: 2 }));
  socket.onclose = (event) => {
    for (const id of peers.keys()) cancel(id);
    closed(event.code);
  };
  socket.onerror = () => socket.close();
  socket.onmessage = (event) => {
    try {
      if (typeof event.data === "string") {
        const data = JSON.parse(event.data);
        if (data.ready) return ready();
        if (data.end) return cancel(data.end);
        if (!/^[a-f0-9]{48}$/.test(data.open) || peers.size >= 8) throw Error();
        if (data.role !== "owner" && data.role !== "guest") throw Error();
        return peers.set(data.open, {
          guest: data.role === "guest",
          jobs: new Map(),
          box: channel(keys, data.key, data.open, true),
        });
      }
      const frame = Buffer.from(event.data);
      const id = frame.subarray(0, 48).toString();
      const peer = peers.get(id);
      if (!peer) return;
      let request;
      try {
        request = peer.box.open(new Uint8Array(frame.subarray(48)));
      } catch {
        return cancel(id);
      }
      if (!request || typeof request !== "object") return cancel(id);
      const { seq, path, body, stop } = request;
      if (!Number.isSafeInteger(seq)) return cancel(id);
      if (stop) return peer.jobs.get(seq)?.abort();
      const send = (data) => {
        if (!peers.has(id) || socket.readyState !== 1) return;
        if (socket.bufferedAmount > 7 * 1024 * 1024) throw Error();
        socket.send(Buffer.concat([Buffer.from(id), peer.box.seal({ seq, ...data })]));
      };
      const voice = path === "/voice" || path === "/voice/status";
      if (peer.guest && (ownerOnly || voice)) return send({ error: 403 });
      if ((!voice && !paths.has(path)) || typeof body !== "string" || peer.jobs.has(seq))
        return send({ error: 403 });
      const payload = peer.guest ? path === "/temporary" && temporary(body, model) : body;
      if (peer.guest && (!payload || peer.jobs.size)) return send({ error: 403 });
      if (peer.jobs.size >= 12) return send({ error: 429 });
      const job = new AbortController();
      peer.jobs.set(seq, job);
      void (async () => {
        if (voice) {
          const result =
            path === "/voice/status"
              ? { status: 200, available: !!whisper }
              : whisper
                ? await whisper(payload, job.signal)
                : { status: 503 };
          if (job.signal.aborted) return;
          send({ status: result.status });
          send({ text: JSON.stringify(result) });
          send({ done: true });
          return;
        }
        const target = peer.guest && guestEndpoint ? await guestEndpoint() : endpoint;
        const response = await fetch(target + path, {
          method: "POST",
          redirect: "error",
          signal: AbortSignal.any([job.signal, AbortSignal.timeout(315000)]),
          headers: { origin, "content-type": "application/json", "x-session": token },
          body: payload,
        });
        await forwardReply(response, job, send, peer.guest);
      })()
        .catch(() => {
          if (!job.signal.aborted)
            try {
              send({ error: 502 });
            } catch {
              socket.close();
            }
        })
        .finally(() => peer.jobs.delete(seq));
    } catch {
      socket.close();
    }
  };
  return socket;
}

function guard(path) {
  const f = lstatSync(path);
  if (f.isSymbolicLink() || (process.platform !== "win32" && (f.uid !== process.getuid() || f.mode & 0o077)))
    throw Error("Use owner-only files.");
  return f;
}

// Match Kepos owner::local_profile. Only the local launcher may opt in.
// Never create a desktop library or accept a path from the relay.
export function historyDirectory(
  { deviceId, historyOption } = {},
  home = homedir(),
  platform = process.platform,
) {
  const base = join(home, ".local/share/ekza-kepos");
  if (deviceId !== undefined) {
    if (historyOption !== undefined || typeof deviceId !== "string" || !/^[a-f0-9]{32}$/.test(deviceId))
      throw Error("Invalid device history.");
    return join(base, "history-" + deviceId);
  }
  if (historyOption === undefined) return join(base, "history");
  if (historyOption !== "--desktop-history") throw Error("Unknown history option.");
  if (!["darwin", "linux"].includes(platform)) throw Error("Desktop history requires macOS or Linux.");
  const legacy = "Library/Application Support/QwenRunner/conversations";
  const profile =
    platform === "linux" && !lstatSync(join(home, legacy), { throwIfNoEntry: false })
      ? ".local/share/kepos/conversations"
      : legacy;
  const dir = join(home, profile);
  const db = join(dir, "kepos.sqlite");
  const invalid = "Expected an existing, private Kepos desktop library.";
  if (!guard(dir).isDirectory() || realpathSync(dir) !== join(realpathSync(home), profile))
    throw Error(invalid);
  const file = guard(db);
  if (!file.isFile() || file.nlink !== 1 || !file.size) throw Error(invalid);
  const fd = openSync(db, constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    const header = Buffer.alloc(16);
    if (readSync(fd, header) !== header.length || header.toString() !== "SQLite format 3\0")
      throw Error(invalid);
  } finally {
    closeSync(fd);
  }
  return dir;
}

export async function online(root, port, configFile, { bundled, historyOption } = {}) {
  process.umask(0o077);
  guard(configFile);
  const { secret, key, model, id } = JSON.parse(readFileSync(configFile, "utf8"));
  if (bundled && id === undefined) throw Error("Missing device ID.");
  const history = historyDirectory({ deviceId: id, historyOption });
  if (!/^[a-f0-9]{64}$/.test(key) || !/^[a-f0-9]{64}$/.test(secret)) throw Error("Bad device config");
  const keys = { secretKey: new Uint8Array(Buffer.from(key, "hex")) };
  const ekzaServer =
    bundled ?? (await import(pathToFileURL(resolve(root, "tools/qwen-runner/kepos/ekza.mjs")))).ekzaServer;
  const gpu = privateGpu({ port: Number(port), model });
  await gpu.check();
  const dir = join(homedir(), ".local/share/ekza-kepos");
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  guard(dir);
  const token = randomBytes(32).toString("hex");
  const origin = "http://127.0.0.1";
  const authenticated = (req) => req.headers["x-session"] === token;
  const apps = new Set();
  async function listen(directory, adapter, guest = false) {
    const app = ekzaServer(directory, adapter, {
      restricted: true,
      origin,
      authenticated,
      accepts: (req) => authenticated(req) && (!guest || req.url === "/temporary"),
      pair: () => ({ status: 403 }),
    });
    apps.add(app);
    app.server.listen(0, "127.0.0.1");
    await once(app.server, "listening");
    return origin + ":" + app.server.address().port;
  }
  const endpoint = await listen(history, gpu);
  // Kepos delegates inference through a native child. Bind each role to
  // its own adapter before crossing that boundary. No browser option or
  // concurrent request can promote a guest to the owner's priority.
  let guest;
  const guestEndpoint =
    sharedGpu() && !historyOption
      ? () =>
          (guest ??= listen(
            join(dir, "guest-" + (id ?? "manual")),
            privateGpu({ port: Number(port), model, guest: true }),
            true,
          ))
      : undefined;
  const whisper = localWhisper(dir);
  let socket,
    timer,
    stopped = false,
    delay = 1500;
  function start() {
    socket = connect({
      url: "wss://hub.ekza.io/api/studio/ekza/socket",
      keys,
      secret,
      whisper,
      model: gpu.model,
      ownerOnly: historyOption === "--desktop-history",
      origin,
      endpoint,
      guestEndpoint,
      token,
      ready: () => {
        delay = 1500;
        console.log("Ekza personal GPU online");
      },
      closed: (code) => {
        if (code === 4003) {
          console.error("Устройство отключено владельцем.");
          return stop();
        }
        if (!stopped) {
          timer = setTimeout(start, delay);
          delay = Math.min(30000, delay * 2);
        }
      },
    });
  }
  function stop() {
    stopped = true;
    clearTimeout(timer);
    socket.close();
    for (const app of apps) {
      app.stop();
      app.server.close();
      app.server.closeAllConnections();
    }
  }
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
  start();
}
