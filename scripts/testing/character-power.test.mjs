import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { ComputePool } from "../characters/compute.mjs";
import { createEncounter } from "../characters/encounter.mjs";

const [major, minor] = process.versions.node.split(".").map(Number);
const supported = major >= 24 || (major === 23 && minor >= 4) || (major === 22 && minor >= 13);
const { Residents } = supported ? await import("../characters/residents.mjs") : {};
const check = (title, run) =>
  test(title, { skip: supported ? false : "Resident power requires Node 22.13+ with node:sqlite" }, run);

const day = 86_400_000;
const owner = "author-private";
const guest = "visitor-private";
const local = { id: "local-operator", name: "Studio Mac", model: "gemma3:4b" };
const donor = { id: "provider-private", name: "Moon", model: "gemma4:26b" };
const profile = {
  avatar: "kitten",
  name: "Lumi",
  role: "Guide",
  goal: "Explore the forest",
  drive: "learn",
  style: "concise",
  empathy: 80,
  resolve: 55,
  curiosity: 90,
};
const outdated = { status: 409, message: "outdated" };

function fixture(t, disk = false, hosts = []) {
  const dir = disk && mkdtempSync(join(tmpdir(), "ekza-power-"));
  const filename = disk ? join(dir, "residents.sqlite") : ":memory:";
  let now = day * 21000;
  let pool, db;
  // Simulate a host with a separate preview model. No assigned conversation
  // may fall through to that provider, even for an unavailable donor.
  const request = t.mock.fn(() => {
    throw new Error("Unapproved inference path");
  });
  function open() {
    pool = new ComputePool();
    db = new Residents({
      filename,
      pool,
      clock: () => now,
      hosts,
      encounter: createEncounter({ binary: "off", model: local.model, request }),
    });
  }
  open();
  t.after(() => {
    pool.disconnect(local.id);
    pool.disconnect(donor.id);
    db.close();
    if (disk) rmSync(dir, { recursive: true, force: true });
    assert.equal(request.mock.callCount(), 0);
  });
  const post = (who, path, body = {}) => db.handle(who, "/resident/" + path, body);
  const selected = ({ mine, selected }) => mine.find((r) => r.id === selected);
  const send = (node, author = owner, name = "Lumi") =>
    selected(post(author, "send", { node, profile: { ...profile, name } }));
  const bind = (r, node, who = owner) =>
    selected(post(who, "power", { id: r.id, revision: r.revision, binding: r.power.binding, node }));
  const state = (r) => post(null, "world").actors.find((a) => a.id === r.id)?.power;
  const fleet = (node, who = node.id) => post(who, "fleet").nodes.find((n) => n.id === node.id);
  const talk = (r, who = guest, message = "Which path?", consent) =>
    post(who, "talk", { id: r.id, revision: r.revision, action: "ask", lang: "en", message, consent }).then(
      (h) => h.turns.at(-1)
    );
  const poll = async ({ id: nodeId, name, model }, npcSlots = 2) =>
    (await pool.handle("/worker/poll", { nodeId, name, model, npcSlots, npcOnly: true })).job;
  const complete = async (node, job, reply = "Take the bridge.", ms = 1000) => {
    assert.equal(job?.kind, "npc");
    now += ms;
    const result = {
      response: JSON.stringify({ target: 1, action: "help", reply }),
      prompt_eval_count: 100,
      eval_count: 12,
    };
    await pool.handle("/worker/result", { nodeId: node.id, jobId: job.jobId, lease: job.lease, result });
    return job;
  };
  return {
    post,
    send,
    bind,
    state,
    fleet,
    talk,
    poll,
    complete,
    submit: async (node, ...args) => complete(node, await poll(node), ...args),
    disconnect: (node) => pool.disconnect(node.id),
    tick(ms) {
      now += ms;
    },
    restart() {
      db.close();
      open();
    },
  };
}

check(
  "only owners can reassign a live resident and an explicit full or stale choice never silently changes it",
  async (t) => {
    const { poll, send, bind, state, fleet, post } = fixture(t);
    await poll(local, 1);
    await poll(donor, 1);
    const a = send();
    assert.equal(a.power.status, "online");
    assert.equal(a.power.nodeId, local.id);
    assert.throws(() => send(local), { status: 409, message: "node-full" });
    assert.throws(() => send({ ...donor, model: "other" }), { status: 409, message: "node-offline" });
    assert.equal(post(owner, "state").mine.length, 1);
    const b = send(donor, owner, "Kai");
    assert.throws(() => bind(b, null, guest), outdated);
    assert.throws(() => bind(b, local), { status: 409, message: "node-full" });
    assert.deepEqual(state(b), b.power);
    const idle = bind(a, null);
    assert.equal(state(a).status, "off");
    assert.throws(() => bind(a, local), outdated);
    const moved = bind(b, local);
    assert.equal(moved.power.nodeId, local.id);
    assert.equal(fleet(donor).used, 0);
    assert.equal(fleet(local).used, 1);
    await poll(local, 2);
    bind(idle, local);
    await poll(local, 1);
    assert.equal(state(b).status, "full");
    post(owner, "recall", idle);
    assert.equal(state(b).status, "online");
    assert.throws(() => bind(idle, donor), outdated);
  }
);

check(
  "two residents use one execution slot, while busy visitors and hall check-ins skip inference",
  async (t) => {
    const { poll, send, state, fleet, talk, submit } = fixture(t);
    await poll(local);
    const a = send(local);
    const b = send(local, owner, "Kai");
    const first = talk(a);
    assert.equal(state(a).status, "busy");
    assert.equal(state(b).status, "busy");
    const fallback = await talk(b, "other-private");
    assert.equal(fallback.engine, "rules");
    assert.equal(fallback.outputTokens, null);
    assert.equal((await talk(b, "other-private", "What’s new in the hall?")).engine, "rules");
    await submit(local, "Cross the river.", 3000);
    const turn = await first;
    assert.equal(turn.answer, "Cross the river.");
    assert.equal(turn.model, local.model);
    assert.equal(turn.inputTokens, 100);
    assert.equal(state(b).status, "online");
    const second = talk(b);
    await submit(local);
    await second;
    const repeated = talk(a);
    await submit(local);
    await repeated;
    const { stats } = fleet(local);
    assert.deepEqual([stats.messages, stats.visitors, stats.residents, stats.eligible], [3, 1, 2, 2]);
    assert.deepEqual([stats.busy, stats.failed, stats.inputTokens, stats.outputTokens], [1, 0, 300, 36]);
    assert.deepEqual([stats.avgMs, stats.p95Ms, stats.load], [1667, 3000, 8]);
    assert.doesNotMatch(JSON.stringify(stats), /private|Cross the river|Which path/);
  }
);

check(
  "shared inference needs consent to this assignment and exposes only the public profile and current question",
  async (t) => {
    const { poll, send, bind, talk, fleet, submit } = fixture(t);
    await poll(local);
    await poll(donor);
    const a = send(local);
    const past = talk(a, guest, "My secret is violet.");
    await submit(local, "Jade is my secret.");
    await past;
    const b = bind(a, donor);
    assert.equal(b.power.shared, true);
    for (const consent of [undefined, true, a.power.binding]) {
      const answer = await talk(b, guest, "Past message.", consent);
      assert.equal(answer.engine, "rules");
    }
    assert.equal(await poll(donor), null);
    assert.equal(await poll(local), null);
    const next = talk(b, guest, "Hello there!", b.power.binding);
    const job = await submit(donor);
    assert.equal((await next).answer, "Take the bridge.");
    const { avatar, ...traits } = profile;
    assert.deepEqual(JSON.parse(job.prompt), {
      ...traits,
      visitorAction: "ask",
      visitorMessage: "Hello there!",
    });
    const wire = JSON.stringify(job);
    assert.doesNotMatch(wire, /secret|-private|Past message|snapshot|dialogue|publicHallActivity/i);
    assert.ok(!wire.includes(a.id) && !wire.includes(b.power.binding));
    assert.equal(fleet(donor, owner).stats, undefined);
    assert.equal(fleet(donor, guest).stats, undefined);
    assert.equal(fleet(donor).stats.messages, 1);
    const again = bind(bind(b, null), donor);
    assert.notEqual(again.power.binding, b.power.binding);
    assert.equal((await talk(again, guest, "New turn", b.power.binding)).engine, "rules");
    assert.equal(fleet(donor).stats.messages, 1);
  }
);

check(
  "recall, operator switch and clearing a conversation discard late results with usage but no reach",
  async (t) => {
    const { poll, send, bind, talk, fleet, complete, post } = fixture(t);
    await poll(local);
    await poll(donor);
    let live = send(local);
    for (const action of ["forget", "switch", "recall"]) {
      const late = assert.rejects(talk(live), outdated);
      const job = await poll(local);
      if (action === "switch") live = bind(bind(live, donor), local);
      else post(action === "forget" ? guest : owner, action, live);
      await complete(local, job);
      await late;
      assert.deepEqual(post(guest, "history", live).turns, []);
    }
    const { stats } = fleet(local);
    assert.deepEqual([stats.discarded, stats.messages, stats.visitors, stats.eligible], [3, 0, 0, 0]);
    assert.deepEqual([stats.inputTokens, stats.outputTokens], [300, 36]);
    assert.equal(fleet(local).used, 0);
  }
);

check(
  "assignments and aggregate reach survive restart, model mismatch and temporary worker loss",
  async (t) => {
    const { poll, send, talk, state, fleet, submit, restart, disconnect, tick } = fixture(t, true);
    await poll(donor);
    const r = send(donor);
    const ask = () => talk(r, guest, "Hello!", r.power.binding);
    const first = ask();
    await submit(donor);
    await first;
    restart();
    assert.equal(state(r).status, "offline");
    assert.equal(fleet(donor).online, false);
    assert.equal(fleet(donor).stats.messages, 1);
    assert.equal((await ask()).engine, "rules");
    await poll({ ...donor, model: "other" });
    assert.equal(state(r).status, "offline");
    assert.equal((await ask()).engine, "rules");
    await poll(donor);
    assert.equal(state(r).status, "online");
    const back = ask();
    await submit(donor);
    await back;
    disconnect(donor);
    assert.equal(fleet(donor).stats.messages, 2);
    assert.equal(fleet(donor).stats.visitors, 1);
    tick(7 * day);
    restart();
    assert.equal(state(r), undefined);
    assert.equal(fleet(donor).stats.messages, 2);
    assert.equal(fleet(donor, guest), undefined);
    tick(23 * day);
    restart();
    assert.equal(fleet(donor), undefined);
  }
);

check("burst and slow-turn limits apply per operator, with recovery after the retry window", async (t) => {
  const { poll, send, talk, state, fleet, submit, tick } = fixture(t);
  await poll(local);
  await poll(donor);
  const a = send(local);
  const b = send(donor, owner, "Kai");
  for (let i = 0; i < 8; i++) {
    const answer = talk(a);
    await submit(local);
    await answer;
  }
  assert.equal(state(a).status, "cooling");
  assert.equal(state(b).status, "online");
  assert.equal((await talk(a)).engine, "rules");
  assert.equal(fleet(local).stats.messages, 8);
  assert.equal(fleet(local).retryMs, 52_000);
  tick(52_000);
  assert.equal(state(a).status, "online");
  for (let i = 0; i < 2; i++) {
    const answer = talk(a);
    await submit(local, "Over here.", 12_000);
    await answer;
  }
  assert.equal(fleet(local).retryMs, 30_000);
  assert.equal(state(a).status, "cooling");
  tick(30_000);
  assert.equal(state(a).status, "online");
  const rejected = talk(a);
  await submit(local, "Visit https://invalid.example.");
  assert.equal((await rejected).engine, "rules");
  assert.equal(fleet(local).stats.discarded, 1);
  assert.equal(fleet(local).stats.messages, 10);
});

check("withdrawn consent and revoked assignments never release an unclaimed prompt", async (t) => {
  const { poll, send, bind, talk, fleet, post } = fixture(t);
  await poll(donor);
  let live = send(donor);
  for (const action of ["forget", "switch", "recall"]) {
    const pending = assert.rejects(
      talk(live, guest, "Withdrawn before pickup.", live.power.binding),
      outdated
    );
    assert.equal(fleet(donor).busy, true);
    if (action === "switch") live = bind(bind(live, null), donor);
    else post(action === "forget" ? guest : owner, action, live);
    assert.equal(await poll(donor), null);
    await pending;
    assert.equal(fleet(donor).busy, false);
    assert.deepEqual(post(guest, "history", live).turns, []);
  }
  const { stats } = fleet(donor);
  assert.deepEqual([stats.messages, stats.visitors, stats.inputTokens, stats.outputTokens], [0, 0, 0, 0]);
});

check("rehearsals use one studio slot but never increase reach or go to a volunteer", async (t) => {
  const { post, poll, fleet, send, talk, submit } = fixture(t);
  await poll(donor);
  const preview = () =>
    post(owner, "preview", { profile, lang: "en", message: "Which path?", action: "ask" });
  assert.equal((await preview()).engine, "rules");
  assert.equal(await poll(donor), null);
  await poll(local);
  const a = send(local);
  const run = preview();
  const response = await talk(a);
  assert.equal(response.engine, "rules");
  await submit(local);
  assert.equal((await run).model, local.model);
  assert.equal(fleet(local).stats.messages, 0);
  assert.equal(post(owner, "diary", a).usage.messages, 0);
  const real = talk(a);
  await submit(local);
  await real;
  assert.equal(post(owner, "diary", a).usage.visitors, 1);
  assert.throws(() => post(guest, "diary", a), { status: 404 });
});

check(
  "a configured station stays offline until a real worker appears and retains its capacity on loss",
  async (t) => {
    const station = { id: "host-31400", name: "Tunnel", slots: 2, port: "31400", model: "gemma3:4b" };
    const { fleet, send, poll, disconnect } = fixture(t, false, [station]);
    const idle = fleet(station, guest);
    assert.equal(idle.online, false);
    assert.equal(idle.slots, 2);
    assert.equal(idle.used, 0);
    assert.equal(idle.port, undefined);
    assert.throws(() => send(station), { status: 409, message: "node-offline" });
    await poll(station);
    assert.equal(fleet(station, guest).online, true);
    send(station);
    disconnect(station);
    assert.equal(fleet(station).online, false);
    assert.equal(fleet(station).used, 1);
  }
);
