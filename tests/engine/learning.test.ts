import { test } from "node:test";
import assert from "node:assert/strict";
import {
  courseKey,
  LearningSlot,
  loadLocal,
  readActivity,
  readGrant,
  reconcile,
  RevisionConflict,
  type Checkpoint,
  type Local,
  type Request,
  type SyncStatus,
} from "../../src/features/game-portals/learning";
import { parseRegistry } from "../../src/features/game-portals/registry";
import { kidsRoute } from "../../src/features/kids/session";

import { courses } from "../../src/features/kids/courses";
const maths = courses.math;

const grant = {
  ...maths.app,
  permissions: ["save.self", "progress.self", "practice.append"],
  placements: ["kids"],
};
const progress = { completed: 1, total: 12, active: false, resume: "Compare" };
const practice = { attemptId: "12345678-9abc-4def-b012-345678912345", lesson: "add-5", correct: 5 };
const value = { solved: 5 };
const local = (): Local => ({ revision: 0, pending: [], value: null, progress: null });
const checkpoint: Checkpoint = { revision: 1, value, progress };

test("only explicit, active, reviewed grants place an extra course in Kids", () => {
  const entry = {
    id: "extra",
    mode: "frame",
    title: "Test",
    listed: true,
    releaseId: "a".repeat(64),
    manifest: "https://raw.githubusercontent.com/a/b/" + "0".repeat(40) + "/manifest.json",
  };
  const catalog = { version: 1, entries: [entry] };
  assert.equal(parseRegistry(catalog)[0].app, undefined);
  const approved = { ...catalog, entries: [{ ...entry, app: grant }] };
  assert.deepEqual(parseRegistry(approved)[0].app, maths.app);
  assert.deepEqual(parseRegistry({ ...approved, revokedReleaseIds: [entry.releaseId] }), []);
  for (const change of [
    { units: 0 },
    { steps: 101 },
    { placements: ["all"] },
    { permissions: ["save.self"] },
    { schemaVersion: 2 },
    { permissions: [...grant.permissions, "network"] },
    { url: "https://bad.example" },
  ]) {
    assert.throws(() => readGrant({ ...grant, ...change }));
  }
  assert.deepEqual(kidsRoute("#kids/app/extra", "1"), { app: "extra" });
  assert.equal(kidsRoute("#kids/app/extra", "2"), undefined);
  assert.equal(kidsRoute("#kids/app/extra?url=x", "1"), undefined);
});

test("the frame can report an attempt, never its account or destination", () => {
  const report = readActivity(maths.app, {
    progress: { ...progress, user: "fake" },
    practice: { ...practice, admin: true },
    accountId: "other",
    expectedRevision: 0,
  });
  assert.deepEqual(report, { progress, practice });
  for (const data of [
    {},
    { progress: { ...progress, total: 42 } },
    { progress: { ...progress, completed: 13 } },
    { progress: { ...progress, resume: "bad\u202e" } },
    { progress, practice: { ...practice, correct: 6 } },
    { progress, practice: { ...practice, lesson: "../x" } },
    { progress, practice: { ...practice, attemptId: "xx" } },
  ])
    assert.throws(() => readActivity(maths.app, data));
});

test("legacy maths can be opened by the original guest only, without modifying the existing save", () => {
  const saved = new Map([["ekza.kids.math.v1", JSON.stringify(value)]]);
  const old = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => saved.get(key),
      setItem: (key: string, val: string) => saved.set(key, val),
    },
  });
  try {
    assert.deepEqual(loadLocal(maths).value, value);
    assert.equal(loadLocal(maths, "account").value, null);
    assert.equal(loadLocal({ ...maths, source: "another/source" }).value, null);
    const slot = new LearningSlot(maths, courseKey(maths), local(), undefined, () => {});
    slot.save(value, { progress });
    assert.deepEqual(loadLocal(maths).progress, progress);
    assert.deepEqual(loadLocal(maths).pending, []);
    assert.deepEqual(JSON.parse(saved.get("ekza.kids.math.v1")!), value);
    assert.throws(() => slot.save([value], { progress }));
    assert.notEqual(courseKey(maths, "a"), courseKey(maths, "b"));
    assert.notEqual(courseKey(maths), courseKey(maths, "guest"));
  } finally {
    if (old) Object.defineProperty(globalThis, "localStorage", old);
    else Reflect.deleteProperty(globalThis, "localStorage");
  }
});

test("a lost acknowledgement replays the original attempt id and revision exactly once", async () => {
  const state = local();
  state.pending.push({ value, progress, practice });
  const reply: Request = async (body) => {
    assert.deepEqual(body, { value, progress, practice, expectedRevision: 0 });
    return checkpoint;
  };
  await reconcile(state, checkpoint, reply);
  assert.deepEqual(state.pending, []);
  assert.equal(state.revision, 1);
});

test("a different device's save cannot be replaced without an explicit decision", async () => {
  const state = local();
  state.pending.push({ value, progress });
  const fail: Request = async () => {
    throw new RevisionConflict();
  };
  await assert.rejects(reconcile(state, checkpoint, fail), RevisionConflict);
  assert.equal(state.pending.length, 1);
  assert.equal(state.revision, 0);
  const statuses: SyncStatus[] = [];
  const slot = new LearningSlot(maths, "test", state, fail, (s) => statuses.push(s));
  await slot.flush();
  assert.equal(statuses[statuses.length - 1], "conflict");
  assert.equal(state.revision, 0);
});

test("rapid answers coalesce without losing a lesson or sending parallel requests", async () => {
  const state = local();
  const calls: number[] = [];
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const slot = new LearningSlot(
    maths,
    "test",
    state,
    async (body) => {
      calls.push(body!.expectedRevision);
      if (body!.expectedRevision === 0) await gate;
      if (body!.expectedRevision === 1) assert.deepEqual(body!.practice, practice);
      return { ...checkpoint, revision: body!.expectedRevision + 1 };
    },
    () => {}
  );
  slot.save({ step: 1 }, { progress });
  slot.save({ step: 2 }, { progress });
  slot.save(value, { progress, practice });
  slot.save({ step: 0 }, { progress });
  assert.deepEqual(calls, [0]);
  release();
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.deepEqual(calls, [0, 1, 2]);
  assert.equal(state.pending.length, 0);
});
