// Run three real, consented conversations and one burst against a single
// worker. The room, account keys, assignments and counters live in memory.
import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { setTimeout as sleep } from "node:timers/promises";
import { ComputePool } from "./compute.mjs";
import { createGateway } from "./gateway.mjs";
import { createWorker } from "./worker.mjs";
import { createEncounter } from "./encounter.mjs";
import { Residents } from "./residents.mjs";

const model = process.env.EKZA_MODEL || "gemma3:4b";
const pool = new ComputePool();
const residents = new Residents({
  filename: ":memory:",
  pool,
  encounter: createEncounter(),
});
const server = createServer();
const node = { id: "smoke-operator", name: "Test node", model };
try {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const origin = "http://127.0.0.1:" + server.address().port;
  const gateway = createGateway({ pool, origin, residents, roomsEnabled: true });
  server.on("request", (req, res) => gateway.middleware(req, res, () => res.writeHead(404).end()));
  const poll = createWorker({
    EKZA_NODE_KEY: gateway.pair(node.id),
    EKZA_URL: origin,
    EKZA_NODE_NAME: node.name,
    EKZA_NPC_ONLY: "1",
    EKZA_NPC_SLOTS: "3",
    EKZA_MODEL: model,
    EKZA_OLLAMA_PORT: process.env.EKZA_OLLAMA_PORT,
  });
  await poll();
  const heroes = ["Луми", "Кай", "Мира"].map((name, i) => {
    const state = residents.handle("author-" + i, "/resident/send", {
      node,
      profile: {
        name,
        role: "Проводник по мирам",
        goal: "Показать гостям звёздное небо.",
        avatar: "kitten",
        drive: "learn",
        style: "concise",
        curiosity: 82,
        empathy: 70,
        resolve: 40,
      },
    });
    return state.mine[0];
  });
  const ask = ({ id, revision, power }, visitor) =>
    residents
      .handle(visitor, "/resident/talk", {
        id,
        revision,
        consent: power.binding,
        message: "Как тебя зовут и что ты ищешь? Ответь кратко.",
        lang: "ru",
        action: "ask",
      })
      .then((page) => page.turns.at(-1));
  async function processTurn(turn) {
    let done = false;
    const complete = turn.finally(() => {
      done = true;
    });
    const [result] = await Promise.all([
      complete,
      (async () => {
        while (!done) {
          await poll();
          if (!done) await sleep(60);
        }
      })(),
    ]);
    assert.notEqual(
      result.engine,
      "rules",
      "No valid model reply. Check the installed model and the worker."
    );
    assert.ok(result.inputTokens > 0 && result.outputTokens > 0);
    return result;
  }

  for (const [i, hero] of heroes.entries()) {
    const response = await processTurn(ask(hero, "guest-" + i));
    console.log(hero.profile.name, response.engine, response.inputTokens, response.outputTokens);
  }
  // Withhold pickup until both competing turns have observed a busy node.
  const fourth = ask(heroes[0], "guest-0");
  const deadline = Date.now() + 2000;
  while (!pool.npcNodes()[0]?.busy && Date.now() < deadline) await sleep(10);
  assert.ok(pool.npcNodes()[0]?.busy);
  const skipped = await Promise.all([ask(heroes[1], "guest-1"), ask(heroes[2], "guest-2")]);
  assert.ok(skipped.every((row) => row.engine === "rules" && row.inputTokens === null));
  await processTurn(fourth);
  const [{ stats, used }] = residents.handle(node.id, "/resident/fleet", {}).nodes;
  assert.deepEqual(
    [used, stats.residents, stats.messages, stats.visitors, stats.eligible, stats.busy],
    [3, 3, 4, 3, 3, 2]
  );
  const { byResident, ...totals } = stats;
  console.log(model, totals);
} finally {
  pool.disconnect(node.id);
  server.close();
  server.closeAllConnections();
  residents.close();
}
