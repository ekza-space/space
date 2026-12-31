import { ResidentPower } from "./power.mjs";
import { HallLife } from "./life.mjs";
import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { line, profile } from "../../src/features/characters/profile.mjs";

const day = 86400000;
const retention = 30 * day;
const reject = (status, code) => Object.assign(new Error(code), { status });
const schema = `
  PRAGMA secure_delete = ON;
  PRAGMA locking_mode = EXCLUSIVE;
  CREATE TABLE IF NOT EXISTS residents(
    id TEXT PRIMARY KEY, author TEXT NOT NULL, profile TEXT NOT NULL,
    revision INTEGER NOT NULL, persona INTEGER NOT NULL, updated INTEGER NOT NULL,
    slot INTEGER UNIQUE CHECK(slot BETWEEN 0 AND 2), until INTEGER
  ) STRICT;
  CREATE INDEX IF NOT EXISTS residents_author ON residents(author, updated DESC);
  -- The local workshop now supports a pair from one browser. Migrate
  -- the old uniqueness rule without touching profiles or saved placements.
  DROP INDEX IF EXISTS one_in_hall;
  CREATE TRIGGER IF NOT EXISTS max_two_in_hall BEFORE UPDATE OF slot ON residents
    WHEN NEW.slot IS NOT NULL AND OLD.slot IS NULL AND
      (SELECT count(*) FROM residents WHERE author=NEW.author AND slot IS NOT NULL)>=2
    BEGIN SELECT RAISE(ABORT,'owner limit'); END;
  CREATE TRIGGER IF NOT EXISTS max_two_new BEFORE INSERT ON residents
    WHEN NEW.slot IS NOT NULL AND
      (SELECT count(*) FROM residents WHERE author=NEW.author AND slot IS NOT NULL)>=2
    BEGIN SELECT RAISE(ABORT,'owner limit'); END;
  CREATE TABLE IF NOT EXISTS meetings(
    id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL,
    resident TEXT NOT NULL, visitor TEXT NOT NULL, persona INTEGER NOT NULL,
    name TEXT NOT NULL, lang TEXT NOT NULL, message TEXT NOT NULL, intent TEXT NOT NULL,
    answer TEXT NOT NULL, action TEXT NOT NULL, trust INTEGER NOT NULL, tension INTEGER NOT NULL,
    engine TEXT NOT NULL, model TEXT, inputTokens INTEGER, outputTokens INTEGER,
    snapshot TEXT, since INTEGER
  ) STRICT;
  CREATE INDEX IF NOT EXISTS conversations ON meetings(visitor,resident,id DESC);
  CREATE INDEX IF NOT EXISTS expiry ON meetings(at);
`;

function publicResident({ id, profile, revision, slot }) {
  const { name, avatar, drive } = JSON.parse(profile);
  return { id, revision, slot, name, avatar, drive };
}

function response(result) {
  const { answer, action, trust, tension, engine, model, inputTokens, outputTokens } = result;
  return {
    answer,
    action,
    trust,
    tension,
    engine,
    model: model ?? null,
    inputTokens: inputTokens ?? null,
    outputTokens: outputTokens ?? null,
  };
}

// One local studio process owns the database. A resident may change or leave
// while a turn is running. Recheck the revision before storing its reply.
export class Residents {
  #db;
  #clock;
  #encounter;
  #active = new Map();
  #timer;
  #life;
  #pulse;
  #power;

  constructor({ filename, encounter, clock = Date.now, pool, hosts }) {
    this.#db = new DatabaseSync(filename);
    this.#db.exec(schema);
    this.#clock = clock;
    this.#encounter = encounter;
    this.#life = new HallLife(this.#db);
    if (pool) this.#power = new ResidentPower(this.#db, pool, clock, hosts);
    this.#prune();
    this.#life.advance(clock(), true);
    this.#pulse = setInterval(() => {
      try {
        this.#life.advance(clock());
      } catch {
        console.warn("Could not advance the hall. Retrying locally.");
      }
    }, 1000).unref();
    this.#timer = setInterval(() => this.#prune(), 60000).unref();
  }

  #expire() {
    this.#db
      .prepare("UPDATE residents SET slot=NULL, until=NULL, revision=revision+1 WHERE until<=?")
      .run(this.#clock());
  }
  #prune() {
    this.#expire();
    this.#life.prune(this.#clock());
    this.#power?.prune(this.#clock());
    const cutoff = this.#clock() - retention;
    this.#db.prepare("DELETE FROM meetings WHERE at<=?").run(cutoff);
    // A snapshot can include text from older turns, even after its last update.
    this.#db.prepare("UPDATE meetings SET snapshot=NULL WHERE since<=? AND snapshot IS NOT NULL").run(cutoff);
  }

  #hall() {
    return this.#db
      .prepare("SELECT id, profile, revision, slot FROM residents WHERE slot IS NOT NULL ORDER BY slot")
      .all()
      .map(publicResident);
  }

  #state(author, selected) {
    const mine = this.#db
      .prepare(
        "SELECT id,revision,slot,until,profile FROM residents WHERE author=? ORDER BY updated DESC,rowid DESC"
      )
      .all(author)
      .map((row) => ({ ...row, profile: JSON.parse(row.profile) }));
    const power = this.#power?.states();
    if (power) for (const item of mine) item.power = power.get(item.id);
    const met = this.#db
      .prepare(
        "SELECT resident AS id,name, MAX(id) AS last FROM meetings WHERE visitor=? AND at>? GROUP BY resident ORDER BY last DESC"
      )
      .all(author, this.#clock() - retention);
    return { selected, mine, met, hall: this.#hall(), ...(power && { nodes: this.#power.fleet(author) }) };
  }

  #save(author, path, { id, revision, profile: data, node, binding }) {
    if (id !== undefined) id = line(id, 36);
    const old =
      id === undefined
        ? null
        : this.#db.prepare("SELECT * FROM residents WHERE id=? AND author=?").get(id, author);
    if (old === undefined || old?.revision !== revision) throw reject(409, "outdated");
    if (path === "/resident/power") {
      if (
        !this.#power ||
        old?.slot == null ||
        binding !== this.#power.states().get(id)?.binding ||
        node === undefined
      )
        throw reject(409, "outdated");
      this.#power.assign(id, this.#power.prepare(id, node));
      return this.#state(author, id);
    }
    if (path === "/resident/recall") {
      if (old?.slot == null) throw reject(409, "outdated");
      this.#db
        .prepare("UPDATE residents SET slot=NULL, until=NULL, revision=revision+1, updated=? WHERE id=?")
        .run(this.#clock(), id);
      this.#power?.release(id);
      this.#life.advance(this.#clock(), true);
      return this.#state(author, id);
    }
    if (old?.slot != null) throw reject(409, "outdated");
    const config = JSON.stringify(profile(data));
    const now = this.#clock();
    let slot = null;
    if (path === "/resident/send") {
      const occupied = this.#db.prepare("SELECT slot,author FROM residents WHERE slot IS NOT NULL").all();
      if (occupied.filter((row) => row.author === author).length >= 2) throw reject(409, "recall-first");
      slot = [0, 1, 2].find((n) => !occupied.some((row) => row.slot === n));
      if (slot === undefined) throw reject(409, "hall-full");
    }
    const until = slot == null ? null : now + 7 * day;
    const operator = slot == null ? null : this.#power?.prepare(id, node);
    this.#db.exec("BEGIN IMMEDIATE");
    try {
      if (old) {
        this.#db
          .prepare(
            "UPDATE residents SET profile=?, revision=revision+1, persona=persona+?, slot=?, until=?, updated=? WHERE id=?"
          )
          .run(config, Number(config !== old.profile), slot, until, now, id);
      } else {
        id = randomUUID();
        this.#db
          .prepare("INSERT INTO residents VALUES(?,?,?,1,1,?,?,?)")
          .run(id, author, config, now, slot, until);
      }
      if (slot != null) this.#power?.assign(id, operator);
      this.#db.exec("COMMIT");
    } catch (error) {
      this.#db.exec("ROLLBACK");
      throw error;
    }
    this.#life.advance(this.#clock(), true);
    return this.#state(author, id);
  }

  #history(visitor, id, before = Number.MAX_SAFE_INTEGER) {
    if (!Number.isSafeInteger(before) || before < 1) throw reject(400, "invalid-page");
    const rows = this.#db
      .prepare(
        `
      SELECT id,at,name,message,intent,answer,action,trust,tension,engine,model,inputTokens,outputTokens
      FROM meetings WHERE visitor=? AND resident=? AND id<? AND at>? ORDER BY id DESC LIMIT 21
    `
      )
      .all(visitor, id, before, this.#clock() - retention);
    return { turns: rows.slice(0, 20).reverse(), more: rows.length > 20 };
  }

  async #turn(visitor, body, preview) {
    if (this.#active.has(visitor) || this.#active.size >= 4) throw reject(429, "busy");
    const { lang, action } = body;
    const message = line(body.message, 560);
    if (
      !["ru", "en", "zh"].includes(lang) ||
      !["ask", "help", "resist", "press", "reconcile"].includes(action)
    )
      throw reject(400, "invalid-turn");
    const id = preview ? null : line(body.id, 36);
    const resident = () =>
      this.#db
        .prepare("SELECT profile,persona,author FROM residents WHERE id=? AND revision=? AND until>?")
        .get(id, body.revision, this.#clock());
    const row = preview ? null : Number.isSafeInteger(body.revision) && resident();
    if (!preview && !row) throw reject(409, "outdated");
    const person = preview ? profile(body.profile) : JSON.parse(row.profile);
    const last = preview
      ? null
      : this.#db
          .prepare(
            "SELECT snapshot,since FROM meetings WHERE visitor=? AND resident=? AND persona=? AND since>? ORDER BY id DESC LIMIT 1"
          )
          .get(visitor, id, row.persona, this.#clock() - retention);
    const pending = { id, cancelled: false };
    const inference = preview
      ? undefined
      : this.#power?.turn({
          id,
          visitor,
          author: row.author,
          name: person.name,
          consent: body.consent,
          cancelled: () => pending.cancelled || !resident(),
        });
    let committed = false;
    this.#active.set(visitor, pending);
    try {
      const news = preview ? undefined : this.#life.news(id, this.#clock());
      const result = await this.#encounter({
        profile: person,
        message,
        lang,
        action,
        snapshot: last?.snapshot ?? null,
        news,
        ...(this.#power && { inference: preview ? this.#power.preview() : (inference ?? null) }),
      });
      const turn = response(result);
      if (preview) return turn;
      const at = this.#clock();
      if (
        pending.cancelled ||
        !resident() ||
        (inference && !inference.valid()) ||
        (last && last.since <= at - retention)
      )
        throw reject(409, "outdated");
      this.#db.exec("BEGIN IMMEDIATE");
      try {
        this.#db
          .prepare(
            "UPDATE meetings SET snapshot=NULL WHERE visitor=? AND resident=? AND snapshot IS NOT NULL"
          )
          .run(visitor, id);
        this.#db
          .prepare(
            `INSERT INTO meetings(at,resident,visitor,persona,name,lang,message,intent,answer,action,trust,tension,engine,model,inputTokens,outputTokens,snapshot,since)
          VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
          )
          .run(
            at,
            id,
            visitor,
            row.persona,
            person.name,
            lang,
            message,
            action,
            turn.answer,
            turn.action,
            turn.trust,
            turn.tension,
            turn.engine,
            turn.model,
            turn.inputTokens,
            turn.outputTokens,
            result.snapshot ?? null,
            last?.since ?? at
          );
        inference?.record(turn.engine !== "rules");
        this.#db.exec("COMMIT");
        committed = true;
      } catch (error) {
        this.#db.exec("ROLLBACK");
        throw error;
      }
      // A new task may finish while the visitor is reading or awaiting a reply.
      // Return the same destination that was available to the speaker.
      return { ...this.#history(visitor, id), ...(news?.place && { discovery: news.place }) };
    } finally {
      this.#active.delete(visitor);
      if (!committed) inference?.record(false);
    }
  }

  handle(user, path, body) {
    this.#expire();
    switch (path) {
      case "/resident/world": {
        const world = this.#life.world(this.#clock());
        const states = this.#power?.states();
        if (states) for (const actor of world.actors) actor.power = states.get(actor.id);
        return world;
      }
      case "/resident/fleet":
        return { nodes: this.#power?.fleet(user, true) ?? [] };
      case "/resident/diary": {
        const id = line(body.id, 36);
        const row = this.#db.prepare("SELECT persona FROM residents WHERE id=? AND author=?").get(id, user);
        if (!row) throw reject(404, "outdated");
        const diary = this.#life.diary(id, row.persona, this.#clock());
        if (this.#power) diary.usage = this.#power.authorReport(user, id);
        return diary;
      }
      case "/resident/list":
        return this.#hall();
      case "/resident/state":
        return this.#state(user);
      case "/resident/power":
      case "/resident/save":
      case "/resident/send":
      case "/resident/recall":
        return this.#save(user, path, body);
      case "/resident/preview":
      case "/resident/talk":
        return this.#turn(user, body, path === "/resident/preview");
      case "/resident/history":
        return this.#history(user, line(body.id, 36), body.before);
      case "/resident/forget": {
        const id = line(body.id, 36);
        const pending = this.#active.get(user);
        if (pending?.id === id) pending.cancelled = true;
        this.#db.prepare("DELETE FROM meetings WHERE visitor=? AND resident=?").run(user, id);
        return { cleared: true };
      }
      default:
        throw reject(404, "unknown");
    }
  }

  close() {
    clearInterval(this.#timer);
    clearInterval(this.#pulse);
    this.#db.close();
  }
}
