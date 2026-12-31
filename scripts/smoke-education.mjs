import { MODEL, BUILD } from "./teachers/model.mjs";
import { DatabaseSync } from "node:sqlite";
import { deviceTags } from "./teachers/inventory.mjs";
// Exercise actual Socket.IO leases and Registry identities without any production data.
import assert from "node:assert/strict";
import { once } from "node:events";
import { randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { io } from "socket.io-client";
import { withAccounts } from "./testing/chess-accounts.mjs";
import { authorize } from "./teachers/authorize.mjs";
import { savedGrant } from "./teachers/registration.mjs";
import { withTestAccount } from "./testing/space-account.mjs";
import { withRoomServer, until } from "./testing/room-server.mjs";
import { contribute } from "./teachers/pool.mjs";

const key = randomBytes(32).toString("hex");
const model = createServer(async (req, res) => {
  res.setHeader("content-type", "application/json");
  if (req.url === "/api/show") return res.end(JSON.stringify({ capabilities: ["completion"] }));
  if (req.url === "/api/tags")
    return res.end(JSON.stringify({ models: [{ name: MODEL, digest: BUILD, size: 10 }] }));
  let raw = "";
  for await (const chunk of req) raw += chunk;
  const guard = !!JSON.parse(raw).format;
  const review = JSON.parse(raw).format?.properties.unrelated;
  const off = raw.includes("spamTest") || raw.includes("blockedDraft");
  res.end(
    JSON.stringify({
      model: MODEL,
      done: true,
      eval_count: guard ? 2 : 23,
      message: {
        content: guard
          ? JSON.stringify(review ? { unrelated: off } : { allowed: !off })
          : "Consider dividing water between two thirsty travellers.",
      },
    }),
  );
});
model.listen(0, "127.0.0.1");
await once(model, "listening");
try {
  await withTestAccount((registryPort) =>
    withRoomServer(
      async ({ url, dir, restart }) => {
        const config = {
          relay: url,
          model: MODEL,
          baseURL: "http://127.0.0.1:" + model.address().port,
          provider: "ollama",
          grantFile: dir + "/registration.grant",
        };
        let pin,
          linked = false;
        const start = () =>
          contribute("agora", config, { code: (code) => (pin = code), linked: () => (linked = true) });
        let worker = await start();
        try {
          await until("pairing", () => pin);
          await authorize(
            url,
            async (u) => {
              assert.equal(u.origin, "http://127.0.0.1:" + registryPort);
            },
            async () => pin,
          );
          await until("registration", () => linked);
          assert.ok(await savedGrant(config.grantFile));
          worker.disconnect();
          linked = false;
          pin = null;
          await restart();
          worker = await start();
          await until("restored registration", () => linked);
          assert.equal(pin, null);
        } finally {
          worker.disconnect();
        }
      },
      { solo: true, registryPort },
    ),
  );
  await withAccounts(
    async ({ url, origin, login, restart, dir }) => {
      const all = [];
      const join = async (name) => {
        const main = io(url, { extraHeaders: { Origin: origin }, forceNew: true, reconnection: false });
        const s = main.io.socket("/education");
        const c = { main, s, events: {}, send: (op, opt = {}) => s.emit("education", { op, ...opt }) };
        s.onAny((event, data) => (c.events[event] ??= []).push(data));
        c.next = async (event) => {
          await until((name || "worker") + " " + event, () => c.events[event]?.length);
          return c.events[event].shift();
        };
        all.push(main, s);
        if (name) await login(main, name);
        await c.next("eduReady");
        return c;
      };
      const stats = async (c, topic = "agora") => {
        c.send("stats", { topic });
        return c.next("eduStats");
      };
      const ask = (c, community = true, topic = "agora") =>
        c.send("ask", { community, topic, language: "en", question: "What is justice?" });
      const offer = async (c, owner) => {
        c.send("offer", { model: MODEL, build: BUILD, topic: "agora", key });
        const code = await c.next("eduCode");
        owner.send("link", { topic: "agora", code });
        assert.equal(await c.next("eduLinked"), true);
        assert.equal(await owner.next("eduLinked"), true);
        return code;
      };
      const answer = (c, id, tokens = 11) =>
        c.send("answer", { id, answer: "What would an equal distribution mean?", tokens });
      const close = () => all.splice(0).forEach((s) => s.disconnect());
      try {
        const a = await join("Ada"),
          b = await join("Ben"),
          u = await join("Uma"),
          v = await join("Val"),
          guest = await join();
        assert.equal((await stats(guest)).mine, null);
        ask(guest);
        assert.equal(await guest.next("eduError"), "auth");
        guest.send("offer", { model: MODEL, build: BUILD, topic: "agora", key: "invalid" });
        assert.equal(await guest.next("eduError"), "denied");
        guest.send("offer", { topic: "agora", model: MODEL, build: "unapproved", key });
        assert.equal(await guest.next("eduError"), "model");
        const w1 = await join(),
          w2 = await join();
        const facility = async () => {
          guest.send("facility");
          return guest.next("eduFacility");
        };
        const disconnected = await facility();
        assert.equal(disconnected.nodes, 0);
        const code = await offer(w1, a);
        const salt = await w1.next("eduInventory");
        const fixture = "0, GPU-00000000-0000-0000-0000-111111111111";
        const devices = deviceTags(fixture, salt);
        assert.equal(devices.length, 1);
        assert.notDeepEqual(devices, deviceTags(fixture, "different"));
        assert.deepEqual(deviceTags(fixture, salt, "1"), []);
        w1.send("inventory", { devices });
        await stats(w1);
        b.send("link", { topic: "agora", code });
        assert.equal(await b.next("eduError"), "code");

        await offer(w2, b);
        assert.equal((await stats(u)).official, 2);
        assert.deepEqual(await facility(), {
          gpu: 1,
          officialGpu: 1,
          nodes: 2,
          busy: 0,
          waiting: 0,
          cooling: 0,
          unreported: 1,
        });
        assert.equal(await w2.next("eduInventory"), salt);
        w2.send("inventory", { devices });
        await stats(w2);
        assert.equal((await facility()).gpu, 1);
        assert.equal((await facility()).unreported, 0);
        assert.equal((await stats(u, "math")).community, 0);

        ask(u, true, "math");
        assert.equal(await u.next("eduError"), "offline");
        ask(u);
        const j1 = await w1.next("eduJob");
        assert.equal((await facility()).busy, 1);
        assert.deepEqual(Object.keys(j1).sort(), ["context", "id", "language", "question", "topic"]);
        ask(u);
        assert.equal(await u.next("eduError"), "busy");
        ask(v);
        const j2 = await w2.next("eduJob");
        answer(w2, j1.id);
        assert.equal(await w2.next("eduError"), "expired");
        ask(a);
        assert.equal(await a.next("eduProgress"), "queued");
        answer(w2, j2.id);
        const r2 = await v.next("eduReply");
        const j3 = await w2.next("eduJob");
        assert.equal(j3.context.length, 0);
        a.send("cancel");
        assert.equal(await w2.next("eduCancel"), j3.id);
        answer(w2, j3.id);
        assert.equal(await w2.next("eduError"), "expired");
        w1.s.disconnect();
        const retry = await w2.next("eduJob");
        assert.notEqual(retry.id, j1.id);
        answer(w2, retry.id);
        const received = await u.next("eduReply");
        assert.equal(received.eligible, true);
        assert.equal((await stats(b)).mine.points, 0);
        assert.equal((await stats(b)).mine.tokens, 22);
        b.send("thanks", { id: received.id });
        assert.equal(await b.next("eduError"), "expired");
        u.send("thanks", { id: received.id });
        assert.ok((await u.next("eduThanks")).credited);
        u.send("thanks", { id: received.id });
        assert.equal(await u.next("eduError"), "expired");
        v.send("thanks", { id: r2.id });
        await v.next("eduThanks");
        assert.deepEqual((await stats(b)).mine, {
          name: "Ben",
          points: 2,
          tokens: 22,
          models: [{ model: MODEL, answers: 2, tokens: 22 }],
        });
        ask(u);
        const follow = await w2.next("eduJob");
        assert.equal(follow.context.length, 1);
        answer(w2, follow.id, 900000);
        assert.equal(await u.next("eduError"), "failed");
        assert.equal(await w2.next("eduError"), "answer");
        b.send("withdraw");
        assert.equal(await b.next("eduLinked"), false);
        assert.equal((await stats(b)).owned, 0);
        assert.equal(guest.events.eduReply, undefined);
        assert.equal(guest.events.eduJob, undefined);
        console.log(
          "PASS identity, consent, compatible scheduling, two machines, queue, failover, cancellation, stale answers, limits and scoring",
        );
        // An authenticated browser enrolls an installation. The installation
        // never sees the Hub token or the account identity.
        const donor = await join("Eve"),
          install = await join();
        install.send("offer", { model: MODEL, build: BUILD, topic: "agora", persistent: true });
        const registrationCode = await install.next("eduCode");
        guest.send("link", { topic: "agora", code: registrationCode, remember: true });
        assert.equal(await guest.next("eduError"), "auth");
        donor.send("link", { topic: "agora", code: registrationCode, remember: true });
        await donor.next("eduLinked");
        const grant = await install.next("eduGrant");
        assert.match(grant, /^[a-f0-9]{64}$/);
        assert.equal((await stats(donor)).registered, 1);
        assert.equal((await stats(donor)).mine.points, 0);
        const duplicate = await join();
        duplicate.send("offer", { model: MODEL, build: BUILD, topic: "agora", persistent: true, grant });
        assert.equal(await duplicate.next("eduError"), "busy");
        assert.equal((await stats(donor)).pending, 1);
        assert.equal((await stats(donor)).community, 0);
        const victim = await join("Vic");
        const primary = await join();
        primary.send("offer", { topic: "agora", model: MODEL, build: BUILD, key });
        await primary.next("eduCode");
        ask(victim);
        const safe = await primary.next("eduJob");
        assert.equal(install.events.eduJob, undefined);
        install.send("verdict", { id: safe.id, allowed: true });
        assert.equal(await install.next("eduError"), "expired");
        answer(primary, safe.id);
        await victim.next("eduReply");
        install.s.disconnect();
        const db = new DatabaseSync(dir + "/data/education.sqlite3");
        db.prepare("INSERT INTO reviewed_installations SELECT digest,? FROM equipment WHERE official=0").run(
          BUILD,
        );
        db.close();
        const trusted = await join();
        trusted.send("offer", { topic: "agora", model: MODEL, build: BUILD, grant, persistent: true });
        await trusted.next("eduLinked");
        assert.equal((await stats(donor)).pending, 0);
        const learner = await join("Learner");
        ask(learner, false);
        const privateJob = await primary.next("eduJob");
        assert.equal(trusted.events.eduJob, undefined);
        answer(primary, privateJob.id);
        await learner.next("eduReply");
        ask(victim);
        const proposed = await trusted.next("eduJob");
        answer(trusted, proposed.id);
        const check = await primary.next("eduJob");
        assert.ok(check.draft);
        assert.notEqual(check.id, proposed.id);
        assert.equal(victim.events.eduReply.length, 0);
        assert.equal((await stats(donor)).mine.tokens, 0);
        trusted.send("verdict", { id: check.id, allowed: true });
        assert.equal(await trusted.next("eduError"), "expired");
        primary.send("verdict", { id: check.id, allowed: true });
        assert.ok((await victim.next("eduReply")).eligible);
        assert.equal((await stats(donor)).mine.tokens, 11);
        ask(victim);
        const bad = await trusted.next("eduJob");
        trusted.send("answer", { id: bad.id, answer: "blockedDraft", tokens: 6 });
        const reject = await primary.next("eduJob");
        primary.send("verdict", { id: reject.id, allowed: false });
        const blockedReply = await victim.next("eduReply");
        assert.ok(
          blockedReply.refused && !blockedReply.thread && !blockedReply.eligible && !blockedReply.flagged,
        );
        assert.ok(!JSON.stringify(blockedReply).includes("blockedDraft"));
        assert.equal((await victim.next("eduStats")).warnings, 0);
        assert.equal((await stats(donor)).pending, 1);
        assert.equal((await stats(donor)).mine.tokens, 11);
        assert.equal((await stats(victim)).community, 0);
        console.log("PASS build pin, enrollment quarantine, independent review, rejection and suspension");
        close();
        await restart();
        const owner = await join("Ada"),
          pupil = await join("Uma");
        assert.deepEqual((await stats(owner)).top.slice(0, 1), [
          { name: "Ben", points: 2, tokens: 22, models: [{ model: MODEL, answers: 2, tokens: 22 }] },
        ]);
        const restored = await join(),
          returning = await join("Eve");
        restored.send("offer", { model: MODEL, build: BUILD, topic: "agora", persistent: true, grant });
        await restored.next("eduLinked");
        assert.equal((await stats(returning)).owned, 1);
        returning.send("withdraw");
        await restored.next("eduRevoked");
        assert.equal((await stats(returning)).registered, 0);
        const revoked = await join();
        revoked.send("offer", { model: MODEL, build: BUILD, topic: "agora", persistent: true, grant });
        await revoked.next("eduCode");
        assert.equal((await stats(returning)).owned, 0);
        console.log(
          "PASS authenticated enrollment, zero idle points, restart, duplicate protection and revocation",
        );
        let pin;
        const node = await contribute(
          "agora",
          {
            relay: url,
            baseURL: "http://127.0.0.1:" + model.address().port,
            provider: "ollama",
            model: MODEL,
          },
          { key, extra: { math: key, piano: key, garden: key }, code: (code) => (pin = code) },
        );
        all.push(node);
        await until("trusted node", () => pin);
        owner.send("link", { topic: "agora", code: pin });
        await owner.next("eduLinked");
        ask(owner, false);
        assert.equal((await owner.next("eduReply")).eligible, false);
        ask(pupil, false);
        const result = await pupil.next("eduReply");
        assert.equal(result.tokens, 23);
        assert.equal(result.official, true);
        pupil.send("thanks", { id: result.id });
        await pupil.next("eduThanks");
        assert.equal((await stats(owner)).mine.tokens, 23);
        for (const user of [owner, pupil]) {
          const joined = once(user.main, "existing clients");
          user.main.emit("join-space", "1/academy/agora");
          await Promise.race([
            joined,
            new Promise((_, reject) => setTimeout(() => reject(new Error("room join")), 3000).unref()),
          ]);
        }
        const card = await pupil.main
          .timeout(5000)
          .emitWithAck("ekza request", { op: "playerCard", target: owner.main.id });
        assert.ok(card.ok);
        assert.deepEqual(card.data.education, {
          points: 1,
          tokens: 23,
          models: [{ model: MODEL, answers: 1, tokens: 23 }],
        });
        console.log("PASS live profile contribution totals");
        const visitor = await join(),
          student = await join("Lee");
        const post = async (c, mode, question, topic = "math") => {
          c.send("ask", { topic, mode, language: "en", community: false, question });
          return c.next("eduReply");
        };
        const read = async (c, id, after = 0, topic = "math") => {
          c.send("read", { topic, id, after });
          return (await c.next("eduRead")).doc;
        };
        const list = async (c, mine = false) => {
          c.send("browse", { topic: "math", mine, page: 0 });
          return (await c.next("eduList")).entries;
        };
        assert.equal((await stats(visitor, "piano")).official, 1);
        visitor.send("facility");
        assert.equal((await visitor.next("eduFacility")).nodes, 1);
        assert.equal((await stats(visitor, "garden")).official, 1);
        const branch = [{ question: "How do plants grow?", answer: "They need light." }];
        const garden = { topic: "garden", mode: "temporary", language: "en", community: false, question: "Why?", branch };
        pupil.send("ask", { ...garden, mode: "public" });
        assert.equal(await pupil.next("eduError"), "denied");
        pupil.send("ask", { ...garden, topic: "math" });
        assert.equal(await pupil.next("eduError"), "denied");
        const selected = once(node, "eduJob");
        pupil.send("ask", garden);
        const response = await pupil.next("eduReply");
        assert.deepEqual((await selected)[0].context, branch);
        assert.equal(response.thread, null);
        assert.equal(response.official, true);
        const fresh = once(node, "eduJob");
        pupil.send("ask", { ...garden, question: "What is gravity?", branch: [] });
        await pupil.next("eduReply");
        assert.deepEqual((await fresh)[0].context, []);
        console.log("PASS isolated garden path on the shared node");
        const grove = (user, request) => user.s.timeout(5000).emitWithAck("grove", request);
        const snapshot = JSON.parse(await readFile(new URL("../src/features/garden/kepos/example-v2.tree.json", import.meta.url), "utf8"));
        snapshot.turns.at(-1).answer += "葉".repeat(90000);
        const bytes = Buffer.from(JSON.stringify(snapshot));
        const chunk = 128 * 1024;
        const part = (n) => ({
          op: "put", part: n, last: (n + 1) * chunk >= bytes.length,
          data: bytes.subarray(n * chunk, (n + 1) * chunk).toString("base64"),
        });
        assert.equal((await grove(visitor, part(0))).error, "auth");
        let publishedId;
        for (let i = 0; i * chunk < bytes.length; i++) {
          const result = await grove(pupil, part(i));
          assert.ok(result.ok);
          publishedId = result.value.id;
        }
        const index = await grove(visitor, { op: "list", mine: false, page: 0 });
        assert.equal(index.value.list[0].id, publishedId);
        assert.equal(index.value.list[0].mine, false);
        assert.equal((await grove(owner, { op: "remove", id: publishedId })).error, "missing");
        const parts = [];
        for (let i = 0; i * chunk < bytes.length; i++) {
          const result = await grove(visitor, { op: "read", id: publishedId, part: i });
          parts.push(Buffer.from(result.value.data, "base64"));
        }
        assert.deepEqual(Buffer.concat(parts), bytes);
        assert.ok((await grove(pupil, { op: "remove", id: publishedId })).ok);
        assert.equal((await grove(visitor, { op: "read", id: publishedId, part: 0 })).error, "missing");
        console.log("PASS authenticated publication, anonymous multi-part copy and owner-only withdrawal");
        const personal = await post(student, "private", "my private algebra");
        assert.ok(personal.thread);
        assert.equal((await list(student, true)).length, 1);
        assert.equal(await read(visitor, personal.thread), null);
        assert.equal(await read(pupil, personal.thread), null);
        assert.equal((await list(visitor)).length, 0);
        const published = await post(student, "public", "public algebra");
        assert.notEqual(published.thread, personal.thread);
        assert.ok((await list(visitor))[0].live);
        const second = await post(student, "public", "explain");
        assert.equal(second.thread, published.thread);
        assert.deepEqual(
          (await read(visitor, published.thread, 1)).replies.map((x) => x.question),
          ["explain"],
        );
        assert.equal(await read(visitor, published.thread, 0, "agora"), null);
        visitor.send("delete", { id: published.thread });
        assert.equal(await visitor.next("eduError"), "auth");
        pupil.send("delete", { id: published.thread });
        assert.equal(await pupil.next("eduError"), "expired");
        assert.equal((await post(student, "temporary", "one time")).thread, null);
        assert.equal((await list(student, true)).length, 2);
        const spam = await join("Tom");
        for (let i = 1; i <= 3; i++) {
          const rejected = await post(spam, "public", "spamTest");
          assert.ok(rejected.flagged && rejected.refused && !rejected.thread);
          const state = await spam.next("eduStats");
          assert.equal(state.warnings, i % 3);
          assert.equal(state.blocked > 0, i === 3);
        }
        assert.equal((await list(visitor)).length, 1);
        close();
        await restart();
        const again = await join("Lee"),
          spectator = await join(),
          blocked = await join("Tom");
        ask(blocked, false, "piano");
        assert.equal(await blocked.next("eduError"), "blocked");
        assert.equal((await read(again, personal.thread)).replies[0].question, "my private algebra");
        assert.equal((await read(spectator, published.thread)).replies.length, 2);
        again.send("delete", { id: published.thread });
        await again.next("eduDeleted");
        assert.equal(await read(spectator, published.thread), null);
        console.log(
          "PASS shared GPU, private and public archives, follow, permissions, deletion, trusted strikes and persistent account cooldown",
        );

        console.log(
          "PASS persistence, installed-model adapter, own questions excluded and only final output tokens credited",
        );
      } finally {
        close();
      }
    },
    {
      solo: false,
      prepareData: async (dir) => {
        await mkdir(dir + "/data/teachers", { recursive: true });
        for (const name of ["agora", "math", "piano", "garden"])
          await writeFile(dir + "/data/teachers/" + name + ".key", key);
      },
    },
  );
} finally {
  model.closeAllConnections();
  model.close();
}
