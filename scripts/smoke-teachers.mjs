import { MODEL, BUILD } from "./teachers/model.mjs";
import { strict as assert } from "node:assert";
import { createServer } from "node:http";
import { once } from "node:events";
import { randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { io } from "socket.io-client";
import { withRoomServer, until } from "./testing/room-server.mjs";
import { start, generate } from "./teachers/worker.mjs";

const key = randomBytes(32).toString("hex");
const requests = [];
const model = createServer(async (req, res) => {
  if (req.url === "/api/show") return res.end(JSON.stringify({ capabilities: ["completion"] }));
  if (req.url === "/api/tags")
    return res.end(JSON.stringify({ models: [{ name: MODEL, digest: BUILD, size: 1 }] }));
  let raw = "";
  for await (const chunk of req) raw += chunk;
  const call = JSON.parse(raw);
  requests.push(call);
  const guard = call.max_tokens === 16;
  const content = call.format
    ? raw.includes("labelOnly")
      ? "Справедливость и равенство"
      : JSON.stringify({ allowed: !raw.includes("denyMe") })
    : guard
      ? raw.includes("denyMe")
        ? "NO"
        : "YES"
      : "How would we distinguish knowledge from belief?";
  res.setHeader("content-type", "application/json");
  res.end(
    JSON.stringify(
      req.url === "/api/chat"
        ? { model: MODEL, done: true, message: { content } }
        : { choices: [{ message: { content } }] },
    ),
  );
});
model.listen(0, "127.0.0.1");
await once(model, "listening");
const config = { baseURL: "http://127.0.0.1:" + model.address().port, provider: "ollama", model: MODEL };
try {
  await withRoomServer(
    async ({ url }) => {
      const connections = [];
      const visit = async (topic = "agora") => {
        const socket = io(url + "/teacher/" + topic, { forceNew: true, reconnection: false });
        connections.push(socket);
        const state = { errs: [], send: (op, opts) => socket.emit("teacher", { op, ...opts }), socket };
        socket.on("lesson", (v) => {
          if (!state.lesson || v.revision > state.lesson.revision) state.lesson = v;
        });
        socket.on("presenter", (ok) => (state.paired = ok));
        socket.on("teacherError", (e) => state.errs.push(e));
        await until("public snapshot", () => state.lesson);
        return state;
      };
      try {
        const guest = await visit(),
          host = await visit(),
          other = await visit("math");
        const denied = async (op, options) => {
          const n = guest.errs.length;
          guest.send(op, options);
          await until("locked " + op, () => guest.errs.length > n);
          assert.equal(guest.errs.at(-1), "denied");
        };
        await denied("host", { key: "wrong" });
        let code;
        const worker = start("agora", { ...config, relay: url }, key, (_, value) => {
          if (value) code = value;
        });
        connections.push(worker);
        await until("pairing code", () => code && guest.lesson.online);
        assert.ok(!JSON.stringify(guest.lesson).includes(code));
        const previous = code;
        host.send("pair", { pin: code });
        await until("paired", () => host.paired);
        await denied("pair", { pin: code });
        await denied("ask", { question: "wrong", language: "en" });
        await denied("answer", { id: 1, answer: "fake" });
        assert.equal(requests.length, 0);
        host.send("ask", { question: "What is knowledge?", language: "en" });
        await until("lesson", () => guest.lesson.turns.length === 1);
        assert.equal(requests.length, 3);
        const late = await visit();
        assert.deepEqual(late.lesson.turns, guest.lesson.turns);
        assert.equal(other.lesson.turns.length, 0);
        host.send("ask", { question: "denyMe", language: "en" });
        await until("redirect", () => host.errs.length === 1);
        assert.equal(guest.lesson.turns.length, 1);
        assert.equal(requests.length, 4);
        host.send("ask", { question: "labelOnly", language: "ru" });
        await until("reject free text verdict", () => host.errs.length === 2);
        assert.equal(guest.lesson.turns.length, 1);
        assert.equal(requests.length, 5);
        await denied("clear");
        host.send("clear");
        await until("cleared", () => !guest.lesson.turns.length);
        host.socket.disconnect();
        await until("control released", () => code !== previous);
        await denied("pair", { pin: previous });
        worker.disconnect();
        await until("offline", () => !guest.lesson.online);
        const answer = await generate(
          "piano",
          { ...config, provider: "openai" },
          { language: "zh", question: "Rhythm?", context: [] },
          AbortSignal.timeout(2000),
        );
        assert.ok(answer.includes("knowledge"));
        assert.match(requests.at(-2).messages[0].content, /钢琴演奏技术/);
        console.log(
          "PASS worker authorization, presenter rotation, audience, history, subject gate, world separation and both inference protocols",
        );
      } finally {
        connections.forEach((s) => s.disconnect());
      }
    },
    {
      solo: true,
      prepareData: async (dir) => {
        await mkdir(dir + "/data/teachers", { recursive: true });
        await writeFile(dir + "/data/teachers/agora.key", key);
      },
    },
  );
} finally {
  model.closeAllConnections();
  model.close();
}
