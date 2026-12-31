import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import { DatabaseSync } from "node:sqlite";
import { addressedToGuide, stripAddress } from "../../src/features/chat/guideAddress.mjs";

const day = 86_400_000;
const token = () => randomBytes(32).toString("hex");
const reject = (status) => Object.assign(new Error("Guide unavailable."), { status });
export const retention = 30 * day;
const schema = `
  PRAGMA secure_delete = ON;
  PRAGMA busy_timeout = 500;
  CREATE TABLE IF NOT EXISTS turns(
    id INTEGER PRIMARY KEY AUTOINCREMENT, owner TEXT NOT NULL, visit TEXT NOT NULL,
    messageId TEXT NOT NULL UNIQUE, at INTEGER NOT NULL, lang TEXT NOT NULL,
    question TEXT NOT NULL, answer TEXT NOT NULL, topic TEXT NOT NULL, action TEXT,
    model TEXT, inputTokens INTEGER, outputTokens INTEGER, latencyMs INTEGER NOT NULL
  ) STRICT;
  CREATE INDEX IF NOT EXISTS recent_turns ON turns(owner, id DESC);
  CREATE INDEX IF NOT EXISTS expiry ON turns(at);
`;

// The public room sees a single question and answer. Only the same browser
// session may reopen its own transcript. Memory is limited to this visit.
export class HallGuide {
  #db;
  #tickets = new Map();
  #active = new Map();
  #clock;
  #brain;
  #timer;

  constructor({ filename, brain, clock = Date.now }) {
    this.#clock = clock;
    this.#brain = brain;
    this.#db = new DatabaseSync(filename);
    this.#db.exec(schema);
    this.#prune();
    this.#timer = setInterval(() => this.#prune(), 60_000).unref();
  }

  #prune() {
    const now = this.#clock();
    for (const [key, row] of this.#tickets) if (row.until <= now) this.#tickets.delete(key);
    this.#db.prepare("DELETE FROM turns WHERE at <= ?").run(now - retention);
  }

  handle(owner, path, body) {
    if (path === "/guide/ticket") {
      const { visit } = body;
      if (typeof visit !== "string" || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(visit))
        throw reject(400);
      if (this.#active.has(owner) || this.#tickets.size >= 256) throw reject(429);
      const ticket = token();
      this.#tickets.set(ticket, { owner, visit, until: this.#clock() + 15_000 });
      return { ticket };
    }
    if (path === "/guide/history") {
      const before = body.before ?? Number.MAX_SAFE_INTEGER;
      if (!Number.isSafeInteger(before) || before < 1) throw reject(400);
      const rows = this.#db
        .prepare(
          `
        SELECT id, at, question, answer, action FROM turns
        WHERE owner = ? AND id < ? AND at > ? ORDER BY id DESC LIMIT 21
      `
        )
        .all(owner, before, this.#clock() - retention);
      return { turns: rows.slice(0, 20).reverse(), more: rows.length > 20 };
    }
    if (path === "/guide/forget") {
      // Invalidate pending/active turns so a late callback cannot restore
      // the transcript after clearing it from a second tab.
      for (const [ticket, row] of this.#tickets) if (row.owner === owner) this.#tickets.delete(ticket);
      const active = this.#active.get(owner);
      if (active) active.cancelled = true;
      this.#db.prepare("DELETE FROM turns WHERE owner = ?").run(owner);
      return { cleared: true };
    }
    throw reject(404);
  }

  async reply({ ticket, message, messageId, lang }) {
    const row = this.#tickets.get(ticket);
    this.#tickets.delete(ticket);
    const at = this.#clock();
    if (!row || row.until <= at) throw reject(403);
    if (
      !["ru", "en", "zh"].includes(lang) ||
      typeof messageId !== "string" ||
      !/^[a-f0-9]{32}$/.test(messageId) ||
      typeof message !== "string" ||
      message.length > 220 ||
      !addressedToGuide(message) ||
      !stripAddress(message)
    )
      throw reject(400);
    const { owner, visit } = row;
    if (this.#active.has(owner) || this.#active.size >= 6) throw reject(429);
    this.#active.set(owner, row);
    try {
      const history = this.#db
        .prepare(
          `
        SELECT question, answer, topic FROM turns
        WHERE owner = ? AND visit = ? AND at > ? ORDER BY id DESC LIMIT 4
      `
        )
        .all(owner, visit, at - 15 * 60_000)
        .reverse();
      const result = await this.#brain({ message, lang, history });
      if (row.cancelled) throw reject(409);
      const { action, topic, model, inputTokens, outputTokens } = result;
      // Keep native completion counts in the existing operator report. A
      // private room callback may inspect the marker, never the checkpoint.
      const native = result.engine === "kepos";
      this.#db
        .prepare(
          `
        INSERT INTO turns(owner,visit,messageId,at,lang,question,answer,topic,action,
          model,inputTokens,outputTokens,latencyMs) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)
      `
        )
        .run(
          owner,
          visit,
          messageId,
          at,
          lang,
          message,
          result.message,
          native ? "kepos" : topic,
          action ?? null,
          model ?? null,
          inputTokens ?? null,
          outputTokens ?? null,
          Math.max(0, this.#clock() - at)
        );
      return { message: result.message, action, ...(native && { engine: "kepos" }) };
    } finally {
      this.#active.delete(owner);
    }
  }

  close() {
    clearInterval(this.#timer);
    this.#db.close();
  }
}

// The room process calls this private listener only after accepting the
// message. A browser cannot use an issued ticket to fabricate a room event.
export async function listenForRoom(guide, { port = 0, key = token(), browser } = {}) {
  if (!Number.isInteger(port) || port < 0 || port > 65535 || typeof key !== "string" || !/^[!-~]+$/.test(key))
    throw new Error("Invalid private guide listener configuration.");
  const server = createServer(async (req, res) => {
    res.setHeader("Content-Type", "application/json");
    const fromGateway =
      typeof browser === "function" &&
      ["/guide/ticket", "/guide/history", "/guide/forget", "/guide/worker"].includes(req.url);
    if (
      req.method !== "POST" ||
      (!fromGateway && req.url !== "/reply") ||
      req.headers.origin !== undefined ||
      req.headers.authorization !== "Bearer " + key
    )
      return res.writeHead(403).end();
    try {
      const limit = req.url === "/guide/worker" ? 20 * 1024 : 4096;
      let raw = "";
      req.setEncoding("utf8");
      for await (const chunk of req) {
        raw += chunk;
        if (Buffer.byteLength(raw) > limit) return res.writeHead(413).end();
      }
      let payload;
      try {
        payload = JSON.parse(raw);
      } catch {
        return res.writeHead(400).end();
      }
      if (!payload || typeof payload !== "object" || Array.isArray(payload)) return res.writeHead(400).end();
      const { owner, body } = payload;
      if (
        fromGateway &&
        (typeof owner !== "string" || !owner || !body || typeof body !== "object" || Array.isArray(body))
      )
        return res.writeHead(400).end();
      const result = fromGateway ? await browser(req.url, owner, body) : await guide.reply(payload);
      res.end(JSON.stringify(result));
    } catch (error) {
      const status = error?.status;
      res.writeHead(Number.isInteger(status) && status >= 400 && status < 600 ? status : 500).end();
    }
  });
  server.listen(port, "127.0.0.1");
  await once(server, "listening");
  return {
    port: server.address().port,
    key,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}
