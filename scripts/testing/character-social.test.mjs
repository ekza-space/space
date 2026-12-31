import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import ts from "typescript";
import { exchange } from "../characters/social.mjs";

// Exercise the browser's real dictionary on Node versions without TS imports.
const source = readFileSync(new URL("../../src/features/characters/socialLines.ts", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 },
});
const { socialLine } = await import("data:text/javascript;charset=utf-8," + encodeURIComponent(outputText));

const scout = Object.freeze({ drive: "learn", curiosity: 95, empathy: 65, resolve: 35 });
const host = Object.freeze({ drive: "bond", curiosity: 60, empathy: 90, resolve: 30 });
const captain = Object.freeze({ drive: "lead", curiosity: 25, empathy: 5, resolve: 100 });

test("one exchange changes each recipient’s view of the speaker according to their own traits", () => {
  const first = exchange(scout, host);
  assert.deepEqual(first, {
    count: 1,
    a: { trust: 62, tension: 12, action: "ask", line: "hello.a.ask" },
    b: { trust: 54, tension: 18, action: "help", line: "hello.b.help" },
  });
  const rivals = exchange(captain, captain);
  assert.deepEqual([rivals.a.action, rivals.a.trust, rivals.b.tension], ["press", 38, 39]);
  const next = exchange(scout, host, first);
  assert.equal(next.count, 2);
  assert.ok(next.a.trust > first.a.trust);
  assert.ok(next.a.trust - first.a.trust < 12);
  assert.equal(first.a.trust, 62);
});

test("meeting actions are reproducible without names, instructions or private dialogue", () => {
  const privateFields = {
    name: "secret label",
    role: "private words",
    goal: "private goals",
    snapshot: "private history",
  };
  let state;
  for (let n = 1; n <= 12; n++) {
    const expected = exchange(host, scout, state);
    const replay = exchange(
      { ...host, ...privateFields },
      { ...scout, ...privateFields },
      state && JSON.parse(JSON.stringify(state))
    );
    assert.deepEqual(replay, expected);
    assert.equal(expected.count, n);
    assert.doesNotMatch(JSON.stringify(replay), /private|secret/);
    state = expected;
  }
});

test("repeated visits vary the destination, repair disagreements and build familiarity", () => {
  const conversations = new Set();
  const topics = new Set();
  for (const a of [host, scout, captain])
    for (const b of [host, scout, captain]) {
      let state, prior;
      for (let i = 0; i < 100; i++) {
        const next = exchange(a, b, state);
        const topic = next.a.line.split(".")[0];
        assert.notEqual(topic, prior);
        assert.equal(next.b.line.split(".")[0], topic);
        assert.equal(topic === "hello", i === 0);
        for (const row of [next.a, next.b]) {
          assert.ok(Number.isInteger(row.trust) && row.trust > 0 && row.trust < 100);
          assert.ok(Number.isInteger(row.tension) && row.tension >= 0 && row.tension <= 100);
        }
        if (next.a.action === "reconcile") assert.ok(next.b.tension <= (state?.b.tension ?? 20));
        conversations.add(next.a.line + " " + next.b.line);
        topics.add(topic);
        prior = topic;
        state = next;
      }
    }
  assert.ok(topics.has("truce") && topics.has("crew"));
  assert.ok(conversations.size > 50);
});

test("all public line pairs are short and localized, with no arbitrary text fallback", () => {
  for (const topic of [
    "hello",
    "chart",
    "light",
    "guests",
    "trail",
    "piano",
    "forest",
    "chess",
    "crew",
    "truce",
  ]) {
    for (const speaker of ["a", "b"])
      for (const action of ["ask", "help", "press", "resist", "reconcile"]) {
        const key = [topic, speaker, action].join(".");
        for (const [lang, script] of [
          ["ru", /[а-яё]/i],
          ["en", /[a-z]/i],
          ["zh", /\p{Script=Han}/u],
        ]) {
          const phrase = socialLine(key, lang);
          assert.match(phrase, script, key);
          assert.ok(phrase.length <= 30, key);
          assert.doesNotMatch(phrase, /[<>@\r\n]/);
        }
      }
  }
  for (const key of ["visitor text", "__proto__", "constructor", ""]) assert.equal(socialLine(key, "ru"), "");
});
