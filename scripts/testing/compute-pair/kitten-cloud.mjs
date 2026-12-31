import assert from "node:assert/strict";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { gpu } from "../../characters/guide-device.mjs";
import { computeClient } from "../../characters/compute-client.mjs";
import { runAgent } from "../../characters/compute-agent.mjs";
import { cloudGuide, guideManifest } from "../../gpu/cloud/guide.mjs";
import { sharedGpu } from "../../gpu/capacity.mjs";
import { MODEL, BUILD } from "../../teachers/model.mjs";
import { simulateRunpod } from "./runpod.mjs";
import { until } from "./peer.mjs";

function scripted(text) {
  return {
    async warm() {},
    async run() {
      return {
        result: {
          model: MODEL,
          done: true,
          response: JSON.stringify({ reply: text, action: "help", target: 1 }),
          prompt_eval_count: 100,
          eval_count: 24,
        },
      };
    },
  };
}

export async function cloudDrill(t, { p, guest, primaryPort }) {
  assert.ok(!sharedGpu(), "The drill uses separate disposable slots");
  const live = primaryPort !== undefined;
  const primary = live
    ? gpu({ model: MODEL, digest: BUILD, port: primaryPort })
    : scripted("A golden star followed a tiny boat.");
  const backup = await simulateRunpod(t, scripted("The star decided to call itself Nova."));
  const cloud = cloudGuide({ provider: backup.provider, workload: "synthetic-kitten", maxAttempts: 2 });
  // No changes to the dispatcher. It already chooses the fastest ready slot
  // with an outstanding poll and retries unaccepted offers on a different node.
  p.sql(
    "UPDATE installations SET manifest='" +
      guideManifest +
      "', forecast_ms=CASE id WHEN 'a' THEN 3500 ELSE 6500 END"
  );
  const stop = new AbortController();
  const workers = [];
  const failures = [];
  const route = [];
  const lost = Error("simulated loss before acceptance");
  let dropNext = false;
  let disconnected = false;
  const stats = [];
  const guard = () => {
    if (failures.length) throw failures[0];
  };

  async function connect(node, device) {
    const client = computeClient({ key: p[node], port: p.port });
    let polling = false;
    async function send(path, body, options) {
      const offer = path.endsWith("/offers");
      if (offer) polling = true;
      const response = await client(path, body, options);
      if (offer && response) {
        polling = false;
        if (node === "a" && dropNext) {
          dropNext = false;
          disconnected = true;
          throw lost;
        }
      }
      return response;
    }
    const observed = {
      ...device,
      async run(job, signal, transfer) {
        const input = JSON.parse(job.prompt);
        if (route.length > 0) assert.match(JSON.stringify(input.dialogue), /golden star/i);
        if (route.length === 2) assert.match(JSON.stringify(input.dialogue), /Nova/);
        const start = performance.now();
        const value = await device.run(job, signal, transfer);
        route.push(node);
        stats.push({
          worker: node === "a" ? (live ? "primary-ollama" : "primary-mock") : "runpod-mock",
          ms: Math.round(performance.now() - start),
          input: value.result.prompt_eval_count,
          output: value.result.eval_count,
          ...(value.vram ? { vramMiB: Math.round(value.vram / 1048576) } : {}),
        });
        return value;
      },
    };
    workers.push(
      runAgent({
        send,
        device: observed,
        model: MODEL,
        directory: join(p.directory, node),
        manifest: guideManifest,
        signal: stop.signal,
      }).catch((error) => {
        if (!stop.signal.aborted && error !== lost) failures.push(error);
      })
    );
    await until(
      () => {
        guard();
        return polling;
      },
      live ? 90000 : 6000,
      node + " ready"
    );
    // Allow the local long poll to reach the scheduler before submitting.
    await sleep(120);
    return () => polling;
  }

  const requests = [];
  const elapsed = [];
  async function say(message, expected) {
    const started = performance.now();
    const id = await guest.ask(message);
    requests.push(id);
    const reply = await guest.answer(id);
    guard();
    elapsed.push(Math.round(performance.now() - started));
    assert.equal(reply.guideReceipt, true, "expected a computed reply");
    assert.deepEqual(route, expected);
    guest.ack(reply);
    guest.ack(reply);
    await until(
      () => Number(p.sql("SELECT count(*) FROM receipts WHERE outcome='acknowledged'")) === requests.length,
      5000,
      "one ACK per reply",
      100
    );
    t.diagnostic(JSON.stringify({ ...stats.at(-1), chatMs: elapsed.at(-1) }));
  }

  try {
    const polling = await connect("a", primary);
    const backupPolling = await connect("b", cloud);
    await say("Tell a short story about a golden star.", ["a"]);
    assert.equal(backup.calls.length, 0);
    await until(polling, 3000, "primary available for another request");
    dropNext = true;
    await say("Give this star a new name.", ["a", "b"]);
    assert.ok(disconnected);
    assert.deepEqual(cloud.usage(), { submitted: 1, completed: 1, remaining: 1 });
    assert.equal(
      p.sql(
        "SELECT count(*) FROM attempts WHERE installation='a' AND reason='unaccepted' AND started_ms IS NULL"
      ),
      "1"
    );
    assert.equal(
      p.sql("SELECT count(*) FROM attempts WHERE installation='b' AND fence=2 AND started_ms IS NOT NULL"),
      "1"
    );
    // No DB edits, forced expiry or release of a live worker. Let its session lapse.
    await until(
      () => p.sql("SELECT count(*) FROM sessions WHERE installation='a' AND closed_ms IS NULL") === "0",
      22000,
      "expiry of lost session",
      400
    );
    await connect("a", primary);
    assert.ok(backupPolling() && cloud.available(), "fallback still eligible during recovery");
    await say("Where should Nova travel next? Keep it short.", ["a", "b", "a"]);
    const tip = await guest.answer(await guest.ask("Where are the mushrooms?"));
    assert.equal(tip.action, "forest");
    assert.equal((await guest.api("history")).turns.length, 4);
    guard();
    for (const id of requests) assert.equal(guest.replies.filter((r) => r.replyTo === id).length, 1);
    assert.equal(backup.calls.filter((op) => op === "run").length, 1);
    assert.equal(p.sql("SELECT count(*) FROM attempts"), "4");
    assert.equal(p.sql("SELECT count(*) FROM attempts WHERE ended_ms IS NULL"), "0");
    assert.equal(p.sql("SELECT count(*) FROM kitten_shadow.transfers WHERE kind='reserve'"), "3");
    assert.equal(p.sql("SELECT count(*) FROM kitten_shadow.orders WHERE state='captured'"), "3");
    const report = JSON.parse(p.sql("SELECT kitten_shadow.seal()"));
    assert.deepEqual(report.operators, [
      { operator: "owner-a", count: 2, net: 1800 },
      { operator: "owner-b", count: 1, net: 900 },
    ]);
    assert.equal(report.remaining, 4997000);
    assert.equal(report.fee, 300);
    t.diagnostic(
      "Orbit Kitten · A → Runpod simulator → A · 4 attempts, 3 ACKs, 3 captures, 1 free hint, no paid API calls"
    );
  } finally {
    stop.abort();
    await Promise.all(workers);
  }
}
