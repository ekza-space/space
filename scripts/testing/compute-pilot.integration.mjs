// Temporary database and local room only. Ollama runs solely with the explicit live option.
import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { randomBytes, randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { spawn, execFileSync } from "node:child_process";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as sleep } from "node:timers/promises";
import { io } from "socket.io-client";
import { startService } from "../characters/guide-service.mjs";
import { computeClient } from "../characters/compute-client.mjs";
import { inspectLocalModel } from "../gpu/ollama.mjs";
import { gpu, manifestDigest } from "../characters/guide-device.mjs";
import { connectionMode } from "../gpu/kitten-pilot.mjs";
import { runAgent } from "../characters/compute-agent.mjs";
import { pilot } from "../../../ekza-rust-server/e2e/compute/fixture.mjs";

const serverBinary = fileURLToPath(new URL("../../../ekza-rust-server/target/debug/server", import.meta.url));
const binary =
  process.env.EKZA_NPC_BINARY ??
  ["dev-os", "Kepos"]
    .map((dir) =>
      fileURLToPath(
        new URL("../../../../" + dir + "/tools/kepos-core/target/release/kepos-npc", import.meta.url)
      )
    )
    .find(existsSync);
const mode = connectionMode(process.env.EKZA_KITTEN_GPU_MODE ?? "commercial");
if (mode === "personal") throw Error("Use gpu:pilot personal without a public pool");
const donation = mode === "donation";
const drill = process.argv[2] === "--runpod-drill";
const primaryPort = drill && process.argv.length > 3 ? Number(process.argv[4]) : undefined;
const localModel = process.env.EKZA_KITTEN_LOCAL_MODEL;
if (drill) {
  if (localModel || donation || process.env.EKZA_KITTEN_REPORT)
    throw Error("Run the isolated cloud drill without GPU pilot overrides");
  if (
    primaryPort !== undefined &&
    (process.argv.length !== 5 ||
      process.argv[3] !== "--primary-port" ||
      !Number.isInteger(primaryPort) ||
      primaryPort < 1 ||
      primaryPort > 65535)
  )
    throw Error("Expected --primary-port and an approved loopback Ollama port");
}
const model = drill ? (await import("../teachers/model.mjs")).MODEL : localModel || "pilot:26b";
const loopback = "127.0.0.1";
function exportBatch(batch) {
  if (process.env.EKZA_KITTEN_REPORT)
    writeFileSync(process.env.EKZA_KITTEN_REPORT, JSON.stringify(batch, null, 2) + "\n", {
      flag: "wx",
      mode: 0o600,
    });
}

async function available() {
  const temp = createServer();
  temp.listen(0, loopback);
  await once(temp, "listening");
  const port = temp.address().port;
  await new Promise((resolve) => temp.close(resolve));
  return port;
}

async function until(fn, label, timeout = 6000) {
  const end = Date.now() + timeout;
  do {
    const v = await fn();
    if (v) return v;
    await sleep(45);
  } while (Date.now() < end);
  throw new Error("Timeout awaiting " + label);
}

async function visitor(base, name, sockets) {
  const socket = io(base, {
    autoConnect: false,
    transports: ["websocket"],
    reconnection: false,
    forceNew: true,
  });
  sockets.push(socket);
  const nonce = once(socket, "auth nonce", { signal: AbortSignal.timeout(2500) });
  socket.connect();
  await nonce;
  const joined = once(socket, "presence ready", { signal: AbortSignal.timeout(2500) });
  const presenceToken = randomUUID();
  socket.emit("set user data", { nickname: name, presenceToken });
  socket.emit("join-space", { roomId: "1", presenceToken, claimId: 1 });
  await joined;
  const replies = [];
  socket.on("chat message", (m) => {
    if (m.id === "ekza:kitten") replies.push(m);
  });
  let cookie;
  const visit = randomUUID();
  async function api(op, body = {}) {
    const res = await fetch(base + "/api/characters/guide/" + op, {
      method: "POST",
      headers: {
        origin: "https://space.ekza.io",
        "content-type": "application/json",
        ...(cookie && { cookie }),
      },
      body: JSON.stringify(body),
    });
    assert.equal(res.status, 200, op);
    cookie = res.headers.get("set-cookie").split(";")[0];
    return res.json();
  }
  async function ask(message) {
    const { ticket } = await api("ticket", { visit });
    const receipt = await socket.timeout(2500).emitWithAck("chat message", {
      roomId: "1",
      message: "@Kitten " + message,
      guide: { ticket, lang: "en" },
    });
    assert.equal(receipt.ok, true);
    return receipt.messageId;
  }
  return {
    api,
    ask,
    replies,
    ack: (reply) => socket.emit("guide received", { reply_id: reply.messageId }),
    answer: (q) =>
      until(
        () => replies.find((r) => r.replyTo === q),
        "kitten response",
        localModel || drill ? 24000 : 6000
      ),
  };
}

test(
  drill
    ? "Orbit Kitten keeps one history across primary loss and Runpod simulation"
    : localModel
      ? "Orbit Kitten on one local GPU with a disposable budget"
      : "two guests, real Room and Kepos, isolated memory, operator switch, ACK and forget",
  { timeout: localModel || drill ? 300000 : 45000 },
  async (t) => {
    assert.ok(binary && existsSync(serverBinary), "Build Kepos NPC and Room before running the pilot");
    const p = await pilot(t);
    const file = donation ? "donation.sql" : "kitten.sql";
    const schema = readFileSync(new URL("../characters/billing/" + file, import.meta.url), "utf8");
    p.sql("SET ekza.disposable_billing='yes'; " + schema);
    if (donation) {
      assert.equal(p.sql("SELECT to_regclass('kitten_shadow.transfers') IS NULL"), "t");
      assert.equal(p.sql("SELECT to_regclass('kitten_shadow.budget') IS NULL"), "t");
    } else p.sql("SELECT kitten_shadow.fund(5000000)");
    const credited = () => Number(p.sql("SELECT count(*) FROM kitten_shadow.contributions"));
    const amount = (account) =>
      Number(p.sql("SELECT amount FROM kitten_shadow.balances WHERE account='" + account + "'"));
    const workers = [],
      controllers = [],
      sockets = [],
      seen = [],
      errors = [];
    const data = Buffer.alloc(144);
    data.writeUInt32LE(1, 136);
    // Only the room count is needed. Point the Room RPC client at a synthetic local response.
    const rpc = createServer((req, res) => {
      req.resume();
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ result: { value: { data: [data.toString("base64"), "base64"] } } }));
    });
    let room, guide;
    const key = randomBytes(32).toString("hex");
    let release;
    const held = new Promise((resolve) => {
      release = resolve;
    });
    try {
      rpc.listen(0, loopback);
      await once(rpc, "listening");
      const callbackPort = await available();
      guide = await startService({
        directory: p.directory,
        binary,
        port: 0,
        key,
        model,
        compute: { port: p.port, key: p.app, callbackPort },
      });
      const port = await available();
      room = spawn(serverBinary, [], {
        cwd: p.directory,
        env: {
          HOST: loopback,
          PORT: String(port),
          DATA_DIR: join(p.directory, "room"),
          EKZA_HALL_GUIDE_PUBLIC: "1",
          EKZA_HALL_GUIDE_PORT: String(guide.port),
          EKZA_HALL_GUIDE_KEY: key,
          EKZA_GUIDE_COMPUTE: "1",
          EKZA_GUIDE_CALLBACK_PORT: String(callbackPort),
          SOLANA_RPC_URL: "http://127.0.0.1:" + rpc.address().port,
        },
        stdio: ["ignore", "ignore", "inherit"],
      });
      const base = "http://127.0.0.1:" + port;
      await until(
        () =>
          fetch(base + "/health").then(
            () => true,
            () => false
          ),
        "Room startup"
      );
      if (drill) {
        const { cloudDrill } = await import("./compute-pair/kitten-cloud.mjs");
        await cloudDrill(t, { p, guest: await visitor(base, "Demo", sockets), primaryPort });
        return;
      }
      let ready = 0;
      let local;
      if (localModel) {
        const { digest } = await inspectLocalModel({
          model,
          origin: "http://127.0.0.1:11434",
          signal: AbortSignal.timeout(5000),
        });
        p.manifest = manifestDigest(model, digest);
        assert.match(p.manifest, /^[a-f0-9]{64}$/);
        p.sql("UPDATE installations SET manifest='" + p.manifest + "' WHERE id='a'");
        local = gpu({ model, digest, port: 11434 });
      }
      for (const node of local ? ["a"] : ["a", "b"]) {
        const stop = new AbortController();
        controllers.push(stop);
        const client = computeClient({ key: p[node], port: p.port });
        let initial = true;
        const send = async (path, ...args) => {
          if (path.endsWith("offers") && initial) {
            ready++;
            initial = false;
          }
          return client(path, ...args);
        };
        const device = {
          async warm() {},
          async run(job) {
            const input = JSON.parse(job.prompt);
            seen.push({ node, input });
            if (input.visitorMessage.includes("vanishing")) await held;
            if (seen.length < 2) await until(() => seen.length >= 2, "second simultaneous generation");
            return {
              result: {
                model,
                done: true,
                prompt_eval_count: 100,
                eval_count: 24,
                response: JSON.stringify({
                  reply: "I found a tiny moon in the velvet night!",
                  action: "help",
                  target: 1,
                }),
              },
            };
          },
        };
        workers.push(
          runAgent({
            send,
            device: local ?? device,
            model,
            directory: local ? undefined : join(p.directory, node),
            manifest: p.manifest,
            signal: stop.signal,
          }).catch((e) => {
            if (!stop.signal.aborted && ![403, 404].includes(e.status)) errors.push(e.message);
          })
        );
      }
      if (local) {
        await until(() => ready === 1 || errors.length, "local model warmup", 245000);
        assert.deepEqual(errors, []);
        const guest = await visitor(base, "Demo", sockets);
        const first = await guest.answer(await guest.ask("Tell a short story about a golden star."));
        guest.ack(first);
        guest.ack(first);
        await until(
          () => p.sql("SELECT count(*) FROM receipts WHERE outcome='acknowledged'") === "1",
          "published model response with a receipt"
        );
        const tip = await guest.answer(await guest.ask("Where are the mushrooms?"));
        assert.equal(tip.action, "forest");
        const batch = JSON.parse(p.sql("SELECT kitten_shadow.seal()"));
        if (donation) {
          assert.equal(batch.format, "ekza.kitten.donation/v1");
          assert.deepEqual(batch.operators, [{ operator: "owner-a", count: 1 }]);
          assert.equal(credited(), 1);
          assert.deepEqual(batch, JSON.parse(p.sql("SELECT kitten_shadow.seal()")));
        } else {
          assert.equal(amount("held"), 0);
          assert.deepEqual(batch.operators, [{ operator: "owner-a", count: 1, net: 900 }]);
          assert.equal(batch.remaining, 4999000);
          assert.equal(batch.fee, 100);
          assert.equal(p.sql("SELECT count(*) FROM kitten_shadow.orders"), "1");
        }
        assert.deepEqual(errors, []);
        exportBatch(batch);
        t.diagnostic("Orbit Kitten · one local model publication, duplicate ACK, free forest tip");
        return;
      }
      await until(() => ready === 2, "two workers");
      const [alice, bob] = await Promise.all([
        visitor(base, "Alice", sockets),
        visitor(base, "Bob", sockets),
      ]);
      const [q1, q2] = await Promise.all([
        alice.ask("Tell a story about lavender."),
        bob.ask("Imagine a blue comet."),
      ]);
      const [one, two] = await Promise.all([alice.answer(q1), bob.answer(q2)]);
      assert.equal(one.guideReceipt, true);
      assert.equal(one.message, "I found a tiny moon in the velvet night!");
      assert.equal(seen.length, 2);
      assert.notEqual(seen[0].node, seen[1].node);
      assert.ok(seen.every((s) => s.input.dialogue.length === 0));
      assert.deepEqual(await bob.answer(q1), one);
      const callback = async (payload, auth = key) =>
        fetch("http://127.0.0.1:" + callbackPort + "/internal/guide/replies", {
          method: "POST",
          headers: { authorization: "Bearer " + auth, "content-type": "application/json" },
          body: JSON.stringify(payload),
        });
      const replay = { turn_id: q1, reply_id: one.messageId, message: one.message };
      assert.equal((await callback(replay, "wrong")).status, 403);
      assert.equal((await callback(replay)).status, 204);
      assert.equal((await callback({ ...replay, message: "changed" })).status, 409);
      const total = () => p.sql("SELECT coalesce(sum(acknowledged),0) FROM operator_totals");
      // Publication earns a single capture even before the originating browser ACK.
      if (donation) {
        await until(
          () => p.sql("SELECT count(*) FROM receipts WHERE outcome='published'") === "2",
          "two publications"
        );
        assert.equal(credited(), 0, "publication alone cannot mint");
      } else {
        await until(() => amount("ekza") === 200, "two Kitten publication fees");
        assert.equal(amount("held"), 0);
        assert.equal(amount("available"), 4998000);
      }
      bob.ack(one);
      alice.ack(two);
      await sleep(200);
      assert.equal(total(), "0", "observers must not confirm delivery");
      if (donation) assert.equal(credited(), 0, "a bystander cannot trigger rewards");
      alice.ack(one);
      alice.ack(one);
      bob.ack(two);
      await until(() => total() === "2", "two attributed acknowledgments");
      const first = seen.find((s) => s.input.visitorMessage.includes("lavender"));
      p.sql(
        "UPDATE installations SET revoked_at=now(),grant_version=grant_version+1 WHERE id='" +
          first.node +
          "'"
      );
      const third = await alice.answer(await alice.ask("Give it a name."));
      alice.ack(third);
      assert.equal(seen.length, 3);
      assert.notEqual(seen[2].node, first.node);
      assert.match(JSON.stringify(seen[2].input.dialogue), /lavender/);
      assert.doesNotMatch(JSON.stringify(seen[2].input), /blue comet/);
      await until(() => total() === "3", "third receipt");
      assert.equal((await alice.api("history")).turns.length, 2);
      assert.equal((await bob.api("history")).turns.length, 1);
      const report = execFileSync(
        process.execPath,
        [fileURLToPath(new URL("../characters/guide-report.mjs", import.meta.url)), "--compute"],
        {
          encoding: "utf8",
          env: { EKZA_STUDIO_DATA: p.directory },
        }
      );
      assert.match(report, /owner-a/);
      assert.match(report, /owner-b/);
      assert.doesNotMatch(report, /lavender|blue comet|tiny moon/);
      const erased = await alice.ask("Explain the vanishing moon.");
      await until(() => seen.length === 4, "active turn");
      if (!donation) assert.equal(amount("held"), 1000, "no additional reserve for another attempt");
      await alice.api("forget");
      release();
      await until(
        () => p.sql("SELECT count(*) FROM attempts WHERE ended_ms IS NULL") === "0",
        "cancellation"
      );
      await sleep(350);
      assert.deepEqual((await alice.api("history")).turns, []);
      assert.equal(
        bob.replies.some((r) => r.replyTo === erased),
        false
      );
      assert.equal(total(), "3");
      assert.equal(alice.replies.filter((r) => r.replyTo === q1).length, 1);
      assert.deepEqual(errors, []);
      if (!donation) await until(() => amount("held") === 0, "release cancelled turn");
      const batch = JSON.parse(p.sql("SELECT kitten_shadow.seal()"));
      assert.deepEqual(batch, JSON.parse(p.sql("SELECT kitten_shadow.seal()")));

      assert.equal(batch.operators.length, 2);
      assert.deepEqual(
        batch.operators.map((o) => o.operator),
        ["owner-a", "owner-b"]
      );
      if (donation) {
        assert.equal(batch.format, "ekza.kitten.donation/v1");
        assert.equal(batch.creator, "studio-1");
        assert.equal(credited(), 3);
        assert.deepEqual(batch.operators.map((o) => o.count).sort(), [1, 2]);
        assert.doesNotMatch(JSON.stringify(batch), /funded|remaining|fee|net/);
      } else {
        assert.equal(batch.fee, 300);
        assert.equal(batch.remaining, 4997000);
        assert.deepEqual(
          batch.operators.map((o) => o.net).sort((a, b) => a - b),
          [900, 1800]
        );
        assert.equal(
          batch.operators.reduce((n, o) => n + o.net, batch.fee + batch.remaining),
          batch.funded
        );
        assert.equal(p.sql("SELECT count(*) FROM kitten_shadow.orders WHERE state='released'"), "1");
      }
      assert.doesNotMatch(JSON.stringify(batch), /lavender|blue comet|tiny moon|Alice|Bob/);
      await p.stop();
      const tip = await bob.answer(await bob.ask("Where are the mushrooms?"));
      assert.equal(tip.action, "forest");
      const offline = await bob.answer(await bob.ask("Invent a magical rhyme."));
      assert.equal(offline.action, "map");
      assert.match(offline.message, /taking a nap/);
      assert.equal(total(), "3");
      assert.deepEqual(JSON.parse(p.sql("SELECT kitten_shadow.seal()")), batch);
      exportBatch(batch);
      t.diagnostic(
        donation
          ? "Orbit Kitten · 3 donor acknowledgments, no billing"
          : "Orbit Kitten · 3 paid test replies, 1 release, 0 duplicate charges"
      );
    } finally {
      release();
      for (const s of sockets) s.disconnect();
      for (const stop of controllers) stop.abort();
      await Promise.all(workers);
      if (room?.exitCode === null && !room.signalCode) {
        const closed = once(room, "exit");
        room.kill();
        await closed;
      }
      if (guide) await guide.close();
      rpc.close();
    }
  }
);
