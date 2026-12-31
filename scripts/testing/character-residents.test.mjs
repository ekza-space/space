import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { line, profile, readCast } from "../../src/features/characters/profile.mjs";

const [major, minor] = process.versions.node.split(".").map(Number);
const supported = major >= 24 || (major === 23 && minor >= 4) || (major === 22 && minor >= 13);
const { Residents } = supported ? await import("../characters/residents.mjs") : {};
const check = (title, run) =>
  test(title, { skip: supported ? false : "Residents require Node 22.13+ with node:sqlite" }, run);

const day = 86_400_000;
const hero = {
  avatar: "kitten",
  name: "Мира",
  role: "Инженер станции",
  goal: "Вернуть связь с берегом",
  style: "concise",
  drive: "learn",
  empathy: 65,
  resolve: 70,
  curiosity: 90,
};
const reply = {
  answer: "У тебя есть фонарь?",
  action: "ask",
  trust: 62,
  tension: 12,
  engine: "kepos",
  model: "pilot",
  inputTokens: 50,
  outputTokens: 10,
};
const prompt = { lang: "ru", action: "help", message: "Помочь?" };
const stale = { status: 409, message: "outdated" };

function fixture(
  t,
  { persistent = false, generate = ({ message }) => ({ ...reply, snapshot: "private:" + message }) } = {}
) {
  const dir = persistent && mkdtempSync(join(tmpdir(), "ekza-residents-"));
  const filename = dir ? join(dir, "residents.sqlite") : ":memory:";
  let now = 1_800_000_000_000;
  const calls = [];
  const open = () =>
    new Residents({
      filename,
      clock: () => now,
      encounter: async (input) => {
        calls.push(input);
        return generate(input);
      },
    });
  let db = open();
  t.after(() => {
    db.close();
    if (dir) rmSync(dir, { recursive: true, force: true });
  });
  const post = (who, path, body = {}) => db.handle(who, "/resident/" + path, body);
  return {
    calls,
    post,
    tick: (ms) => {
      now += ms;
    },
    restart: () => {
      db.close();
      db = open();
    },
    send: (who = "author", data = { profile: hero }) => {
      const state = post(who, "send", data);
      return state.mine.find((row) => row.id === state.selected);
    },
    talk: (who, { id, revision }, options = {}) => post(who, "talk", { id, revision, ...prompt, ...options }),
  };
}

test("Kepos import extracts only approved participant fields and supplies visitor defaults", () => {
  const { name, role, goal, style, avatar, ...behavior } = hero;
  const actor = { name, role, goal, style, behavior, avatar: "untrusted", script: "ignored" };
  const scene = {
    participants: [actor, { name: "Ｊan", role: "Captain" }],
    controller: "model",
    binary: "ignored",
  };
  assert.deepEqual(readCast(scene, avatar, "Help"), [
    hero,
    {
      name: "Jan",
      role: "Captain",
      avatar,
      goal: "Help",
      style: "concise",
      drive: "learn",
      empathy: 50,
      resolve: 50,
      curiosity: 50,
    },
  ]);
  assert.equal(line("  " + "🌙".repeat(24) + "  ", 24), "🌙".repeat(24));
  for (const participants of [
    [],
    [actor],
    Array(5).fill(actor),
    [actor, { ...actor, behavior: { ...behavior, empathy: 101 } }],
  ]) {
    assert.throws(() => readCast({ participants }, avatar, "Help"));
  }
  for (const field of [
    { name: "  " },
    { name: "A".repeat(25) },
    { role: "a".repeat(121) },
    { goal: "a".repeat(121) },
    { name: "A\nB" },
    { goal: "a\u202eb" },
    { name: "\ud800" },
    { avatar: "remote" },
    { style: "bad" },
    { drive: "unknown" },
    { resolve: 0.1 },
    { empathy: -1 },
    { curiosity: "77" },
  ])
    assert.throws(() => profile({ ...hero, ...field }), { status: 400 });
});

check("drafts are private, publication is revision-checked, and only the owner can recall or edit", (t) => {
  const { post, send } = fixture(t);
  const draft = post("author", "save", { author: "guest", profile: { ...hero, script: "private" } }).mine[0];
  assert.deepEqual(draft.profile, hero);
  assert.equal(draft.slot, null);
  assert.deepEqual(post("guest", "state").mine, []);
  assert.deepEqual(post("guest", "list"), []);
  assert.throws(() => send("guest", draft), stale);
  assert.throws(() => post("author", "save", { ...draft, revision: 0 }), stale);
  const live = send("author", draft);
  assert.equal(live.id, draft.id);
  assert.equal(live.revision, draft.revision + 1);
  assert.deepEqual(post("guest", "list"), [
    {
      id: live.id,
      revision: live.revision,
      name: hero.name,
      avatar: hero.avatar,
      drive: hero.drive,
      slot: 0,
    },
  ]);
  assert.throws(() => post("author", "save", live), stale);
  assert.throws(() => post("author", "recall", draft), stale);
  assert.throws(() => post("guest", "recall", live), stale);
  const recalled = post("author", "recall", { ...live, id: " " + live.id + " " }).mine[0];
  assert.equal(recalled.slot, null);
  assert.equal(recalled.revision, live.revision + 1);
  assert.deepEqual(post("guest", "list"), []);
  assert.throws(() => post("author", "save", live), stale);
});

check("three hall slots, up to two per owner, expire after seven days while preserving drafts", async (t) => {
  const { send, talk, post, tick } = fixture(t);
  const first = send();
  tick(1);
  assert.equal(send().slot, 1);
  assert.throws(() => send(), { message: "recall-first" });
  assert.equal(send("three").slot, 2);
  assert.throws(() => send("four"), { message: "hall-full" });
  assert.deepEqual(post("four", "state").mine, []);
  tick(7 * day - 1);
  await assert.rejects(talk("guest", first), stale);
  const saved = post("author", "state").mine.find((row) => row.id === first.id);
  assert.equal(saved.id, first.id);
  assert.equal(saved.slot, null);
  assert.equal(saved.until, null);
  assert.equal(saved.revision, first.revision + 1);
  assert.equal(send("four").slot, 0);
  assert.equal(post("guest", "list").length, 3);
  tick(1);
  assert.deepEqual(
    post("guest", "list").map((row) => row.slot),
    [0]
  );
});

check(
  "conversation checkpoints survive restart and never cross visitors, previews or changed personas",
  async (t) => {
    const { send, talk, post, calls, restart } = fixture(t, { persistent: true });
    const first = send();
    const a = await talk("guest", first, {
      profile: { name: "forged" },
      visitor: "other",
      news: { peer: "fake" },
      snapshot: "forged",
    });
    assert.deepEqual(calls[0], {
      ...prompt,
      profile: hero,
      snapshot: null,
      news: { activity: "explore", place: undefined, peer: undefined },
    });
    assert.equal(a.turns[0].inputTokens, 50);
    assert.equal(a.turns[0].outputTokens, 10);
    assert.ok(!JSON.stringify(a).includes("private:"));
    restart();
    assert.deepEqual(post("guest", "history", first), a);
    assert.deepEqual(post("author", "history", first).turns, []);
    assert.deepEqual(post("other", "state").met, []);
    assert.equal(post("guest", "state").met[0].id, first.id);
    const trial = await post("guest", "preview", {
      ...prompt,
      profile: hero,
      id: first.id,
      snapshot: "forged",
    });
    assert.deepEqual(trial, reply);
    assert.equal(calls.at(-1).snapshot, null);
    assert.deepEqual(post("guest", "history", first), a);
    await talk("other", first);
    assert.equal(calls.at(-1).snapshot, null);
    await talk("guest", first, { message: "Держи!" });
    assert.equal(calls.at(-1).snapshot, "private:" + prompt.message);
    post("other", "forget", first);
    assert.deepEqual(post("other", "history", first).turns, []);
    assert.equal(post("guest", "history", first).turns.length, 2);
    const draft = post("author", "recall", first).mine[0];
    const changed = send("author", { ...draft, profile: { ...hero, name: "Ян" } });
    const b = await talk("guest", changed);
    assert.equal(calls.at(-1).snapshot, null);
    assert.deepEqual(
      b.turns.map((turn) => turn.name),
      [hero.name, hero.name, "Ян"]
    );
    post("guest", "forget", first);
    assert.deepEqual(post("guest", "state").met, []);
    await talk("guest", changed);
    assert.equal(calls.at(-1).snapshot, null);
  }
);

check(
  "history pages and the 30-day cutoff also protect old messages embedded in newer checkpoints",
  async (t) => {
    const { send, talk, post, tick, calls, restart } = fixture(t, { persistent: true });
    const first = send();
    for (let i = 0; i < 22; i++) await talk("guest", first, { message: String(i) });
    const page = post("guest", "history", first);
    assert.equal(page.more, true);
    assert.equal(page.turns.length, 20);
    assert.equal(page.turns[0].message, "2");
    const older = post("guest", "history", { id: first.id, before: page.turns[0].id });
    assert.equal(older.more, false);
    assert.deepEqual(
      older.turns.map((x) => x.message),
      ["0", "1"]
    );
    assert.throws(() => post("guest", "history", { id: first.id, before: 0 }), { status: 400 });
    tick(29 * day);
    const active = send("author", post("author", "state").mine[0]);
    await talk("guest", active, { message: "Снова здесь!" });
    assert.equal(calls.at(-1).snapshot, "private:21");
    tick(day);
    restart();
    assert.deepEqual(
      post("guest", "history", first).turns.map((x) => x.message),
      ["Снова здесь!"]
    );
    await talk("guest", active);
    assert.equal(calls.at(-1).snapshot, null);
  }
);

check("late replies cannot undo a forget, recall or expiry, and concurrent turns are bounded", async (t) => {
  const { send, talk, post, tick } = fixture(t);
  const live = send();
  const a = talk("guest", live);
  const duplicate = talk("guest", live);
  post("guest", "forget", live);
  await assert.rejects(duplicate, { status: 429 });
  await assert.rejects(a, stale);
  assert.deepEqual(post("guest", "history", live).turns, []);
  const pending = ["a", "b", "c", "d"].map((who) => talk(who, live));
  const fifth = talk("e", live);
  const rejected = pending.map((turn) => assert.rejects(turn, stale));
  post("author", "recall", live);
  await assert.rejects(fifth, { status: 429 });
  await Promise.all(rejected);
  const next = send("author", post("author", "state").mine[0]);
  const late = talk("guest", next);
  tick(7 * day);
  await assert.rejects(late, stale);
  assert.deepEqual(post("guest", "state").met, []);
});

check("validation and generation failures leave no partial history or busy lock", async (t) => {
  let failed = false;
  const { send, talk, post, calls } = fixture(t, {
    generate: () => {
      if (!failed) {
        failed = true;
        throw new Error("offline");
      }
      return reply;
    },
  });
  const live = send();
  for (const options of [
    { action: "send" },
    { lang: "unsupported" },
    { message: "x".repeat(561) },
    { message: "a\u2028b" },
  ]) {
    await assert.rejects(talk("guest", live, options), { status: 400 });
  }
  assert.equal(calls.length, 0);
  await assert.rejects(talk("guest", live), /offline/);
  assert.deepEqual(post("guest", "history", live).turns, []);
  const result = await talk("guest", live);
  assert.equal(result.turns.length, 1);
  assert.equal(result.turns[0].answer, reply.answer);
});
