import { MODEL, BUILD } from "./model.mjs";
import { verifyLocal } from "./pool.mjs";
// Run only on a trusted inference host. No inbound port or browser provider credentials.
import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { resolve, join } from "node:path";
import { pathToFileURL } from "node:url";
import { io } from "socket.io-client";

import { subjects, endpoint, provider, completion } from "./inference.mjs";
export { subjects };
export async function generate(topic, config, job, signal) {
  return (await completion(topic, config, job, signal)).answer;
}

export function start(topic, config, key, log = console.log) {
  if (!Object.hasOwn(subjects, topic) || key.length < 32) throw Error("Invalid teacher configuration.");
  provider(config);
  const socket = io(endpoint(config.relay) + "/teacher/" + topic, {
    transports: ["websocket"],
    autoConnect: false,
    forceNew: true,
  });
  let renewal, active;
  const send = (data) => {
    if (socket.connected) socket.emit("teacher", data);
  };
  const stop = () => {
    clearTimeout(renewal);
    active?.control.abort();
    active = null;
  };
  socket.on("ready", async () => {
    try {
      await verifyLocal(config);
      send({ op: "host", key, model: MODEL, build: BUILD });
    } catch {
      log("The approved local Gemma 26B build is required.");
      socket.disconnect();
    }
  });
  socket.on("pairing", (pin) => {
    clearTimeout(renewal);
    log("Ekza " + topic + " · presenter code (5 min)", pin);
    renewal = setTimeout(() => send({ op: "renew" }), 290000);
  });
  socket.on("paired", () => {
    clearTimeout(renewal);
    log("Presenter connected. Questions and replies are public.");
  });
  socket.on("generate", async (job) => {
    if (active) return;
    const run = (active = { id: job.id, control: new AbortController() });
    try {
      await verifyLocal(config);
      const reply = await completion(
        topic,
        { ...config, pinned: true },
        job,
        AbortSignal.any([run.control.signal, AbortSignal.timeout(110000)]),
      );
      await verifyLocal(config);
      if (active === run)
        send(reply.refused ? { op: "fail", id: job.id } : { op: "answer", id: job.id, answer: reply.answer });
    } catch {
      if (active === run) {
        log("Model unavailable or response invalid. Check model, endpoint and provider credentials.");
        send({ op: "fail", id: job.id });
      }
    } finally {
      if (active === run) active = null;
    }
  });
  socket.on("cancel", (id) => {
    if (active?.id === id) stop();
  });
  socket.on("teacherError", (reason) => {
    if (reason === "denied") {
      log("Worker access denied or already in use.");
      socket.disconnect();
    }
  });
  socket.on("disconnect", stop);
  socket.on("connect_error", () => log("Cannot connect to teacher relay."));
  return socket.connect();
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const [, , topic = "agora", file = join(homedir(), ".config/ekza-teachers/settings.json"), ...args] =
    process.argv;
  try {
    const settings = JSON.parse(await readFile(file, "utf8"));
    if (!Object.hasOwn(subjects, topic) || !settings[topic]) throw Error("Expected agora, math or piano.");
    const config = { ...settings.defaults, ...settings[topic] };
    if (args[0] === "--test") {
      console.log(
        await generate(
          topic,
          config,
          {
            language: "ru",
            question:
              args[1] ||
              {
                agora: "Что такое справедливость?",
                math: "Что такое производная?",
                piano: "Как считать ритм при игре на фортепиано?",
              }[topic],
            context: [],
          },
          AbortSignal.timeout(110000),
        ),
      );
    } else {
      const key = (await readFile(join(resolve(file, ".."), topic + ".key"), "utf8")).trim();
      // A stopped daemon or mistyped model must not advertise a live classroom.
      if (config.provider === "ollama") {
        const res = await fetch(endpoint(config.baseURL) + "/api/show", {
          method: "POST",
          redirect: "error",
          signal: AbortSignal.timeout(10000),
          headers: {
            "content-type": "application/json",
            ...(config.apiKeyEnv && process.env[config.apiKeyEnv]
              ? { Authorization: "Bearer " + process.env[config.apiKeyEnv] }
              : {}),
          },
          body: JSON.stringify({ model: config.model }),
        });
        if (!res.ok) throw Error("Ollama model not available.");
        await res.body?.cancel();
      }
      start(topic, config, key);
    }
  } catch (e) {
    console.error("Teacher setup failed:", e.code || e.name, "Check the settings, model and key file.");
    process.exitCode = 1;
  }
}
