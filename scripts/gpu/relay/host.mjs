import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { lstatSync, readFileSync, mkdirSync } from "node:fs";
import { resolve, join } from "node:path";
import { homedir } from "node:os";
import { pathToFileURL } from "node:url";
import { privateGpu } from "../local.mjs";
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
export function connect({ url, secret, keys, token, origin, endpoint, closed, ready }) {
  const socket = new WebSocket(url);
  socket.binaryType = "arraybuffer";
  const peers = new Map();
  const cancel = (id) => {
    for (const job of peers.get(id)?.jobs.values() || []) job.abort();
    peers.delete(id);
  };
  socket.onopen = () => socket.send(JSON.stringify({ secret }));
  socket.onclose = () => {
    for (const id of peers.keys()) cancel(id);
    closed();
  };
  socket.onerror = () => socket.close();
  socket.onmessage = (event) => {
    try {
      if (typeof event.data === "string") {
        const data = JSON.parse(event.data);
        if (data.ready) return ready();
        if (data.end) return cancel(data.end);
        if (!/^[a-f0-9]{48}$/.test(data.open) || peers.size >= 8) throw Error();
        return peers.set(data.open, { jobs: new Map(), box: channel(keys, data.key, data.open, true) });
      }
      const frame = Buffer.from(event.data);
      const id = frame.subarray(0, 48).toString();
      const peer = peers.get(id);
      if (!peer) return;
      const request = peer.box.open(new Uint8Array(frame.subarray(48)));
      const { seq, path, body, stop } = request;
      if (!Number.isSafeInteger(seq)) throw Error();
      if (stop) return peer.jobs.get(seq)?.abort();
      const send = (data) => {
        if (!peers.has(id) || socket.readyState !== 1) return;
        if (socket.bufferedAmount > 7 * 1024 * 1024) throw Error();
        socket.send(Buffer.concat([Buffer.from(id), peer.box.seal({ seq, ...data })]));
      };
      if (!paths.has(path) || typeof body !== "string" || peer.jobs.has(seq)) return send({ error: 403 });
      if (peer.jobs.size >= 12) return send({ error: 429 });
      const job = new AbortController();
      peer.jobs.set(seq, job);
      void (async () => {
        const response = await fetch(endpoint + path, {
          method: "POST",
          redirect: "error",
          signal: AbortSignal.any([job.signal, AbortSignal.timeout(315000)]),
          headers: { origin, "content-type": "application/json", "x-session": token },
          body,
        });
        send({ status: response.status });
        for await (const text of response.body.pipeThrough(new TextDecoderStream())) {
          if (!job.signal.aborted) send({ text });
        }
        send({ done: true });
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
  if (f.isSymbolicLink() || f.uid !== process.getuid() || f.mode & 0o077)
    throw Error("Use owner-only files.");
  return f;
}

// Only the local launcher can choose the library. Never accept a path over the relay.
export async function historyDirectory(root, option, home = homedir()) {
  if (option === undefined) return join(home, ".local/share/ekza-kepos/history");
  if (option !== "--desktop-history") throw Error("Unknown history option.");
  const { dataDirectory } = await import(pathToFileURL(resolve(root, "tools/qwen-runner/kepos/desktop.mjs")));
  const dir = join(dataDirectory(home), "conversations");
  const file = guard(join(dir, "kepos.sqlite"));
  if (!guard(dir).isDirectory() || !file.isFile() || file.nlink !== 1 || !file.size)
    throw Error("Expected an existing, private Kepos desktop library.");
  return dir;
}

export async function online(root, port, configFile, historyOption) {
  process.umask(0o077);
  guard(configFile);
  const { secret, key, model } = JSON.parse(readFileSync(configFile, "utf8"));
  if (!/^[a-f0-9]{64}$/.test(key) || !/^[a-f0-9]{64}$/.test(secret)) throw Error("Bad device config");
  const keys = { secretKey: new Uint8Array(Buffer.from(key, "hex")) };
  const { ekzaServer } = await import(pathToFileURL(resolve(root, "tools/qwen-runner/kepos/ekza.mjs")));
  const gpu = privateGpu({ port: Number(port), model });
  await gpu.check();
  const dir = join(homedir(), ".local/share/ekza-kepos");
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  guard(dir);
  const token = randomBytes(32).toString("hex");
  const origin = "http://127.0.0.1";
  const authenticated = (req) => req.headers["x-session"] === token;
  const app = ekzaServer(await historyDirectory(root, historyOption), gpu, {
    restricted: true,
    origin,
    authenticated,
    accepts: authenticated,
    pair: () => ({ status: 403 }),
  });
  app.server.listen(0, "127.0.0.1");
  await once(app.server, "listening");
  const endpoint = origin + ":" + app.server.address().port;
  let socket,
    timer,
    stopped = false,
    delay = 1500;
  function start() {
    socket = connect({
      url: "wss://hub.ekza.io/api/studio/ekza/socket",
      keys,
      secret,
      origin,
      endpoint,
      token,
      ready: () => {
        delay = 1500;
        console.log("Ekza personal GPU online");
      },
      closed: () => {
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
    app.stop();
    app.server.close();
    app.server.closeAllConnections();
  }
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
  start();
}
