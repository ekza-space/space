import { randomBytes, randomInt } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { MODEL } from "../../teachers/model.mjs";

const modes = new Set(["private", "friends", "community"]);
const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const fail = (status = 400) => {
  throw Object.assign(Error("Invalid device operation"), { status });
};
const key = (s) => typeof s === "string" && /^[a-f0-9]{64}$/.test(s);
const ttl = 300000;
const clean = (value) => (typeof value === "string" ? value.toUpperCase().replace(/[- ]/g, "") : "");
const name = (value) =>
  typeof value === "string" && /^[\p{L}\p{N} ._()@+-]{1,48}$/u.test(value) && value.trim();
export const operations = ["pair", "access", "invite", "accept", "removeFriend", "unlink"];

// One process holds live channels and short-lived approvals. A restart
// invalidates unredeemed codes, never an existing device or access list.
export function registry({ devices = [], file = ":memory:", now = Date.now, invalidate = () => {} } = {}) {
  const db = new DatabaseSync(file);
  db.exec(
    "CREATE TABLE IF NOT EXISTS devices (id TEXT PRIMARY KEY, record TEXT NOT NULL); CREATE TABLE IF NOT EXISTS migrations (name TEXT PRIMARY KEY);",
  );
  const upsert = db.prepare("INSERT OR REPLACE INTO devices VALUES(?,?)");
  if (!db.prepare("SELECT 1 FROM migrations WHERE name='legacy'").get()) {
    db.exec("BEGIN");
    for (const d of devices) upsert.run(d.id, JSON.stringify({ ...d, mode: "private", friends: [] }));
    db.exec("INSERT INTO migrations VALUES ('legacy'); COMMIT");
  }
  const entries = db
    .prepare("SELECT record FROM devices")
    .all()
    .map((row) => JSON.parse(row.record));
  const codes = new Map();
  const owned = (user, id) => entries.find((d) => d.id === id && d.owner === user.id) || fail(404);
  const update = (d, patch, revoke = true) => {
    const next = { ...d, ...patch };
    upsert.run(next.id, JSON.stringify(next));
    Object.assign(d, next);
    for (const [code, c] of codes) if (c.device === d) codes.delete(code);
    if (revoke) invalidate(d, false);
  };
  const issue = (type, data) => {
    for (const [code, c] of codes) if (c.until <= now()) codes.delete(code);
    if (codes.size >= 512) fail(429);
    let code;
    do {
      code = Array.from({ length: 10 }, () => alphabet[randomInt(alphabet.length)]).join("");
    } while (codes.has(code));
    codes.set(code, { type, until: now() + ttl, ...data });
    return code.slice(0, 5) + "-" + code.slice(5);
  };
  const take = (type, value) => {
    const code = clean(value),
      c = codes.get(code);
    if (!c || c.type !== type || c.until <= now()) fail(404);
    return { code, c };
  };
  const available = (owner) => {
    if (entries.filter((d) => d.owner === owner).length >= 16) fail(429);
  };
  function begin({ label, publicKey, secretHash, model }, ws) {
    if (!name(label) || !key(publicKey) || !key(secretHash) || model !== MODEL) fail();
    const candidate = {
      id: randomBytes(16).toString("hex"),
      label: name(label),
      publicKey,
      secretHash,
      model,
    };
    const code = issue("pair", { candidate, ws });
    const approval = codes.get(clean(code));
    return {
      code,
      cancel() {
        codes.delete(clean(code));
      },
      confirm() {
        if (
          !approval.owner ||
          approval.until <= now() ||
          entries.some((d) => d.publicKey === publicKey || d.secretHash === secretHash)
        )
          fail();
        available(approval.owner);
        const entry = { ...candidate, owner: approval.owner, mode: approval.mode, friends: [] };
        upsert.run(entry.id, JSON.stringify(entry));
        entries.push(entry);
        return entry.id;
      },
    };
  }
  function manage(action, user, body) {
    if (action === "pair") {
      if (!modes.has(body.mode)) fail();
      available(user.id);
      const { code, c } = take(action, body.code);
      codes.delete(code);
      if (c.ws.readyState !== 1) fail(404);
      c.owner = user.id;
      c.mode = body.mode;
      c.ws.send(JSON.stringify({ confirm: user.username, mode: c.mode }));
      return { id: c.candidate.id, label: c.candidate.label };
    }
    if (action === "accept") {
      const { code, c } = take("friend", body.code),
        d = c.device;
      if (
        d.mode !== "friends" ||
        d.owner === user.id ||
        d.friends.some((f) => f.id === user.id) ||
        d.friends.length >= 32
      )
        fail();
      codes.delete(code);
      update(d, { friends: [...d.friends, { id: user.id, username: user.username }] }, false);
      return {};
    }
    const d = owned(user, body.id);
    if (action === "unlink") {
      db.prepare("DELETE FROM devices WHERE id=?").run(d.id);
      entries.splice(entries.indexOf(d), 1);
      for (const [code, c] of codes) if (c.device === d) codes.delete(code);
      invalidate(d, true);
    } else if (action === "access") {
      if (!modes.has(body.mode)) fail();
      if (d.mode !== body.mode) update(d, { mode: body.mode, friends: [] });
    } else if (action === "invite") {
      if (d.mode !== "friends" || d.friends.length >= 32) fail();
      for (const [code, c] of codes) if (c.device === d) codes.delete(code);
      return { code: issue("friend", { device: d }) };
    } else if (action === "removeFriend") {
      update(d, { friends: d.friends.filter((f) => f.id !== body.friend) });
    } else fail();
    return {};
  }
  return { entries, begin, manage, close: () => db.close() };
}

export function role(device, userId, host) {
  if (device.owner === userId) return "owner";
  if (!host?.supportsSharing) return;
  if (
    device.mode === "community" ||
    (device.mode === "friends" && device.friends.some((f) => f.id === userId))
  )
    return "guest";
}
