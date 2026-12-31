// One short-lived pilot agent. The launcher owns the encrypted channel.
// Only the disposable installation grant and fault controls arrive on stdin.
import { createInterface } from "node:readline";
import { runAgent, probeGuide } from "../../characters/compute-agent.mjs";
import { computeClient } from "../../characters/compute-client.mjs";
import { gpu, manifestDigest } from "../../characters/guide-device.mjs";
import { manage } from "../../gpu/manager.mjs";
import { control } from "../../gpu/capacity.mjs";

const emit = (event, details = {}) => console.log(JSON.stringify({ event, ...details }));
const shutdown = new AbortController();
const input = createInterface({ input: process.stdin });
const stop = () => shutdown.abort();
input.on("close", stop);
for (const name of ["SIGINT", "SIGTERM", "SIGHUP"]) process.once(name, stop);
const deadline = setTimeout(stop, 300_000);
const first = Promise.withResolvers();
let armed;
input.once("line", (line) => first.resolve(line));
input.once("close", () => first.reject(Error("closed")));
input.on("line", (command) => {
  if (["offer", "result"].includes(command)) {
    armed = command;
    emit("armed", { point: armed });
  }
});

async function work({ key, model, digest, ollama }) {
  const agent = computeClient({ port: Number(process.argv[2]), key });
  const device = gpu({ model, digest, port: ollama });
  const signal = shutdown.signal;
  const lost = Object.assign(Error("test disconnect"), { status: 409 });
  let ready = false;
  const started = performance.now();
  const probe = async (probeSignal) => {
    const sample = await probeGuide(device, model, probeSignal);
    emit("probe", {
      mib: Math.round(sample.vram / 1048576),
      warmMs: Math.round(performance.now() - started),
    });
    return sample;
  };
  const disconnect = (point) => {
    emit("disconnect", { point });
    // Withhold the message entirely. No graceful withdrawal, failed finish
    // or DB edit tells the dispatcher that the peer has gone away.
    throw lost;
  };
  const send = async (path, body, options) => {
    if (path.endsWith("/finish") && body.outcome === "generated" && armed === "result") {
      disconnect("result");
    }
    const poll = path.endsWith("/offers");
    if (poll && !ready) {
      ready = true;
      emit("ready");
    }
    const reply = await agent(path, body, options);
    if (poll && reply && armed === "offer") disconnect("offer");
    return reply;
  };
  try {
    await runAgent({
      send,
      device: { ...device, probe },
      model,
      manifest: manifestDigest(model, digest),
      signal,
    });
    if (!signal.aborted) throw Error("unexpected exit");
  } catch (error) {
    if (error !== lost && !signal.aborted) throw error;
  }
}

async function main() {
  process.umask(0o077);
  process.env.EKZA_GPU_SHARED = "1";
  const config = JSON.parse(await first.promise);
  const controller = new AbortController();
  const ready = Promise.withResolvers();
  const manager = manage({ allow: ["guide"], signal: controller.signal, ready: ready.resolve });
  await Promise.race([manager, ready.promise]);
  try {
    await work(config);
    const { blocked, totals } = await control("status");
    emit("drained", { blocked, ...totals.guide });
    if (blocked) throw Error("unconfirmed release");
  } finally {
    controller.abort();
    await manager;
  }
}

main()
  .catch((error) => {
    // Never send a raw error, task, file name or key back as telemetry.
    emit("error", { status: Number(error.status) || 0, busy: ["EEXIST", "EBUSY"].includes(error.code) });
    process.exitCode = 1;
  })
  .finally(() => {
    clearTimeout(deadline);
    input.close();
    process.stdin.pause();
  });
