import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { computeClient, profile } from "../../characters/compute-client.mjs";
import { bind, launch, until } from "./peer.mjs";

const newId = () => randomUUID().replaceAll("-", "");
const marker = "pair-test-" + newId();

async function submit(send, index, language) {
  const turn = newId();
  const start = performance.now();
  const { job_id } = await send(
    "jobs",
    {
      turn_id: turn,
      subject_ref: "orbit-kitten",
      author_ref: "studio-1",
      profile,
      policy_version: 7,
      budget_ms: 15000,
      expires_at: new Date(Date.now() + 15000).toISOString(),
      input: {
        system:
          "You are Orbit Kitten. Reply in " +
          language +
          ' in under ten words. Return only one line of JSON like {"reply":"Welcome!","action":"help","target":1}.',
        prompt: "Greet visitor " + index + " in the portal hall. Reference code (do not repeat): " + marker,
      },
    },
    { turn }
  );
  const path = "jobs/" + job_id;
  let view;
  do {
    view = await send(path + "?wait_ms=3000", undefined, { timeout: 4300 });
  } while (["queued", "offered", "running"].includes(view.state) && performance.now() - start < 18000);
  const ms = Math.round(performance.now() - start);
  if (view.state !== "candidate") return { state: view.state, reason: view.reason, ms };
  assert.ok(view.model_result.reply.trim() && !view.model_result.reply.includes(marker));
  const meta = await send("turns/" + turn);
  assert.ok(meta.use_allowed && meta.winner_attempt_id === view.attempt_id);
  const winner = { "owner-a": "a", "owner-b": "b" }[meta.operator_ref];
  assert.ok(winner);
  const receipt = { reply_id: newId(), attempt_id: view.attempt_id };
  // Synthetic consumer, not a player measurement. Repeat the same ACK to
  // check idempotency independently of token and generation accounting.
  for (const kind of ["committed", "published", "acknowledged"]) {
    const event = { ...receipt, kind, event_id: randomUUID() };
    await send(path + "/events", event);
    if (kind === "acknowledged") await send(path + "/events", event);
  }
  return { state: "candidate", winner, ms, tokens: view.output_tokens };
}

export function latency(values) {
  const ordered = [...values].sort((a, b) => a - b);
  const percentile = (q) => ordered[Math.ceil(ordered.length * q) - 1] ?? null;
  return { n: ordered.length, p50: percentile(0.5), p95: percentile(0.95), p99: percentile(0.99) };
}

export async function exercise(p, config, rounds, report = () => {}) {
  const send = computeClient({ key: p.app, port: p.port });
  const workers = new Set();
  const rows = [];
  let index = 0;
  async function start(id) {
    const { model, digest, ollama, launcher, home } = config[id];
    const handle = launch(p, id, { model, digest, ollama }, { launcher, home });
    workers.add(handle);
    const { mib, warmMs } = await handle.ready();
    assert.ok(mib > 0);
    report({ stage: "ready", id, mib, warmMs });
    // The ready signal immediately precedes the first long poll.
    await sleep(350);
    return handle;
  }
  const close = async (id, handle) => {
    const { runs, busyMs, blocked } = await handle.close();
    workers.delete(handle);
    report({ stage: "stopped", id, runs, busyMs, blocked });
    assert.equal(blocked, false);
  };
  async function batch(stage, size = 1, lang = "English") {
    const results = await Promise.all(Array.from({ length: size }, () => submit(send, ++index, lang)));
    rows.push(...results.map((r) => ({ stage, lang, ...r })));
    report({ stage, lang, results });
    await sleep(350);
    return results;
  }
  for (const id of ["a", "b"]) bind(p, id, config[id]);
  try {
    const [local, remote] = await Promise.all([start("a"), start("b")]);
    let peer = remote;
    for (let i = 0; i < rounds; i++) {
      const pair = await batch("pair", 2, ["English", "Russian", "Chinese"][i % 3]);
      assert.deepEqual(pair.map((r) => r.winner).sort(), ["a", "b"]);
    }
    for (const point of ["offer", "result"]) {
      await peer.arm(point);
      // The scheduler chooses the least recently used peer on equal forecasts.
      // At most one normal local answer may precede the target offer.
      const attempts = () => Number(p.sql("SELECT count(*) FROM attempts WHERE installation='b'"));
      const prior = attempts();
      let affected;
      for (let i = 0; i < 2; i++) {
        const job = batch(point);
        let done = false;
        job.then(
          () => {
            done = true;
          },
          () => {
            done = true;
          }
        );
        if (point === "result") {
          await until(() => done || peer.disconnected(), 20000, "peer loss");
          if (peer.disconnected() && !done) {
            // Exercise the remaining peer *while* the lost turn is unresolved.
            const [, [other]] = await Promise.all([job, batch("during-loss")]);
            assert.equal(other.winner, "a");
          }
        }
        [affected] = await job;
        if (attempts() > prior) break;
      }
      assert.equal((await peer.wait("disconnect")).point, point);
      await close("b", peer);
      if (point === "offer") {
        assert.equal(affected.winner, "a");
        assert.equal(p.sql("SELECT count(*) FROM attempts WHERE reason='unaccepted'"), "1");
      } else {
        // An unreported result can exhaust the deadline. It may never be
        // credited to the vanished node or published twice.
        assert.ok(affected.winner === "a" || ["failed", "expired"].includes(affected.state));
      }
      for (let n = 0; n < 2; n++) assert.equal((await batch("survivor-" + point))[0].winner, "a");
      await until(
        () => p.sql("SELECT count(*) FROM sessions WHERE installation='b' AND closed_ms IS NULL") === "0",
        21000,
        "session expiry",
        800
      );
      peer = await start("b");
      const pair = await batch("rejoin-" + point, 2);
      assert.deepEqual(pair.map((r) => r.winner).sort(), ["a", "b"]);
    }
    await Promise.all([close("a", local), close("b", peer)]);
    const winners = rows.filter((row) => row.winner);
    assert.equal(Number(p.sql("SELECT count(*) FROM jobs")), rows.length);
    assert.equal(Number(p.sql("SELECT count(*) FROM receipts WHERE outcome='acknowledged'")), winners.length);
    assert.equal(Number(p.sql("SELECT count(*) FROM jobs WHERE winner IS NOT NULL")), winners.length);
    assert.equal(p.sql("SELECT count(*) FROM attempts WHERE ended_ms IS NULL"), "0");
    assert.equal(p.dump().includes(marker), false);
    const totals = JSON.parse(p.sql("SELECT json_agg(t) FROM operator_totals t"));
    for (const id of ["a", "b"]) {
      const row = totals.find((item) => item.operator_ref === "owner-" + id);
      assert.equal(row.acknowledged, winners.filter((r) => r.winner === id).length);
    }
    const wait = JSON.parse(
      p.sql(
        "SELECT json_agg(a.offered_ms-j.created_ms) FROM attempts a JOIN jobs j ON j.id=a.job_id WHERE a.fence=1"
      )
    );
    const pair = winners.filter((row) => row.stage === "pair" || row.stage.startsWith("rejoin-"));
    const candidateMs = {};
    for (const { lang, winner } of pair) {
      const key = winner + "-" + lang;
      candidateMs[key] ??= latency(
        pair.filter((r) => r.lang === lang && r.winner === winner).map((r) => r.ms)
      );
    }
    const summary = {
      jobs: rows.length,
      acknowledged: winners.length,
      waitMs: latency(wait),
      candidateMs,
      totals,
    };
    report({ stage: "summary", ...summary });
    return { rows, summary };
  } finally {
    await Promise.allSettled([...workers].map((w) => w.close()));
  }
}
