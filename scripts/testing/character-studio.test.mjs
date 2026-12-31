import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

const [major, minor] = process.versions.node.split(".").map(Number);
const supported = major >= 24 || (major === 23 && minor >= 4) || (major === 22 && minor >= 13);
const { Studio } = supported ? await import("../characters/studio.mjs") : {};
const check = (title, run) => test(title, { skip: supported ? false : "Character studio requires Node 22.13+ with node:sqlite" }, run);

const operator = { id: "local-operator", name: "Desktop", model: "pilot", busy: false };
const actor = { name: "Fern", personality: "Quiet and warm", avatar: "orbit", style: "garden" };
const answer = {
  say: "Let's listen to records.", props: ["cloud-sofa", "tidal-piano", "sunset-lamp"],
  inputTokens: 391, outputTokens: 73,
};

function fixture(t, filename = ":memory:") {
  const pool = { nodes: () => [operator], infer: async () => answer };
  let studio = new Studio({ filename, pool });
  t.after(() => studio.close());
  const post = (...args) => studio.handle(...args);
  const state = id => post(id, "/state");
  const balance = async id => (await state(id)).me.balance;
  const resolve = (id, accept = true, user = "player") => post(user, "/resolve", { id, accept });
  const ask = (body = {}, user = "player") => post(user, "/ask", {
    characterId: "orbit-kitten", nodeId: operator.id, requestId: randomUUID(), brief: "A private request", ...body,
  });
  const restart = () => {
    studio.close();
    studio = new Studio({ filename, pool });
  };
  return { pool, post, state, balance, resolve, ask, restart };
}

check("A player can save a design, credit the node and reward the author once per character", async t => {
  const { pool, post, state, balance, resolve, ask } = fixture(t);
  await post("author", "/profile", { name: "Sue" });
  const character = await post("author", "/create", { ...actor, ownerId: "spoof" });
  assert.equal(character.ownerId, "author");
  const body = { requestId: randomUUID(), characterId: character.id, playerId: "spoof", authorCredits: 800 };
  let request;
  pool.infer = async job => { request = job; return answer; };
  const draft = await ask(body);
  assert.deepEqual(request.character, { name: actor.name, personality: actor.personality, style: actor.style });
  assert.equal(request.jobId, draft.id);
  assert.ok(answer.props.every(id => request.available.includes(id)));
  assert.equal(draft.status, "ready");
  assert.equal(draft.inputTokens, 391);
  assert.equal(draft.outputTokens, 73);
  assert.equal(draft.playerId, "player");
  assert.equal(draft.author, "Sue");
  assert.equal(draft.authorCredits, 0);
  assert.equal(draft.gpuCredits, 6);
  assert.equal(await balance("player"), 90);
  assert.equal(await balance(operator.id), 106);
  assert.equal(await balance("author"), 100);
  await assert.rejects(resolve(draft.id, true, "author"), { status: 403 });
  const saved = await resolve(draft.id);
  assert.equal(saved.authorCredits, 4);
  assert.equal(saved.status, "saved");
  assert.deepEqual(await ask(body), saved);
  assert.deepEqual(await resolve(draft.id), saved);
  await assert.rejects(resolve(draft.id, false), { status: 409 });
  await post("author", "/profile", { name: "New name" });
  const again = await resolve((await ask({ characterId: character.id })).id);
  assert.equal(again.authorCredits, 0);
  assert.equal(await balance("player"), 84);
  assert.equal(await balance(operator.id), 112);
  assert.equal(await balance("author"), 104);
  assert.equal((await state("author")).me.earnedAuthor, 4);
  assert.equal((await state(operator.id)).me.earnedGpu, 12);
  assert.equal((await state("player")).nodes[0].earned, 12);
  assert.equal((await state("player")).rooms.length, 2);
  assert.deepEqual((await state("author")).rooms, []);
  assert.deepEqual((await state("outsider")).history, []);
  for (const id of ["author", "player", operator.id]) {
    const { history } = await state(id);
    const { say, props, ...usage } = saved;
    assert.deepEqual(history.find(item => item.id === saved.id), id === "player" ? saved : usage);
    assert.ok(!JSON.stringify(history).includes("A private request"));
  }
  const independent = await ask(body, "another-player");
  assert.equal((await resolve(independent.id, true, "another-player")).authorCredits, 4);
});

check("Free templates work offline and never use credits or block the first author bonus", async t => {
  const { post, pool, state, balance, resolve, ask } = fixture(t);
  const nodes = pool.nodes;
  pool.nodes = () => [];
  const styles = new Set();
  for (const style of ["lounge", "garden", "jazz"]) {
    const character = await post("author", "/create", { ...actor, style });
    const draft = await ask({ nodeId: "preset", characterId: character.id });
    assert.equal(draft.status, "ready");
    assert.equal(draft.gpuCredits + draft.inputTokens + draft.outputTokens, 0);
    styles.add(draft.props.join());
    assert.equal((await resolve(draft.id)).authorCredits, 0);
  }
  assert.equal(styles.size, 3);
  assert.equal(await balance("player"), 100);
  assert.equal(await balance("author"), 100);
  pool.nodes = nodes;
  const characterId = (await state("player")).rooms[0].characterId;
  assert.equal((await resolve((await ask({ characterId })).id)).authorCredits, 4);
});

check("Declines and author previews release four credits. Untrusted results refund all ten", async t => {
  const { pool, post, balance, resolve, ask } = fixture(t);
  const own = await post("player", "/create", actor);
  assert.equal((await resolve((await ask({ characterId: own.id })).id)).authorCredits, 0);
  const decline = await resolve((await ask()).id, false);
  assert.equal(decline.status, "declined");
  assert.deepEqual(await resolve(decline.id, false), decline);
  for (const invalid of [
    { say: " " }, { say: "x".repeat(241) }, { props: ["cloud-sofa", "sunset-lamp", "https://example.org"] },
    { props: [] }, { inputTokens: 0 }, { outputTokens: 3.5 }, { outputTokens: 513 }, { inputTokens: 8193 },
  ]) {
    pool.infer = async () => ({ ...answer, ...invalid });
    const failure = await ask();
    assert.equal(failure.status, "failed");
    assert.deepEqual(failure.props, []);
    assert.equal(failure.inputTokens, null);
    assert.equal(failure.outputTokens, null);
    assert.equal(failure.gpuCredits + failure.authorCredits, 0);
    await assert.rejects(resolve(failure.id), { status: 409 });
  }
  pool.infer = async () => { throw new Error("sensitive worker error"); };
  const failed = await ask();
  assert.equal(failed.status, "failed");
  assert.ok(!JSON.stringify(failed).includes("sensitive"));
  assert.equal(await balance("player"), 88);
  assert.equal(await balance(operator.id), 112);
});

check("Concurrent retries share one reservation, and pending work cannot overdraw a balance", async t => {
  const { pool, state, balance, resolve, ask } = fixture(t);
  const { promise, resolve: done } = Promise.withResolvers();
  let calls = 0;
  pool.infer = async () => { calls++; return promise; };
  const requestId = randomUUID();
  const first = ask({ requestId });
  const duplicate = await ask({ requestId });
  assert.equal(duplicate.status, "pending");
  assert.equal(duplicate.inputTokens, null);
  assert.equal(duplicate.outputTokens, null);
  assert.equal(calls, 1);
  await assert.rejects(ask({ requestId, brief: "a different request" }), { status: 409 });
  await assert.rejects(resolve(duplicate.id), { status: 409 });
  const pending = [first, ...Array.from({ length: 9 }, () => ask())];
  await assert.rejects(ask(), { status: 409 });
  assert.equal(await balance("player"), 0);
  done(answer);
  const drafts = await Promise.all(pending);
  assert.equal(drafts[0].id, duplicate.id);
  const results = await Promise.all(drafts.map(item => resolve(item.id)));
  assert.equal(results.filter(item => item.authorCredits > 0).length, 1);
  assert.equal((await state("player")).rooms.length, 10);
  assert.equal(await balance("player"), 36);
  assert.equal(await balance(operator.id), 160);
});

check("Restart refunds in-flight work exactly once and preserves drafts and immutable saves", async t => {
  const dir = mkdtempSync(join(tmpdir(), "ekza-designs-"));
  const file = join(dir, "designs.sqlite");
  const { pool, balance, state, ask, resolve, restart } = fixture(t, file);
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const saved = await resolve((await ask()).id);
  const draft = await ask();
  const requestId = randomUUID();
  const { promise, resolve: done } = Promise.withResolvers();
  pool.infer = async () => promise;
  const pending = ask({ requestId });
  assert.throws(() => new Studio({ filename: file, pool }), { status: 503 });
  assert.equal(await balance("player"), 70);
  restart();
  done(answer);
  await assert.rejects(pending, { status: 500 });
  assert.equal((await ask({ requestId })).status, "failed");
  assert.equal(await balance("player"), 80);
  restart();
  assert.equal(await balance("player"), 80);
  assert.deepEqual((await state("player")).rooms, [saved]);
  assert.equal((await resolve(draft.id, false)).status, "declined");
  assert.equal(await balance("player"), 84);
  assert.equal(await balance(operator.id), 112);
  assert.ok(!readFileSync(file).includes("A private request"));
});

check("Invalid inputs and offline or busy nodes fail before reservation", async t => {
  const { pool, post, ask, balance, state } = fixture(t);
  for (const body of [{ requestId: "invalid" }, { brief: "" }, { brief: "x".repeat(321) }]) {
    await assert.rejects(ask(body), { status: 400 });
  }
  for (const body of [{ style: "constructor" }, { avatar: "url" }, { name: "x".repeat(41) }, { personality: "" }]) {
    await assert.rejects(post("player", "/create", { ...actor, ...body }), { status: 400 });
  }
  await assert.rejects(post("player", "/profile", { name: "x".repeat(33) }), { status: 400 });
  await assert.rejects(ask({ characterId: "missing" }), { status: 404 });
  await assert.rejects(ask({ nodeId: "missing" }), { status: 409 });
  pool.nodes = () => [{ ...operator, busy: true }];
  await assert.rejects(ask(), { status: 409 });
  assert.equal(await balance("player"), 100);
  assert.deepEqual((await state("player")).history, []);
});

check("Only a character's author can recommend an online node. The player still chooses the provider", async t => {
  const { pool, post, state, ask } = fixture(t);
  const character = await post("author", "/create", actor);
  const characterId = character.id;
  const bind = (id, nodeId) => post(id, "/bind", { characterId, nodeId });
  const selected = async () => (await state("player")).characters.find(c => c.id === characterId).preferredNodeId;
  assert.equal(character.preferredNodeId, null);
  await assert.rejects(bind("player", operator.id), { status: 403 });
  await assert.rejects(bind("author", "offline"), { status: 409 });
  assert.deepEqual(await bind("author", operator.id), { preferredNodeId: operator.id });
  assert.equal(await selected(), operator.id);
  const draft = await ask({ nodeId: "preset", characterId });
  assert.equal(draft.nodeId, "preset");
  pool.nodes = () => [];
  assert.equal(await selected(), operator.id);
  await assert.rejects(bind("player", null), { status: 403 });
  assert.deepEqual(await bind("author", null), { preferredNodeId: null });
  assert.equal(await selected(), null);
});

check("Sponsor and withdraw are idempotent and open pledges reduce shared spendable balance", async t => {
  const { state, post, ask, balance } = fixture(t);
  const target = { characterId: "orbit-kitten" };
  const writer = "quiet-patron";
  await post(writer, "/profile", { name: "Anonymous patron 123" });
  await assert.rejects(post(writer, "/sponsor", { characterId: "invalid" }), { status: 404 });
  for (let i = 0; i < 2; i++) {
    assert.deepEqual(await post(writer, "/sponsor", target), { sponsoredByMe: true });
    const mine = await state(writer);
    assert.equal(mine.me.balance, 90);
    assert.equal(mine.me.reserved, 10);
    assert.equal(mine.characters[0].sponsoredByMe, true);
    assert.equal(mine.characters[0].canUseSponsor, false);
  }
  const guest = await state("guest");
  assert.equal(guest.characters[0].canUseSponsor, true);
  assert.equal(guest.characters[0].sponsoredByMe, false);
  assert.ok(!JSON.stringify(guest).includes(writer));
  assert.ok(!JSON.stringify(guest).includes("Anonymous patron 123"));
  assert.equal((await state("ekza")).characters[0].canUseSponsor, false);
  await post("guest", "/withdraw", target);
  assert.equal(await balance(writer), 90);
  for (let i = 0; i < 2; i++) {
    assert.deepEqual(await post(writer, "/withdraw", target), { sponsoredByMe: false });
    assert.equal(await balance(writer), 100);
    assert.equal((await state(writer)).me.reserved, 0);
  }
  for (let i = 0; i < 10; i++) {
    const { id } = await post("author", "/create", actor);
    await post(writer, "/sponsor", { characterId: id });
  }
  assert.equal(await balance(writer), 0);
  await assert.rejects(post(writer, "/sponsor", target), { status: 409 });
  await assert.rejects(ask({}, writer), { status: 409 });
  assert.equal((await state(writer)).me.reserved, 100);
});

check("Only an explicit eligible request can consume a pledge. No fallback charges or double spending", async t => {
  const { pool, state, post, ask, balance, resolve } = fixture(t);
  const target = { characterId: "orbit-kitten" };
  const sponsored = { ...target, useSponsor: true };
  await post(operator.id, "/sponsor", target);
  await assert.rejects(ask(sponsored), { status: 409 }); // payer cannot be the worker
  await post("sponsor", "/sponsor", target);
  await assert.rejects(ask(sponsored, "sponsor"), { status: 409 });
  await assert.rejects(ask(sponsored, "ekza"), { status: 409 });
  await assert.rejects(ask(sponsored, operator.id), { status: 409 });
  await assert.rejects(ask({ ...sponsored, nodeId: "preset" }), { status: 409 });
  await assert.rejects(ask({ useSponsor: "true" }), { status: 400 });
  const own = await ask({ payerId: "sponsor" });
  assert.equal(own.payerId, "player");
  assert.equal((await state("sponsor")).me.reserved, 10);
  assert.equal(await balance("player"), 90);
  const { promise, resolve: done } = Promise.withResolvers();
  pool.infer = async () => promise;
  const body = { ...sponsored, requestId: randomUUID() };
  const waiting = ask(body);
  const pending = await ask(body);
  assert.equal(pending.payerId, "sponsor");
  assert.equal(pending.status, "pending");
  assert.equal((await state("sponsor")).me.reserved, 0);
  await post("sponsor", "/withdraw", target);
  await assert.rejects(ask(sponsored, "another"), { status: 409 });
  await assert.rejects(ask({ ...body, useSponsor: false }), { status: 409 });
  await post("someone", "/sponsor", target);
  await assert.rejects(ask(sponsored), { status: 409 });
  done(answer);
  const draft = await waiting;
  await assert.rejects(resolve(draft.id, true, "sponsor"), { status: 403 });
  const saved = await resolve(draft.id);
  assert.equal(saved.authorCredits, 4);
  assert.equal(saved.gpuCredits, 6);
  assert.equal(saved.payer, (await state("sponsor")).me.name);
  assert.equal(await balance("sponsor"), 90);
  assert.equal(await balance("player"), 90);
  assert.equal(await balance("another"), 100);
  assert.equal(await balance("ekza"), 104);
  assert.equal((await state("player")).characters[0].canUseSponsor, false);
  const { say, props, ...redacted } = saved;
  const profile = await state("sponsor");
  assert.deepEqual(profile.history, [redacted]);
  assert.deepEqual(profile.rooms, []);
  assert.deepEqual(await ask(body), saved);
  await assert.rejects(ask(sponsored), { status: 409 });
});

check("Failures refund the sponsor and permit a fresh pledge. Declines and repeat saves return four to the payer", async t => {
  const { post, pool, state, ask, resolve, balance } = fixture(t);
  const target = { characterId: "orbit-kitten" };
  const body = { ...target, useSponsor: true };
  await post("angel", "/sponsor", target);
  pool.infer = async () => { throw new Error("offline"); };
  const failed = await ask(body);
  assert.equal(failed.status, "failed");
  assert.equal(await balance("angel"), 100);
  assert.equal((await state("angel")).me.reserved, 0);
  assert.equal((await state("player")).characters[0].canUseSponsor, false);
  pool.infer = async () => answer;
  await post("angel", "/sponsor", target);
  assert.equal((await state("player")).characters[0].canUseSponsor, true);
  const next = await ask(body);
  await resolve(next.id, false);
  await resolve(next.id, false);
  assert.equal(await balance("angel"), 94);
  assert.equal(await balance("player"), 100);
  await post("angel", "/sponsor", target);
  await assert.rejects(ask(body), { status: 409 });
  const own = await ask({}, "second");
  await resolve(own.id, true, "second");
  const repeat = await ask(body, "second");
  assert.equal((await resolve(repeat.id, true, "second")).authorCredits, 0);
  assert.equal(await balance("angel"), 88);
  assert.equal(await balance("second"), 90);
});

check("Restart preserves open pledges and refunds only interrupted charges to their original payer", async t => {
  const dir = mkdtempSync(join(tmpdir(), "ekza-pledges-"));
  const { post, pool, state, ask, balance, restart } = fixture(t, join(dir, "designs.sqlite"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const characterId = "orbit-kitten";
  await post("A", "/sponsor", { characterId });
  await post("B", "/sponsor", { characterId });
  const { promise, resolve: done } = Promise.withResolvers();
  pool.infer = async () => promise;
  const waiting = ask({ useSponsor: true });
  restart();
  done(answer);
  await assert.rejects(waiting, { status: 500 });
  restart();
  assert.equal(await balance("A"), 100);
  assert.equal(await balance("player"), 100);
  assert.equal(await balance("B"), 90);
  assert.equal((await state("B")).me.reserved, 10);
  assert.equal((await state("A")).history[0].status, "failed");
  assert.equal((await ask({ useSponsor: true })).payerId, "B");
});
