import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { addressedToGuide, stripAddress } from "../../src/features/chat/guideAddress.mjs";

const [major, minor] = process.versions.node.split(".").map(Number);
const supported = major >= 24 || (major === 23 && minor >= 4) || (major === 22 && minor >= 13);
const { HallGuide, listenForRoom, retention } = supported ? await import("../characters/guide.mjs") : {};
const check = (title, run) => test(title, { skip: !supported }, run);
const visit = randomUUID();
const response = { message: "Мяу!", topic: "hello", action: "map" };
const ask = (guide, owner, message = "@Котик привет", id = visit) => ({
  ...guide.handle(owner, "/guide/ticket", { visit: id }),
  message,
  messageId: randomBytes(16).toString("hex"),
  lang: "ru",
});
const history = (guide, owner, before) => guide.handle(owner, "/guide/history", { before });

test("only explicit initial addresses activate the guide", () => {
  for (const text of [
    "@Котик привет",
    "Котик, привет",
    "  @Kitten hi",
    "@小猫，在哪？",
    "Orbit Kitten: meow",
  ]) {
    assert.ok(addressedToGuide(text));
    assert.ok(stripAddress(text) && !addressedToGuide(stripAddress(text)));
  }
  for (const text of [
    "котик спит",
    "@Котик99 привет",
    "say @Kitten hi",
    "котики",
    "kitten@example.org",
    "Привет!",
  ])
    assert.equal(addressedToGuide(text), false);
});

check("history persists across restarts, pages backwards and is private to the browser", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "ekza-guide-"));
  const filename = join(dir, "hall.sqlite");
  let time = Date.now();
  const brain = () => response;
  const open = () => new HallGuide({ filename, brain, clock: () => time });
  let guide = open();
  t.after(() => {
    guide.close();
    rmSync(dir, { recursive: true, force: true });
  });
  for (let n = 0; n < 21; n++) await guide.reply(ask(guide, "one", "@Котик " + n));
  await guide.reply(ask(guide, "two", "@Котик two"));
  guide.close();
  guide = open();
  const page = history(guide, "one");
  assert.equal(page.turns.length, 20);
  assert.ok(page.more);
  assert.equal(page.turns.at(-1).question, "@Котик 20");
  assert.deepEqual(Object.keys(page.turns[0]).sort(), ["action", "answer", "at", "id", "question"]);
  const first = history(guide, "one", page.turns[0].id);
  assert.equal(first.turns.length, 1);
  assert.equal(first.more, false);
  assert.equal(history(guide, "three").turns.length, 0);
  guide.handle("one", "/guide/forget", { owner: "two" });
  assert.equal(history(guide, "one").turns.length, 0);
  assert.equal(history(guide, "two").turns.length, 1);
  time += retention;
  assert.equal(history(guide, "two").turns.length, 0);
  guide.close();
  guide = open();
  time -= retention;
  assert.equal(history(guide, "two").turns.length, 0);
});

check("tickets expire, cannot be replayed and ordinary room text never reaches the model", async (t) => {
  const inputs = [];
  let time = Date.now();
  const guide = new HallGuide({
    filename: ":memory:",
    clock: () => time,
    brain: (data) => {
      inputs.push(data);
      return response;
    },
  });
  t.after(() => guide.close());
  const expired = ask(guide, "one");
  time += 15_001;
  await assert.rejects(guide.reply(expired), { status: 403 });
  await assert.rejects(guide.reply(ask(guide, "one", "Just chatting")), { status: 400 });
  assert.equal(inputs.length, 0);
  const once = ask(guide, "one");
  assert.deepEqual(await guide.reply(once), { message: response.message, action: "map" });
  await assert.rejects(guide.reply(once), { status: 403 });
  for (let n = 0; n < 5; n++) await guide.reply(ask(guide, "one", "@Котик " + n));
  assert.deepEqual(
    inputs.at(-1).history.map((h) => h.question),
    [0, 1, 2, 3].map((n) => "@Котик " + n)
  );
  await guide.reply(ask(guide, "two"));
  assert.equal(inputs.at(-1).history.length, 0);
  await guide.reply(ask(guide, "one", "@Котик Привет!", randomUUID()));
  assert.equal(inputs.at(-1).history.length, 0);
  time += 16 * 60_000;
  await guide.reply(ask(guide, "one"));
  assert.equal(inputs.at(-1).history.length, 0);
});

check("clearing during inference cancels the turn and invalidates outstanding tickets", async (t) => {
  let finish;
  const guide = new HallGuide({
    filename: ":memory:",
    brain: () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  });
  t.after(() => guide.close());
  const unused = ask(guide, "one");
  const pending = guide.reply(ask(guide, "one"));
  assert.throws(() => ask(guide, "one"), { status: 429 });
  guide.handle("one", "/guide/forget", {});
  finish(response);
  await assert.rejects(pending, { status: 409 });
  await assert.rejects(guide.reply(unused), { status: 403 });
  assert.equal(history(guide, "one").turns.length, 0);
});

check("only the local room process can redeem a ticket for a public answer", async (t) => {
  const guide = new HallGuide({ filename: ":memory:", brain: () => response });
  const listener = await listenForRoom(guide);
  t.after(async () => {
    await listener.close();
    guide.close();
  });
  const body = JSON.stringify(ask(guide, "one"));
  const request = (headers) =>
    fetch("http://127.0.0.1:" + listener.port + "/reply", { method: "POST", headers, body });
  const auth = { Authorization: "Bearer " + listener.key };
  assert.equal((await request({})).status, 403);
  assert.equal((await request({ ...auth, Origin: "http://127.0.0.1" })).status, 403);
  assert.equal(history(guide, "one").turns.length, 0);
  assert.deepEqual(await (await request(auth)).json(), { message: response.message, action: "map" });
  assert.equal((await request(auth)).status, 403);
  assert.equal(history(guide, "one").turns.length, 1);
});
