import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { manifestDigest } from "../../characters/guide-device.mjs";

const worker = fileURLToPath(new URL("./worker.mjs", import.meta.url));

export async function until(fn, timeout, label, interval = 50) {
  const end = performance.now() + timeout;
  do {
    const value = fn();
    if (value) return value;
    await sleep(interval);
  } while (performance.now() < end);
  throw Error("Timeout awaiting " + label);
}

// Only the fixture SQL connection is used. Bind each disposable grant to the
// exact approved build, including the model and output schema.
export function bind(p, id, { model, digest }) {
  if (!["a", "b"].includes(id)) throw Error("Unknown peer");
  const manifest = manifestDigest(model, digest);
  p.sql("UPDATE installations SET manifest='" + manifest + "' WHERE id='" + id + "'");
}

export function launch(p, id, config, { launcher, home } = {}) {
  const port = String(p.port);
  const child = spawn(launcher ?? process.execPath, launcher ? [port] : [worker, port], {
    stdio: ["pipe", "pipe", "ignore"],
    ...(home && { env: { ...process.env, HOME: home } }),
  });
  const messages = [];
  let closed = false,
    fault;
  child.stdin.on("error", () => {});
  child.once("error", () => {
    fault = "launcher";
  });
  child.once("close", (code) => {
    closed = true;
    if (code !== 0) fault ??= "exit " + code;
  });
  createInterface({ input: child.stdout }).on("line", (line) => {
    try {
      const row = JSON.parse(line);
      if (row.event === "error") fault = row.busy ? "busy" : "worker " + Number(row.status);
      messages.push(row);
    } catch {
      fault = "invalid telemetry";
    }
  });
  child.stdin.write(JSON.stringify({ ...config, key: p[id] }) + "\n");
  function check() {
    if (fault) throw Error("Peer " + id + ": " + fault);
  }
  const wait = (event, timeout = 5000) =>
    until(
      () => {
        check();
        const row = messages.find((m) => m.event === event);
        if (!row && closed) throw Error("Early exit of peer " + id);
        return row;
      },
      timeout,
      id + " " + event
    );
  return {
    wait,
    disconnected: () => messages.some((m) => m.event === "disconnect"),
    async ready() {
      await wait("ready", 90000);
      return wait("probe");
    },
    async arm(point) {
      child.stdin.write(point + "\n");
      if ((await wait("armed")).point !== point) throw Error("Unexpected fault mode");
    },
    async close() {
      child.stdin.end();
      try {
        await until(() => closed, 18000, id + " shutdown");
      } finally {
        if (!closed) child.kill("SIGTERM");
      }
      check();
      return wait("drained");
    },
  };
}
