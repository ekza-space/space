import { WebSocketServer } from "ws";
import { randomBytes, createHash } from "node:crypto";
import { createServer } from "node:http";

export const prefix = "/api/studio/ekza/";
const accounts = new Set(["https://ekza.io", "https://www.ekza.io"]);
const clients = new Set([...accounts, "https://kepos.ekza.io"]);
const random = () => randomBytes(24).toString("hex");
export const digest = (value) => createHash("sha256").update(value).digest("hex");
const limit = 7 * 1024 * 1024;

// Keep credentials in the existing account backend. Never pass authorization
// headers, cookies, or any of the account response to a machine.
export async function account(req, res, action, body) {
  const login = action === "login",
    logout = action === "logout";
  const headers = { origin: "https://hub.ekza.io", "content-type": "application/json" };
  if (!login) headers.cookie = req.headers.cookie || "";
  const response = await fetch("https://hub.ekza.io/api/studio/" + (login ? "sessions" : "session"), {
    method: login ? "POST" : logout ? "DELETE" : "GET",
    headers,
    body: login ? JSON.stringify({ email: body.email, password: body.password }) : undefined,
    signal: AbortSignal.timeout(13000),
    redirect: "error",
  });
  const cookies = response.headers.getSetCookie();
  if (cookies.length) res.setHeader("Set-Cookie", cookies);
  if (!response.ok) throw Object.assign(Error(), { status: response.status === 429 ? 429 : 401 });
  if (logout) return;
  const { user } = await response.json();
  if (!user?.id || !user.username) throw Error("Unavailable account");
  return { id: user.id, username: user.username };
}

export function relay({ devices, identity = account, staticFiles }) {
  const hosts = new Map(),
    tickets = new Map(),
    rooms = new Map();
  const browsers = new WebSocketServer({ noServer: true, maxPayload: limit, perMessageDeflate: false });
  const limits = new Map();
  const server = createServer(async (req, res) => {
    const origin = req.headers.origin;
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    const send = (status, value = {}) => {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(value));
    };
    try {
      if (req.url.startsWith("/kepos/") && staticFiles) return staticFiles(req, res);
      if (!clients.has(origin) || !req.url.startsWith(prefix)) return send(403);
      const action = req.url.slice(prefix.length);
      if (
        !["me", "devices", "ticket", "login", "logout"].includes(action) ||
        (["login", "logout"].includes(action) && !accounts.has(origin))
      )
        return send(403);
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Access-Control-Allow-Credentials", "true");
      res.setHeader("Vary", "Origin");
      res.setHeader("Access-Control-Allow-Methods", "POST");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type");
      if (req.method === "OPTIONS") return send(204);
      if (req.method !== "POST" || req.headers["content-type"] !== "application/json") return send(403);
      const key =
        (req.headers["x-real-ip"] || req.socket.remoteAddress) + (action === "login" ? ":login" : "");
      const rate = limits.get(key) || 0;
      if (rate >= (action === "login" ? 8 : 160)) return send(429);
      limits.set(key, rate + 1);
      let raw = "";
      for await (const part of req) {
        raw += part.toString();
        if (raw.length > 4096) return send(413);
      }
      const body = JSON.parse(raw);
      if (
        action === "login" &&
        (typeof body.email !== "string" ||
          typeof body.password !== "string" ||
          body.password.length > 256 ||
          body.email.length > 254)
      )
        return send(400);
      const user = await identity(req, res, action, body);
      if (action === "logout") {
        const fingerprint = digest(req.headers.cookie || "");
        for (const [id, room] of rooms) if (room.fingerprint === fingerprint) drop(id);
        for (const [key, t] of tickets) if (t.fingerprint === fingerprint) tickets.delete(key);
        return send(200);
      }
      if (!user?.id) return send(401);
      if (action === "ticket") {
        const device = devices.find((d) => d.owner === user.id && d.id === body.id);
        if (!device || !hosts.has(device.id)) return send(404);
        if (!/^[a-f0-9]{64}$/.test(body.key) || tickets.size > 1000) return send(400);
        const ticket = random();
        tickets.set(ticket, {
          origin,
          host: hosts.get(device.id),
          key: body.key,
          expires: Date.now() + 30000,
          fingerprint: digest(req.headers.cookie || ""),
        });
        return send(200, { ticket });
      }
      send(200, {
        username: user.username,
        devices:
          action === "devices"
            ? devices
                .filter((d) => d.owner === user.id)
                .map(({ id, label, model }) => ({ id, label, model, online: hosts.has(id) }))
            : undefined,
      });
    } catch (error) {
      send(error.status || 503);
    }
  });
  function drop(id) {
    const room = rooms.get(id);
    if (!room) return;
    rooms.delete(id);
    room.browser.close(1000);
    if (room.host.readyState === 1) room.host.send(JSON.stringify({ end: id }));
  }
  function forward(target, data) {
    if (target.readyState !== 1 || target.bufferedAmount > limit) throw Error("Busy");
    target.send(data);
  }
  server.on("upgrade", (req, socket, head) => {
    if (
      req.url !== prefix + "socket" ||
      (req.headers.origin && !clients.has(req.headers.origin)) ||
      browsers.clients.size >= 128
    )
      return socket.destroy();
    browsers.handleUpgrade(req, socket, head, (ws) => {
      let device, id;
      const timer = setTimeout(() => ws.terminate(), 8000);
      ws.alive = true;
      ws.on("pong", () => (ws.alive = true));
      ws.on("error", () => ws.terminate());
      ws.on("close", () => {
        clearTimeout(timer);
        if (id) drop(id);
        if (device && hosts.get(device.id) === ws) {
          hosts.delete(device.id);
          for (const [key, r] of rooms) if (r.host === ws) drop(key);
        }
      });
      ws.on("message", (data, binary) => {
        try {
          if (binary) {
            if (device) {
              const key = data.subarray(0, 48).toString();
              const r = rooms.get(key);
              if (r?.host === ws) forward(r.browser, data.subarray(48));
            } else if (id && rooms.has(id))
              forward(rooms.get(id).host, Buffer.concat([Buffer.from(id), data]));
            else throw Error();
            return;
          }
          if (data.length > 512 || device) throw Error();
          const input = JSON.parse(data);
          if (!req.headers.origin) {
            const entry = devices.find((d) => d.secretHash === digest(input.secret));
            if (!entry || hosts.has(entry.id)) throw Error();
            device = entry;
            hosts.set(entry.id, ws);
            clearTimeout(timer);
            return ws.send(JSON.stringify({ ready: true }));
          }
          const t = tickets.get(input.ticket);
          tickets.delete(input.ticket);
          if (!t || t.expires <= Date.now() || t.origin !== req.headers.origin || t.host.readyState !== 1)
            throw Error();
          if (id) {
            const r = rooms.get(id);
            if (!r || r.host !== t.host || t.key !== r.key) throw Error();
            r.expires = Date.now() + 150000;
            r.fingerprint = t.fingerprint;
            return;
          }
          const entry = devices.find((d) => hosts.get(d.id) === t.host);
          if (!entry || [...rooms.values()].filter((r) => r.host === t.host).length >= 8) throw Error();
          id = random();
          clearTimeout(timer);
          rooms.set(id, { ...t, browser: ws, expires: Date.now() + 150000 });
          t.host.send(JSON.stringify({ open: id, key: t.key }));
          ws.send(JSON.stringify({ id, key: entry.publicKey }));
        } catch {
          ws.terminate();
        }
      });
    });
  });
  let last = Date.now();
  const timer = setInterval(() => {
    if (Date.now() - last >= 60000) {
      limits.clear();
      last = Date.now();
    }
    for (const [id, t] of tickets) if (t.expires < Date.now()) tickets.delete(id);
    for (const [id, r] of rooms) if (r.expires < Date.now()) drop(id);
    for (const ws of browsers.clients) {
      if (!ws.alive) ws.terminate();
      else {
        ws.alive = false;
        ws.ping();
      }
    }
  }, 20000);
  timer.unref();
  server.on("close", () => clearInterval(timer));
  return server;
}
