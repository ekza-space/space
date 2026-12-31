import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { withKepos } from "../characters/encounter.mjs";
import { createGuideBrain } from "../characters/guide-brain.mjs";

const [major, minor] = process.versions.node.split(".").map(Number);
const sql = major >= 24 || (major === 23 && minor >= 4) || (major === 22 && minor >= 13);
const { HallGuide, listenForRoom } = sql ? await import("../characters/guide.mjs") : {};
const binary =
  process.env.EKZA_NPC_BINARY ??
  ["dev-os", "Kepos"]
    .map((dir) =>
      fileURLToPath(
        new URL("../../../../" + dir + "/tools/kepos-core/target/release/kepos-npc", import.meta.url)
      )
    )
    .find(existsSync);
const native = binary && binary !== "off" ? false : "Needs the optional local Kepos CLI";
const model = "gemma3:4b";
const turn = { lang: "ru", message: "@Котик Сочини историю про тигра." };
const valid = { reply: "Ветерок нашёл свой первый портал!", action: "help", target: 1 };
const completion = {
  model,
  done: true,
  response: JSON.stringify(valid),
  prompt_eval_count: 100,
  eval_count: 24,
};

test("deployed guide keeps navigation local and never advertises pilot-only destinations", async () => {
  let calls = 0;
  const guide = createGuideBrain({
    binary: "/missing/cli",
    model,
    generate: async () => {
      calls++;
      return completion;
    },
  });
  for (const [lang, message, action] of [
    ["ru", "@Котик Где грибы?", "forest"],
    ["ru", "@Котик Как создать персонажа?", "map"],
    ["en", "@Kitten How do credits work?", "map"],
    ["zh", "@小猫，机房在哪里？", "map"],
    ["en", "@Kitten How to start?", "map"],
    ["ru", "@Котик Как поставить диван?", "planets"],
  ]) {
    const row = await guide({ lang, message });
    assert.equal(row.action, action);
    assert.doesNotMatch(row.message, /студи\p{L}* гер|эскиз|кредит|workshop|character studio|credits|机房/iu);
    assert.equal(row.engine, undefined);
  }
  assert.equal((await guide(turn)).topic, "offline");
  assert.equal(calls, 0);
  assert.throws(() => createGuideBrain({ binary: "kepos-npc", model }), /absolute/);
  assert.equal(
    (await createGuideBrain()({ lang: "ru", message: "Как создать персонажа?" })).action,
    "characters"
  );
});

test("native deadline also interrupts a stalled provider", async () => {
  let aborted = false;
  await assert.rejects(
    withKepos(
      process.execPath,
      (_call, signal) =>
        new Promise(() => {
          signal.addEventListener("abort", () => {
            aborted = true;
          });
        }),
      25
    ),
    /timeout/
  );
  assert.equal(aborted, true);
});

test(
  "real Kepos prompt uses only the visitor's last four exchanges and validates the decision",
  { skip: native },
  async () => {
    const calls = [];
    const guide = createGuideBrain({
      binary,
      model,
      generate: async (job, signal) => {
        assert.ok(signal instanceof AbortSignal);
        calls.push(job);
        return completion;
      },
    });
    const history = Array.from({ length: 5 }, (_, i) => ({
      question: "@Котик вопрос " + i,
      answer: "ответ " + i,
      ticket: "private",
      owner: "private",
    }));
    const result = await guide({ ...turn, history });
    assert.deepEqual(result, {
      topic: "conversation",
      message: valid.reply,
      engine: "kepos",
      model,
      inputTokens: 100,
      outputTokens: 24,
    });
    assert.equal(calls.length, 1);
    const { format, prompt } = calls[0];
    const data = JSON.parse(prompt);
    assert.doesNotMatch(prompt, /private|@Котик|вопрос 0/);
    assert.equal(data.self.profile.name, "Orbit Kitten");
    assert.equal(data.visitorMessage, "Сочини историю про тигра.");
    assert.equal(data.visitor.trust, 75);
    assert.deepEqual(
      data.dialogue,
      [1, 2, 3, 4].flatMap((n) => [{ visitor: "вопрос " + n }, { you: "ответ " + n }])
    );
    assert.deepEqual(format.properties.target.enum, [1]);
    assert.equal(format.additionalProperties, false);
    assert.equal(calls[0].options.num_predict, 192);
  }
);

test(
  "native rejection and public filters preserve usage without exposing unsafe output or social actions",
  { skip: native },
  async () => {
    for (const change of [
      { target: 0 },
      { action: "forest" },
      { extra: "private" },
      { reply: "Привет! https://example.com" },
      { reply: "Go to the Character Studio." },
      { reply: "Я уже перевёл деньги." },
      { reply: "输入密码。" },
      { reply: "Лучше потратить 20 кредитов." },
    ]) {
      let calls = 0;
      const guide = createGuideBrain({
        model,
        binary,
        generate: async () => {
          calls++;
          return { ...completion, response: JSON.stringify({ ...valid, ...change }) };
        },
      });
      const result = await guide(turn);
      assert.equal(calls, 1);
      assert.equal(result.topic, "filtered");
      assert.equal(result.action, undefined);
      assert.equal(result.engine, undefined);
      assert.deepEqual([result.inputTokens, result.outputTokens], [100, 24]);
    }
    for (const bad of [
      { model: "other" },
      { done: false },
      { done_reason: "length" },
      { eval_count: 193 },
      { prompt_eval_count: -1 },
    ]) {
      const result = await createGuideBrain({
        model,
        binary,
        generate: async () => ({ ...completion, ...bad }),
      })(turn);
      assert.equal(result.topic, "offline");
      assert.equal(result.model, undefined);
    }
  }
);

test(
  "the private listener authenticates browser callbacks, bounds jobs and isolates worker traffic",
  { skip: !sql },
  async (t) => {
    const key = randomBytes(32).toString("hex");
    const calls = [];
    const service = await listenForRoom(
      {},
      {
        key,
        browser: async (path, owner, body) => {
          calls.push([path, owner, body]);
          return { ok: true };
        },
      }
    );
    t.after(() => service.close());
    const post = (path, body = {}, headers = {}) =>
      fetch("http://127.0.0.1:" + service.port + path, {
        method: "POST",
        headers: { authorization: "Bearer " + key, ...headers },
        body: JSON.stringify({ owner: "visitor", body }),
      });
    assert.equal((await post("/guide/worker", {}, { authorization: "Bearer invalid" })).status, 403);
    assert.equal((await post("/guide/forget", {}, { origin: "https://example.com" })).status, 403);
    assert.equal((await post("/guide/other")).status, 403);
    assert.equal((await post("/guide/history", null)).status, 400);
    assert.equal((await post("/guide/history", { test: "字".repeat(1500) })).status, 413);
    assert.equal((await post("/guide/worker", { test: "字".repeat(7000) })).status, 413);
    assert.equal(calls.length, 0);
    for (const path of ["/guide/ticket", "/guide/history", "/guide/forget", "/guide/worker"]) {
      const body = path === "/guide/worker" ? { data: "x".repeat(12000) } : {};
      assert.deepEqual(await (await post(path, body)).json(), { ok: true });
      assert.deepEqual(calls.at(-1), [path, "visitor", body]);
    }
  }
);

test(
  "private engine marker and token accounting stay out of public history; a new visit has no memory",
  { skip: !sql || native },
  async (t) => {
    const dir = mkdtempSync(join(tmpdir(), "ekza-guide-kepos-"));
    const filename = join(dir, "hall.sqlite");
    const jobs = [];
    const guide = new HallGuide({
      filename,
      brain: createGuideBrain({
        model,
        binary,
        generate: async (job) => {
          jobs.push(JSON.parse(job.prompt));
          return completion;
        },
      }),
    });
    const listener = await listenForRoom(guide, {
      browser: (path, owner, body) => guide.handle(owner, path, body),
    });
    t.after(async () => {
      await listener.close();
      guide.close();
      rmSync(dir, { recursive: true, force: true });
    });
    const post = async (path, payload) => {
      const response = await fetch("http://127.0.0.1:" + listener.port + path, {
        method: "POST",
        headers: { authorization: "Bearer " + listener.key },
        body: JSON.stringify(payload),
      });
      assert.equal(response.status, 200);
      return response.json();
    };
    const visit = randomUUID();
    for (const [owner, id, expected] of [
      ["a", visit, 0],
      ["a", visit, 2],
      ["b", visit, 0],
      ["a", randomUUID(), 0],
    ]) {
      const { ticket } = await post("/guide/ticket", { owner, body: { visit: id } });
      const result = await post("/reply", { ...turn, ticket, messageId: randomBytes(16).toString("hex") });
      assert.deepEqual(result, { message: valid.reply, engine: "kepos" });
      assert.equal(jobs.at(-1).dialogue.length, expected);
    }
    const history = await post("/guide/history", { owner: "a", body: {} });
    assert.equal(history.turns.length, 3);
    assert.doesNotMatch(JSON.stringify(history), /kepos|engine|inputTokens|outputTokens|model/);
    const { DatabaseSync } = await import("node:sqlite");
    const db = new DatabaseSync(filename, { readOnly: true });
    try {
      assert.equal(
        db
          .prepare(
            "SELECT count(*) AS n FROM turns WHERE topic='kepos' AND inputTokens=100 AND outputTokens=24"
          )
          .get().n,
        4
      );
    } finally {
      db.close();
    }
  }
);
