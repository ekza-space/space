import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { createEncounter } from "../characters/encounter.mjs";

const [major, minor] = process.versions.node.split(".").map(Number);
const supported = major >= 24 || (major === 23 && minor >= 4) || (major === 22 && minor >= 13);
const { Residents } = supported ? await import("../characters/residents.mjs") : {};
const check = (title, run) =>
  test(title, { skip: supported ? false : "Residents require Node 22.13+ with node:sqlite" }, run);

const week = 7 * 86400000;
const scout = {
  avatar: "kitten",
  name: "Лира",
  role: "private bio",
  goal: "private quest",
  style: "concise",
  drive: "learn",
  empathy: 65,
  resolve: 40,
  curiosity: 90,
};
const host = { ...scout, name: "Мира", avatar: "orbit", drive: "bond", empathy: 97, curiosity: 40 };
const captain = { ...scout, name: "Ян", drive: "lead", resolve: 99 };

function setup(t, persist = false, encounter) {
  const dir = persist && mkdtempSync(join(tmpdir(), "ekza-life-"));
  const filename = dir ? join(dir, "residents.sqlite") : ":memory:";
  let now = 1800000000000;
  let modelCalls = 0;
  const open = () =>
    new Residents({
      filename,
      clock: () => now,
      encounter:
        encounter ??
        (async () => {
          modelCalls++;
          return {
            answer: "private answer",
            action: "help",
            trust: 61,
            tension: 12,
            engine: "rules",
            snapshot: "private snapshot",
          };
        }),
    });
  let db = open();
  t.after(() => {
    db.close();
    if (dir) rmSync(dir, { recursive: true, force: true });
  });
  const post = (who, path, body = {}) => db.handle(who, "/resident/" + path, body);
  const world = () => post(null, "world");
  const until = (time) => {
    assert.ok(time >= now);
    now = time;
  };
  return {
    post,
    world,
    until,
    modelCalls: () => modelCalls,
    restart: () => {
      db.close();
      db = open();
    },
    send(who, profile, draft) {
      const state = post(who, "send", { ...draft, profile });
      return state.mine.find((row) => row.id === state.selected);
    },
    diary: (person, who = "owner") => post(who, "diary", { id: person.id }),
    // Jump to the final moment of one shift, then into the next one.
    finish() {
      until(world().actors[0].life.end - 1);
      return world();
    },
    next() {
      until(world().actors[0].life.end);
      return world();
    },
  };
}

check(
  "a single resident walks and completes jobs using their strongest interests without a visitor or GPU",
  (t) => {
    // Advance only the host timer until the first shift ends. Reading the
    // diary after that boundary would miss an unprocessed shift.
    let pulse;
    t.mock.method(globalThis, "setInterval", (fn, ms) => {
      if (ms === 1000) pulse = fn;
      return {
        unref() {
          return this;
        },
      };
    });
    const { world, send, until, diary, finish, next, modelCalls } = setup(t);
    const actor = send("owner", scout);
    const {
      now,
      actors: [{ life }],
    } = world();
    assert.ok(now <= life.start && life.start < life.arrival && life.arrival < life.end);
    assert.notDeepEqual(life.from, life.to);
    assert.equal(life.activity, "explore");
    assert.equal(diary(actor).jobs, 0);
    until(life.end - 1);
    pulse();
    until(life.end);
    assert.equal(diary(actor).jobs, 1);
    assert.equal(world().actors[0].discovery, life.place);
    assert.deepEqual(world().actors[0].life.from, life.to);
    finish();
    assert.equal(next().actors[0].life.activity, "welcome");
    finish();
    assert.deepEqual(
      diary(actor).events.map((e) => e.activity),
      ["welcome", "explore", "explore"]
    );
    assert.equal(diary(actor).encounters, 0);
    assert.equal(modelCalls(), 0);
  }
);

check(
  "the server owns the clock and motion, the author owns the diary and neither exposes private chat",
  async (t) => {
    const { world, send, diary, post, finish, modelCalls } = setup(t);
    const a = send("owner", scout);
    send("other", host);
    const initial = world();
    assert.deepEqual(post("guest", "world", { now: 0, actors: [], author: "owner" }), initial);
    assert.throws(() => post("other", "diary", { id: a.id, author: "owner", persona: 1 }), { status: 404 });
    assert.throws(() => post("owner", "diary", { id: "missing" }), { status: 404 });
    const history = await post("guest", "talk", {
      id: a.id,
      revision: a.revision,
      message: "private message",
      action: "ask",
      lang: "en",
    });
    assert.equal(history.turns.length, 1);
    const scene = finish();
    assert.deepEqual(post("guest", "world"), scene);
    assert.deepEqual(post("other", "world"), scene);
    assert.equal(modelCalls(), 1);
    assert.equal(diary(a).events.length, 1);
    const publicData = JSON.stringify([scene, diary(a)]);
    assert.doesNotMatch(publicData, /private|owner|author|snapshot|goal|persona|empathy|curiosity/);
    assert.deepEqual(post("guest", "history", { id: a.id }), history);
  }
);

check("both sides remember their own relationship and take turns speaking after arriving", (t) => {
  const { world, send, diary, finish, next, modelCalls } = setup(t);
  const a = send("owner", scout);
  const b = send("owner", host);
  const [left, right] = world().actors.map((row) => row.life);
  assert.equal(left.activity, "meet");
  assert.deepEqual(left.look, right.to);
  assert.deepEqual(right.look, left.to);
  assert.equal(diary(a).encounters, 0);
  const [first, second] = finish().actors.map((row) => row.life);
  assert.ok(first.sayAt >= Math.max(left.arrival, right.arrival));
  assert.ok(first.sayAt < first.sayUntil && first.sayUntil <= second.sayAt);
  assert.ok(second.sayAt < second.sayUntil && second.sayUntil <= second.end);
  const [ea] = diary(a).events;
  const [eb] = diary(b).events;
  assert.equal(ea.peer, b.profile.name);
  assert.equal(eb.peer, a.profile.name);
  assert.equal(ea.at, eb.at);
  assert.equal(ea.peerFirst, false);
  assert.equal(eb.peerFirst, true);
  assert.equal(ea.line, first.line);
  assert.equal(eb.line, second.line);
  assert.equal(ea.reply, eb.line);
  assert.equal(eb.reply, ea.line);
  assert.deepEqual([ea.trust, ea.tension, eb.trust, eb.tension], [62, 12, 53, 18]);
  for (let n = 0; n < 4; n++) {
    next();
    finish();
  }
  for (const person of [a, b]) {
    const book = diary(person);
    assert.equal(book.encounters, 2);
    assert.equal(book.bonds[0].count, 2);
    assert.equal(book.bonds[0].trust, book.events[0].trust);
    assert.doesNotMatch(book.events[0].line, /hello/);
  }
  assert.equal(modelCalls(), 0);
});

check("three residents rotate partners before repeating a meeting and keep a bounded diary", (t) => {
  const { send, diary, finish, next } = setup(t);
  const a = send("owner", scout);
  const b = send("owner", host);
  const c = send("other", captain);
  const people = [diary(a), diary(b), diary(c, "other")];
  assert.ok(people.every((row) => row.encounters === 0));
  for (let i = 0; i < 9; i++) {
    finish();
    next();
  }
  for (const book of [diary(a), diary(b), diary(c, "other")]) {
    assert.equal(book.encounters, 2);
    assert.equal(book.bonds.length, 2);
    assert.ok(book.bonds.every((row) => row.count === 1));
  }
  const visited = [new Set(), new Set(), new Set()];
  for (let i = 0; i < 36; i++) {
    finish().actors.forEach((person, j) => visited[j].add(person.discovery));
    next();
  }
  for (const places of visited) assert.deepEqual(places, new Set(["stage", "plaza", "forest", "stars"]));
  const book = diary(a);
  assert.equal(book.events.length, 25);
  assert.ok(book.jobs + book.encounters > book.events.length);
  assert.ok(book.events.every((row, i) => !i || row.at < book.events[i - 1].at));
});

check("restart resumes a persisted shift once, without replay or fictitious work during downtime", (t) => {
  const { world, send, diary, finish, until, restart, next } = setup(t, true);
  const actor = send("owner", scout);
  send("owner", host);
  const walking = world();
  restart();
  assert.deepEqual(world(), walking);
  const finished = finish();
  const first = diary(actor);
  assert.equal(first.encounters, 1);
  restart();
  assert.deepEqual(world(), finished);
  assert.deepEqual(diary(actor), first);
  const later = next();
  until(later.now + 86400000);
  restart();
  assert.deepEqual(diary(actor).events, first.events);
  finish();
  assert.equal(diary(actor).events.length, 2);
});

check("recall interrupts pending meetings and changed profiles start fresh relationships", (t) => {
  const { world, send, diary, post, finish, until } = setup(t);
  const a = send("owner", scout);
  const b = send("other", host);
  const cancelled = world().actors[0].life;
  const draft = post("other", "recall", b).mine[0];
  until(cancelled.end - 1);
  assert.equal(diary(a).encounters, 0);
  assert.equal(diary(b, "other").activity, null);
  assert.equal(world().actors.length, 1);
  const returned = send("other", host, draft);
  finish();
  assert.equal(diary(a).encounters, 1);
  const old = post("other", "recall", returned).mine[0];
  const changed = send("other", { ...host, role: "A newly assigned role" }, old);
  assert.equal(diary(changed, "other").encounters, 0);
  assert.deepEqual(diary(changed, "other").bonds, []);
  finish();
  const newBook = diary(changed, "other");
  assert.equal(newBook.bonds[0].count, 1);
  assert.match(newBook.events[0].line, /^hello\./);
});

check("expiry stops visits, and the seven-day cutoff also clears saved encounters on restart", (t) => {
  const { world, send, diary, finish, until, restart } = setup(t, true);
  const a = send("owner", scout);
  send("owner", host);
  finish();
  const { at } = diary(a).events[0];
  until(a.until);
  assert.deepEqual(world().actors, []);
  assert.equal(diary(a).activity, null);
  assert.equal(diary(a).encounters, 1);
  until(at + week);
  for (const repeat of [false, true]) {
    if (repeat) restart();
    const book = diary(a);
    assert.equal(book.encounters, 0);
    assert.deepEqual(book.bonds, []);
    assert.deepEqual(book.events, []);
    assert.deepEqual(world().actors, []);
  }
});

check("the same pair resumes after switching slots and keeps separate opinions", (t) => {
  const { send, post, diary, finish } = setup(t, true);
  const a = send("owner", scout);
  const b = send("other", host);
  finish();
  const da = post("owner", "recall", a).mine[0];
  const db = post("other", "recall", b).mine[0];
  assert.equal(send("other", host, db).slot, 0);
  assert.equal(send("owner", scout, da).slot, 1);
  finish();
  const left = diary(a);
  const right = diary(b, "other");
  assert.equal(left.bonds[0].count, 2);
  assert.equal(right.bonds[0].count, 2);
  assert.equal(left.events[0].peerFirst, true);
  assert.equal(right.events[0].peerFirst, false);
  assert.equal(left.events[0].reply, right.events[0].line);
  assert.doesNotMatch(left.events[0].line, /hello/);
});

check(
  "check-ins use real discoveries and only safe names of current peers, with no model or visitor override",
  async (t) => {
    const encounter = createEncounter({ binary: "off" });
    const { send, post, finish, next, world } = setup(t, false, encounter);
    const a = send("owner", scout);
    const b = send("other", host);
    const ask = async (guest) => {
      const history = await post(guest, "talk", {
        id: a.id,
        revision: a.revision,
        action: "ask",
        lang: "ru",
        message: "Что нового в зале?",
        news: { peer: "forged", place: "stage" },
      });
      assert.equal(history.discovery, world().actors[0].discovery);
      const row = history.turns.at(-1);
      assert.equal(row.engine, "rules");
      assert.equal(row.inputTokens, null);
      assert.equal(row.outputTokens, null);
      assert.doesNotMatch(row.answer, /forged|private/);
      return row.answer;
    };
    assert.doesNotMatch(await ask("one"), /Мира/);
    finish();
    assert.match(await ask("one"), /Мира/);
    next();
    const scene = finish();
    const places = { forest: /гриб/, stars: /планет/, stage: /рояль/, plaza: /шахмат/ };
    assert.match(await ask("two"), places[scene.actors[0].discovery]);
    const draft = post("other", "recall", b).mine[0];
    assert.doesNotMatch(await ask("three"), /Мира/);
    send("other", { ...host, name: "<script>" }, draft);
    finish();
    assert.doesNotMatch(await ask("four"), /Мира|script/);
  }
);
