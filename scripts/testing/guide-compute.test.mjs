import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { generateTurn } from "../characters/guide-compute.mjs";

const [major, minor] = process.versions.node.split(".").map(Number);
const supported = major >= 24 || (major === 23 && minor >= 4) || (major === 22 && minor >= 13);
const { HallGuide } = supported ? await import("../characters/guide.mjs") : {};
const messageId = () => randomBytes(16).toString("hex");
const turn = (guide) => ({
  ...guide.handle("guest", "/guide/ticket", { visit: randomUUID() }),
  message: "@Kitten A tall tale",
  lang: "en",
  turn_id: messageId(),
  reply_id: messageId(),
});
async function waitFor(test) {
  for (let i = 0; i < 100; i++) {
    if (test()) return;
    await sleep(30);
  }
  assert.fail("outbox timeout");
}
function setup(t) {
  const dir = mkdtempSync(join(tmpdir(), "ekza-guide-pilot-"));
  const guides = new Set();
  t.after(() => {
    for (const g of guides) g.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const job = randomUUID(),
    attempt = randomUUID();
  let calls = 0;
  let allowed = true;
  const deliveries = [],
    events = [];
  const pilot = {
    async publish(body) {
      deliveries.push(body);
    },
    async send(path, body) {
      if (path.startsWith("turns/"))
        return {
          turn_id: path.split("/")[1],
          job_id: job,
          winner_attempt_id: attempt,
          operator_ref: "trusted-1",
          state: "candidate",
          outcome: "none",
          use_allowed: allowed,
        };
      assert.equal(path, "jobs/" + job + "/events");
      events.push(body);
    },
  };
  function open() {
    const g = new HallGuide({
      filename: join(dir, "hall.sqlite"),
      pilot,
      brain: async ({ turn }) => {
        calls++;
        turn.attempt = attempt;
        turn.job = job;
        return { topic: "conversation", message: "A tall tale!", engine: "kepos" };
      },
    });
    guides.add(g);
    return g;
  }
  return {
    open,
    close(g) {
      guides.delete(g);
      g.close();
    },
    pilot,
    events,
    deliveries,
    get calls() {
      return calls;
    },
    revoke() {
      allowed = false;
    },
  };
}

test(
  "same reservation survives a lost Room ACK and reordered client ACK without duplicate inference",
  { skip: !supported },
  async (t) => {
    const f = setup(t);
    const g = f.open(),
      body = turn(g);
    f.pilot.publish = async (data) => {
      f.deliveries.push(data);
      if (f.deliveries.length === 1) {
        g.acknowledge(data);
        throw new Error("response lost");
      }
    };
    g.submit(body);
    g.submit(body);
    assert.throws(() => g.submit({ ...body, message: "changed" }), { status: 409 });
    await waitFor(() => f.events.length >= 3);
    assert.deepEqual(
      f.events.map((e) => e.kind),
      ["committed", "published", "acknowledged"]
    );
    assert.equal(f.deliveries.length, 2);
    assert.deepEqual(f.deliveries[0], f.deliveries[1]);
    assert.equal(f.calls, 1);
    assert.equal(g.handle("guest", "/guide/history", {}).turns.length, 1);
  }
);

test(
  "reopening Guide reuses event IDs and does not republish a delivered answer",
  { skip: !supported },
  async (t) => {
    const f = setup(t);
    const real = f.pilot.send;
    f.pilot.send = async (path, body) => {
      const value = await real(path, body);
      if (body?.kind === "committed") throw new Error("lost receipt");
      return value;
    };
    const g = f.open(),
      body = turn(g);
    g.submit(body);
    await waitFor(() => f.events.length === 1);
    f.close(g);
    f.pilot.send = real;
    const restored = f.open();
    restored.submit(body);
    await waitFor(() => f.events.length === 3);
    assert.deepEqual(f.events[1], f.events[0]);
    assert.equal(f.events[2].kind, "published");
    assert.equal(f.deliveries.length, 1);
    assert.equal(f.calls, 1);
  }
);

test(
  "permission loss before the Guide commit publishes a safe tip and discards the candidate",
  { skip: !supported },
  async (t) => {
    const f = setup(t);
    f.revoke();
    const g = f.open();
    g.submit(turn(g));
    await waitFor(() => f.events.length === 1);
    assert.equal(f.events[0].kind, "discarded");
    assert.notEqual(f.deliveries[0].message, "A tall tale!");
  }
);

test("lost job creation response reuses the turn, fixed deadline and original input", async () => {
  const requests = [];
  const job = randomUUID();
  const turn = {
    id: messageId(),
    model: "pilot",
    controller: new AbortController(),
    deadline: Date.now() + 18000,
    async send(path, body, options) {
      if (path === "jobs") {
        requests.push({ body, turn: options.turn });
        if (requests.length === 1) throw new Error("no reply");
        return { job_id: job };
      }
      return {
        state: "candidate",
        job_id: job,
        attempt_id: randomUUID(),
        model_result: { reply: "Hello" },
        input_tokens: 10,
        output_tokens: 2,
      };
    },
  };
  const result = await generateTurn(
    turn,
    { prompt: "synthetic", system: "test", tools: ["blocked"] },
    AbortSignal.timeout(2000)
  );
  assert.equal(result.done, true);
  assert.equal(requests.length, 2);
  assert.deepEqual(requests[0], requests[1]);
  assert.equal(requests[0].turn, turn.id);
  assert.deepEqual(requests[0].body.input, { prompt: "synthetic", system: "test" });
});
