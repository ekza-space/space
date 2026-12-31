import { randomUUID } from "node:crypto";
import { accessSync, constants, readFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import { pilotConnection, generateTurn } from "./guide-compute.mjs";
import { HallGuide, listenForRoom } from "./guide.mjs";
import { createGuideBrain } from "./guide-brain.mjs";

const unavailable = () => new Error("Guide worker unavailable");
const reject = (status) => Object.assign(unavailable(), { status });

// Only an authenticated, already waiting operator can acquire a job.
// Never queue visitor messages or send a cancelled turn to a future poll.
export function operator(model, waitMs = 12_000) {
  let waiting;
  let active;
  function poll() {
    if (waiting || active) throw reject(429);
    return new Promise((resolve) => {
      const timer = setTimeout(() => waiting(null), waitMs);
      waiting = (job) => {
        clearTimeout(timer);
        waiting = undefined;
        resolve({ job });
      };
    });
  }

  function generate({ prompt, system }, signal) {
    if (!waiting || signal.aborted) throw unavailable();
    const id = randomUUID();
    return new Promise((resolve, refuse) => {
      const abort = () => finish();
      const finish = (data) => {
        signal.removeEventListener("abort", abort);
        active = undefined;
        if (
          data?.model !== model ||
          data.done !== true ||
          data.done_reason === "length" ||
          typeof data.response !== "string" ||
          Buffer.byteLength(data.response) > 8192
        ) {
          refuse(unavailable());
        } else resolve(data);
      };
      signal.addEventListener("abort", abort, { once: true });
      active = { id, finish };
      waiting({ id, model, prompt, system });
    });
  }

  function worker(body) {
    if (body.action === "poll") return poll();
    if (body.action !== "result") throw reject(400);
    if (!active || active.id !== body.id) return { accepted: false };
    active.finish(body.result);
    return { accepted: true };
  }

  function stop() {
    waiting?.(null);
    active?.finish();
  }
  // Allow the next poll to arrive after an idle heartbeat or result.
  // Never wait behind a running inference.
  async function submit(input, signal) {
    if (!waiting && !active) await delay(550, undefined, { signal });
    return generate(input, signal);
  }
  return { worker, generate, submit, stop };
}

// Limit ticket allocation per browser and across the room. Keep history and
// deletion available even if a visitor or the worker exhausts a budget.
export function gateway(guide, pool, now = Date.now) {
  const limits = new Map();
  let windowStart = now();
  let total = 0;
  return (path, owner, body) => {
    if (path === "/guide/worker") {
      if (owner !== "worker") throw reject(403);
      return pool.worker(body);
    }
    if (!/^[a-f0-9]{64}$/.test(owner)) throw reject(403);
    if (path === "/guide/ticket") {
      const current = now();
      if (current - windowStart >= 60_000) {
        windowStart = current;
        total = 0;
        limits.clear();
      }
      const used = limits.get(owner) ?? 0;
      if (total >= 90 || used >= 8) throw reject(429);
      limits.set(owner, used + 1);
      total++;
    }
    return guide.handle(owner, path, body);
  };
}

export async function startService({ directory, binary, port, key, model, compute }) {
  if (!model || !/^[a-f0-9]{64}$/.test(key) || !directory || !binary) throw unavailable();
  accessSync(binary, constants.X_OK);
  const pilot = compute && pilotConnection({ ...compute, roomKey: key, model });
  const pool = pilot
    ? {
        worker() {
          throw reject(404);
        },
        stop() {},
      }
    : operator(model);
  const guide = new HallGuide({
    filename: join(directory, "hall.sqlite"),
    pilot,
    brain: createGuideBrain({
      model,
      binary,
      generate: pilot ? (input, signal, turn) => generateTurn(turn, input, signal) : pool.submit,
    }),
  });
  const listener = await listenForRoom(guide, { port, key, browser: gateway(guide, pool) });
  return {
    port: listener.port,
    async close() {
      pool.stop();
      await listener.close();
      guide.close();
    },
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.umask(0o077);
  const env = process.env;
  const service = await startService({
    compute:
      env.EKZA_GUIDE_COMPUTE === "1"
        ? {
            port: Number(env.EKZA_COMPUTE_PORT),
            callbackPort: Number(env.EKZA_GUIDE_CALLBACK_PORT),
            key: readFileSync(env.EKZA_COMPUTE_APP_KEY_FILE, "utf8").trim(),
          }
        : undefined,
    directory: env.EKZA_STUDIO_DATA,
    binary: env.EKZA_NPC_BINARY,
    port: Number(env.EKZA_HALL_GUIDE_PORT),
    key: readFileSync(env.EKZA_HALL_GUIDE_KEY_FILE, "utf8").trim(),
    model: env.EKZA_MODEL,
  });
  console.log("Portal Hall guide ready");
  let stopping = false;
  const close = async () => {
    if (stopping) return;
    stopping = true;
    await service.close();
  };
  process.once("SIGINT", close);
  process.once("SIGTERM", close);
}
