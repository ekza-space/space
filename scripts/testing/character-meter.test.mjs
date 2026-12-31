import assert from "node:assert/strict";
import { test } from "node:test";
import { NpcMeter } from "../characters/npc-meter.mjs";

const [major, minor] = process.versions.node.split(".").map(Number);
const supported = major >= 24 || (major === 23 && minor >= 4) || (major === 22 && minor >= 13);
const { DatabaseSync } = supported ? await import("node:sqlite") : {};
const check = (title, run) =>
  test(title, { skip: supported ? false : "NPC metering requires Node 22.13+ with node:sqlite" }, run);

const day = 86_400_000;
const now = day * 20000;
function setup(t) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  const meter = new NpcMeter(db);
  let i = 0;
  const add = (data = {}) =>
    meter.record({
      id: String(++i),
      at: now,
      nodeId: "a",
      nodeName: "A",
      model: "test",
      residentId: "kai",
      residentName: "Kai",
      author: "author-private",
      visitor: "visitor-private",
      status: "delivered",
      ms: 500,
      inputTokens: 10,
      outputTokens: 5,
      ...data,
    });
  return { db, add, meter, report: (time = now) => meter.report("a", time) };
}

check("a host receipt commits or rolls back with the turn and cannot settle twice", (t) => {
  const { db, add, report } = setup(t);
  db.exec("BEGIN IMMEDIATE");
  assert.equal(add({ id: "job" }), true);
  assert.equal(report().messages, 1);
  db.exec("ROLLBACK");
  assert.equal(report().messages, 0);
  assert.equal(add({ id: "job", prompt: "private", answer: "private" }), true);
  assert.equal(add({ id: "job", status: "failed", nodeId: "other" }), false);
  assert.throws(() => add({ status: "unknown" }));
  assert.throws(() => add({ inputTokens: -1 }));
  assert.equal(report().messages, 1);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM npc_usage").get().n, 1);
  assert.doesNotMatch(JSON.stringify(report()), /private|visitor-private|author-private/);
  const fields = db
    .prepare("PRAGMA table_info(npc_usage)")
    .all()
    .map((row) => row.name);
  assert.doesNotMatch(fields.join(" "), /prompt|question|response|answer|message|snapshot/);
});

check("only delivered replies count toward reach, while measured rejected work still costs tokens", (t) => {
  const { add, report, meter } = setup(t);
  add({ at: now - 10, residentName: "Earlier name" });
  add({ ms: 1500 });
  add({ visitor: "second", residentId: "lumi", residentName: "Lumi", ms: 1000 });
  add({ status: "discarded", visitor: "third", ms: 20000 });
  add({ status: "failed", visitor: "fourth", ms: 30000, inputTokens: null, outputTokens: null });
  add({ status: "busy", visitor: "fifth", ms: 60000 });
  add({ nodeId: "other", nodeName: "Second", visitor: "sixth", ms: 60000 });
  assert.deepEqual(report(), {
    messages: 3,
    visitors: 2,
    residents: 2,
    inputTokens: 40,
    outputTokens: 20,
    failed: 1,
    discarded: 1,
    busy: 1,
    avgMs: 1000,
    p95Ms: 1500,
    load: 50,
    eligible: 3,
    byResident: [
      { id: "kai", name: "Kai", visitors: 1, messages: 2, inputTokens: 30, outputTokens: 15 },
      { id: "lumi", name: "Lumi", visitors: 1, messages: 1, inputTokens: 10, outputTokens: 5 },
    ],
  });
  assert.equal(meter.report("other", now).messages, 1);
  assert.equal(meter.report("other", now).load, 100);
});

check(
  "eligible interactions deduplicate a profile per resident per UTC day and exclude self-promotion",
  (t) => {
    const { add, report } = setup(t);
    add({ at: now - 1 });
    add();
    add();
    add({ visitor: "a" });
    add({ visitor: "author-private" });
    add({ residentId: "lumi", residentName: "Lumi" });
    assert.equal(report().messages, 6);
    assert.equal(report().visitors, 3);
    assert.equal(report().eligible, 3);
    assert.equal(report().byResident[0].messages, 1);
  }
);

check("service time clips old work and merges overlaps, p95 uses nearest rank", (t) => {
  const { add, report } = setup(t);
  add({ at: now - 55_000, ms: 20_000 });
  add({ at: now - 50_000, ms: 7000 });
  add({ at: now - 51_000, ms: 1000 });
  add({ at: now - 5_000, ms: 5000 });
  for (let i = 0; i < 16; i++) add({ at: now - 90_000 });
  assert.equal(report().p95Ms, 7000);
  assert.equal(report().load, 25);
  assert.equal(report(now + 60_000).load, 0);
});

check("history is scoped to the window and remembers offline models until pruning", (t) => {
  const { add, meter, db, report } = setup(t);
  add({ at: now - 30 * day, nodeId: "expired" });
  add({ at: now - 30 * day + 1 });
  add({ at: now - 1000, nodeId: "b", nodeName: "B" });
  add({ nodeName: "Renamed", model: "model2" });
  add({ at: now + 5, nodeId: "future" });
  assert.deepEqual(meter.list(now), [
    { id: "a", name: "Renamed", model: "model2" },
    { id: "b", name: "B", model: "test" },
  ]);
  assert.equal(report().messages, 2);
  assert.equal(report(now + 1).messages, 1);
  meter.prune(now);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM npc_usage").get().n, 4);
  meter.prune(now + 30 * day + 5);
  assert.deepEqual(meter.list(now + 30 * day + 5), []);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM npc_usage").get().n, 0);
});

check("an operator sees recent character breakdowns and complete totals", (t) => {
  const { add, report } = setup(t);
  for (let n = 0; n < 40; n++) add({ at: now - n, residentId: String(n), residentName: "Hero " + n });
  assert.equal(report().residents, 40);
  assert.equal(report().byResident.length, 12);
  assert.equal(report().byResident.at(-1).name, "Hero 11");
});

check("polling respects writes, rollbacks, clock changes and independent caller copies", (t) => {
  const { add, report, db } = setup(t);
  add();
  add({ at: now + 5 });
  const first = report();
  first.byResident[0].messages = 300;
  assert.equal(report(now + 1).byResident[0].messages, 1);
  assert.equal(report(now + 5).messages, 2);
  assert.equal(report(now).messages, 1);
  db.exec("BEGIN");
  add();
  assert.equal(report().messages, 2);
  db.exec("ROLLBACK");
  assert.equal(report().messages, 1);
  add();
  assert.equal(report().messages, 2);
});

check("an author sees aggregate work across computers without learning who talked to the hero", (t) => {
  const { meter, add } = setup(t);
  add({});
  add({ nodeId: "b" });
  add({ nodeId: "b", visitor: "other", status: "discarded" });
  add({ residentId: "another" });
  add({ author: "not-the-owner" });
  const summary = meter.authorReport("author-private", "kai", now);
  assert.deepEqual(summary, { messages: 2, visitors: 1, inputTokens: 30, outputTokens: 15 });
  assert.equal(meter.authorReport("author-private", "kai", now + 30 * day).messages, 0);
});
