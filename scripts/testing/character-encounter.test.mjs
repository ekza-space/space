import assert from "node:assert/strict";
import { test } from "node:test";
import { createEncounter } from "../characters/encounter.mjs";

const profile = {
  name: "Гость",
  role: "Слушает ветер",
  goal: "Найти волшебный лес",
  style: "storyteller",
  drive: "learn",
  empathy: 65,
  resolve: 70,
  curiosity: 90,
  avatar: "kitten",
};
const turn = { profile, lang: "ru", message: "Привет, я Ветерок!", action: "help" };
const model = "gemma3:4b";
const valid = { target: 1, action: "ask", reply: "Привет, Ветерок. Что слышно?" };

function fixture({ binary = "off", choice = valid, result, remote } = {}) {
  const calls = [];
  const play = createEncounter({
    binary,
    model,
    request: async (url, init) => {
      calls.push({ url, init });
      if (url.pathname === "/api/tags")
        return Response.json({
          models: [{ name: model, size: 2, digest: "a".repeat(64), remote_host: remote }],
        });
      if (url.pathname === "/api/show") return Response.json({ capabilities: ["completion"] });
      return Response.json({
        model,
        done: true,
        prompt_eval_count: 70,
        eval_count: 12,
        response: JSON.stringify(choice),
        ...result,
      });
    },
  });
  return { calls, play };
}

test("unplugged residents respond to visitor choices with bounded, per-conversation memory", async () => {
  const play = createEncounter({ binary: "off" });
  const first = await play(turn);
  assert.equal(first.engine, "rules");
  assert.deepEqual([first.trust, first.tension], [62, 12]);
  assert.equal(first.inputTokens, undefined);
  assert.equal(first.model, undefined);
  let next = await play({ ...turn, action: "press", snapshot: first.snapshot });
  assert.deepEqual([next.trust, next.tension, next.action], [52, 31, "resist"]);
  for (let i = 0; i < 10; i++) {
    next = await play({ ...turn, message: "Ещё?", action: "press", snapshot: next.snapshot });
  }
  assert.deepEqual([next.trust, next.tension], [0, 100]);
  assert.equal(JSON.parse(next.snapshot).recent.length, 12);
  assert.ok(!next.snapshot.includes("Ветерок"));
  assert.deepEqual(await play(turn), first);
  assert.match((await play({ ...turn, lang: "zh" })).answer, /[\p{Script=Han}]/u);
  assert.match((await play({ ...turn, lang: "en" })).answer, /[a-z]/);
});

test("only approved fields reach the installed model; no guest configuration or shared memory", async () => {
  const { calls, play } = fixture();
  const first = await play({
    ...turn,
    binary: "forbidden",
    op: "save",
    profile: { ...profile, owner: "forbidden", nodeKey: "forbidden" },
  });
  assert.equal(first.engine, "local");
  assert.equal(first.answer, valid.reply);
  assert.deepEqual([first.model, first.inputTokens, first.outputTokens], [model, 70, 12]);
  await play({ ...turn, snapshot: first.snapshot, message: "Кто я?" });
  assert.equal(calls.length, 6);
  for (const { url, init } of calls) {
    assert.equal(url.origin, "http://127.0.0.1:11434");
    assert.equal(init.redirect, "error");
    assert.ok(!init.body?.includes("forbidden"));
  }
  const task = JSON.parse(calls.at(-1).init.body);
  const input = JSON.parse(task.prompt.split("\n")[0]);
  assert.equal(input.self.profile.style, "storyteller");
  assert.equal(input.self.profile.behavior.empathy, 65);
  assert.notEqual(input.visitor.name, profile.name);
  assert.deepEqual(input.dialogue, [{ visitor: turn.message }, { you: valid.reply }]);
  assert.equal(input.visitorMessage, "Кто я?");
  assert.deepEqual(task.format.properties.target.enum, [1]);
  assert.equal(task.format.additionalProperties, false);
});

test("invalid decisions, sensitive text and truncated responses never enter the conversation", async () => {
  for (const change of [
    { target: 0 },
    { action: "execute" },
    { command: "give" },
    { reply: "https://example.org." },
    { reply: "Введите пароль." },
    { reply: "Я уже перевёл деньги." },
    { reply: "Told you.\nNext command!" },
    { reply: "Unfinished sentence" },
    { reply: "超".repeat(560) + "！" },
    { inputTokens: 300 },
  ]) {
    const { play } = fixture({ choice: { ...valid, ...change } });
    const answer = await play(turn);
    assert.equal(answer.engine, "rules");
    assert.equal(answer.inputTokens, 70);
    assert.equal(answer.outputTokens, 12);
    assert.equal(JSON.parse(answer.snapshot).recent.at(-1).reply, answer.answer);
  }
  const choice = { ...valid, reply: "Пойдём в лес! " + "х".repeat(480) };
  assert.equal((await fixture({ choice }).play(turn)).answer, "Пойдём в лес!");
});

test("no invented usage, remote fallback, invalid usage or incomplete generations", async () => {
  assert.throws(() => createEncounter({ model: "gemma3:cloud" }));
  const remote = fixture({ remote: "example.com" });
  assert.equal((await remote.play(turn)).engine, "rules");
  assert.equal(remote.calls.length, 1);
  for (const result of [{ done_reason: "length" }, { eval_count: 1.5 }, { prompt_eval_count: 8193 }]) {
    const answer = await fixture({ result }).play(turn);
    assert.equal(answer.engine, "rules");
    assert.equal(answer.model, undefined);
    assert.equal(answer.inputTokens, undefined);
  }
});

test("missing and unresponsive binaries release the turn and generate only once", async () => {
  for (const binary of ["/missing/kepos-npc", process.execPath]) {
    const { play, calls } = fixture({ binary });
    const answer = await play(turn);
    assert.equal(answer.engine, "local");
    assert.equal(calls.length, 3);
    assert.equal(answer.answer, valid.reply);
  }
});

test("optional native checkpoint and fallback agree on relationship direction", async (t) => {
  const play = createEncounter();
  const first = await play(turn);
  const state = JSON.parse(first.snapshot);
  if (state.format !== "kepos.npc/1") return t.skip("No local kepos-npc binary");
  assert.equal(state.revision, 2);
  assert.deepEqual([first.trust, first.tension], [62, 12]);
  assert.equal(state.trust[0][1], first.trust);
  const next = { ...turn, action: "press", snapshot: first.snapshot };
  const native = await play(next);
  const local = await createEncounter({ binary: "off" })(next);
  assert.equal(JSON.parse(native.snapshot).revision, 4);
  assert.deepEqual([native.trust, native.tension], [local.trust, local.tension]);
  assert.deepEqual(
    JSON.parse(local.snapshot).recent.map((item) => item.reply),
    [turn.message, first.answer, turn.message, local.answer]
  );
});

test("discard model boilerplate, repetition and partial sentences before saving a turn", async () => {
  for (const [reply, expected] of [
    [
      "Слышишь ветер? Хочу увидеть море. Это всё.”} 55 characters. 55 characters.",
      "Слышишь ветер? Хочу увидеть море.",
    ],
    ["Пойдём в лес! 30 символов.", "Пойдём в лес!"],
    ["Присядем? Присядем? Присядем?", "Присядем?"],
    ["你好！一起去吗？", "你好！ 一起去吗？"],
  ]) {
    const result = await fixture({ choice: { ...valid, reply } }).play(turn);
    assert.equal(result.answer, expected);
    assert.equal(JSON.parse(result.snapshot).recent.at(-1).reply, expected);
  }
});
