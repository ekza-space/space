import { control, sharedGpu, withGpu } from "../gpu/capacity.mjs";
import { randomUUID } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import { slotDirectory, withSlot } from "../gpu/slot.mjs";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import { gpu, manifestDigest } from "./guide-device.mjs";
import { computeClient, profile, id, validDigest, inRange } from "./compute-client.mjs";

export { withSlot };

const check = (valid) => {
  if (!valid) throw new Error("Invalid Compute response");
};
const transient = (e) => !e.status || e.status >= 500;

function generated({ result }) {
  const { prompt_eval_count: input_tokens, eval_count: output_tokens } = result;
  const choice = JSON.parse(result.response);
  check(inRange(input_tokens, 1, 4096) && inRange(output_tokens, 1, 192));
  check(choice.target === 1 && ["ask", "help", "press", "resist", "reconcile"].includes(choice.action));
  check(typeof choice.reply === "string" && choice.reply.trim() && [...choice.reply].length <= 240);
  const { reply, action, target } = choice;
  return { outcome: "generated", model_result: { reply, action, target }, input_tokens, output_tokens };
}

// MLX can keep sampling whitespace after the first field when the
// greeting does not describe the required action and target.
export function probeGuide(device, model, signal) {
  return device.run(
    {
      model,
      system:
        'Return one line of JSON only. Give a brief greeting using {"reply":"Hi!","action":"help","target":1}.',
      prompt: "Hello",
    },
    signal
  );
}

async function generateTurn({ device, signal, uncertain, model, task, transfer, remaining }) {
  const budget = remaining();
  check(budget > 200);
  const timer = AbortSignal.timeout(budget - 150);
  const runSignal = AbortSignal.any([signal, timer]);
  runSignal.throwIfAborted();
  let reply;
  try {
    reply = await device.run(
      { model, system: task.input.system, prompt: task.input.prompt },
      runSignal,
      transfer
    );
    runSignal.throwIfAborted();
  } catch {
    // An interrupted HTTP stream does not prove that Ollama has stopped.
    uncertain();
    return { outcome: "failed", reason: timer.aborted ? "timeout" : "device_error" };
  }
  try {
    return generated(reply);
  } catch {
    return { outcome: "failed", reason: "invalid_output" };
  }
}

// Exactly one generation. Retransmit the same finish packet after lost ACKs.
export async function executeOffer({ offer, session, send, device, model, signal, uncertain }) {
  const { attempt_id, fence, accept_within_ms, remaining_ms } = offer;
  check(id(attempt_id) && offer.profile === profile && inRange(fence, 1, 2));
  check(inRange(accept_within_ms, 1, 800) && inRange(remaining_ms, 1, 14500));
  const path = "attempts/" + attempt_id;
  const claim = { session_id: session.session_id, epoch: session.epoch, fence };
  const offered = performance.now();
  let end, payload;
  const remaining = () => Math.floor(end - performance.now());
  let accepted = false;
  try {
    await withGpu(
      "guide",
      signal,
      async (transfer) => {
        // Check availability and reserve before receiving any visitor text.
        if (device.available && !(await device.available())) return;
        const started = performance.now();
        const timeout = Math.floor(accept_within_ms - (started - offered));
        if (timeout <= 0) return;
        accepted = true;
        const task = await send(path + "/accept", claim, { signal, timeout });
        check(task.profile === profile && inRange(task.remaining_ms, 1, remaining_ms));
        end = started + task.remaining_ms;
        payload = await generateTurn({ device, signal, uncertain, model, task, transfer, remaining });
      },
      { immediate: true }
    );
  } catch (error) {
    if (accepted || signal.aborted || !sharedGpu()) throw error;
  }
  if (!accepted) {
    await send(
      path + "/finish",
      { ...claim, outcome: "failed", reason: "busy" },
      { signal, timeout: accept_within_ms }
    );
    return "failed";
  }
  const packet = { ...claim, ...payload };
  while (remaining() > 0) {
    try {
      await send(path + "/finish", packet, { timeout: Math.max(1, Math.min(800, remaining())) });
      return payload.outcome;
    } catch (e) {
      if (!transient(e)) throw e;
      await sleep(50);
    }
  }
  throw new Error("Compute result expired");
}

export async function runAgent({
  send,
  device,
  directory = slotDirectory(),
  model,
  manifest,
  signal,
  paused = () => false,
}) {
  check(validDigest(manifest));
  const managed = sharedGpu();
  if (managed) {
    const capacity = await control("status", directory);
    if (capacity.blocked || capacity.paused || !capacity.enabled.includes("guide"))
      throw Object.assign(Error("Guide is paused or unavailable"), { code: "EBUSY" });
  }
  // The manager owns the physical slot. Keep a separate registration guard
  // so two agent processes cannot both advertise it to the same scheduler.
  return withSlot(managed ? join(directory, "guide") : directory, async (uncertain) => {
    const lifetime = new AbortController();
    const connected = AbortSignal.any([signal, lifetime.signal]);
    let status = "warming";
    let seq = 0;
    let active;
    let vram;
    const session = await send(
      "sessions",
      {
        boot_id: randomUUID(),
        manifest_digest: manifest,
        profile,
      },
      { signal: connected }
    );
    check(id(session.session_id) && inRange(session.epoch, 1, 2147483647));
    check(session.heartbeat_ms === 5000 && session.stale_ms === 15000);
    const prefix = "sessions/" + session.session_id;
    const pulse = async () => {
      const directive = await send(
        prefix + "/heartbeat",
        {
          epoch: session.epoch,
          seq: ++seq,
          status: paused() ? "paused" : status,
          ...(vram && { vram_mib: Math.ceil(vram / 1048576) }),
          ...(active && { active_attempt_id: active.id }),
        },
        { signal: connected }
      );
      if (directive.command === "cancel" && directive.attempt_id === active?.id) active.controller.abort();
      if (directive.command === "drain") status = "draining";
    };
    // Serialize heartbeats with status transitions so seq cannot arrive out of order.
    let chain = Promise.resolve();
    const beat = () => {
      chain = chain.then(pulse).catch(() => lifetime.abort());
      return chain;
    };
    const timer = setInterval(beat, session.heartbeat_ms);
    let refreshAt;
    async function warm() {
      connected.throwIfAborted();
      try {
        await device.warm();
        if (device.probe) {
          const result = await device.probe(connected);
          generated(result);
          vram = result.vram;
        }
      } catch (error) {
        if (error.code !== "EBUSY") uncertain();
        throw error;
      }
      if (status === "draining") return;
      refreshAt = Date.now() + 600000;
      status = "ready";
      await beat();
    }
    try {
      while (paused() && !connected.aborted) await sleep(250, undefined, { signal: connected });
      await warm();
      while (!connected.aborted && status !== "draining") {
        if (paused()) {
          await beat();
          while (paused()) await sleep(250, undefined, { signal: connected });
          await beat();
          continue;
        }
        if (Date.now() >= refreshAt) {
          status = "warming";
          await beat();
          await warm();
          continue;
        }
        const offer = await send(
          prefix + "/offers",
          { epoch: session.epoch },
          { signal: connected, timeout: 11500 }
        );
        if (!offer || paused() || status === "draining") continue;
        active = { id: offer.attempt_id, controller: new AbortController() };
        try {
          const outcome = await executeOffer({
            offer,
            session,
            send,
            device,
            model,
            uncertain: () => {
              uncertain();
              lifetime.abort();
            },
            signal: AbortSignal.any([connected, active.controller.signal]),
          });
          if (outcome !== "generated") return;
        } finally {
          active = undefined;
        }
      }
    } finally {
      clearInterval(timer);
      lifetime.abort();
      await chain;
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.umask(0o077);
  const env = process.env;
  const directory = slotDirectory();
  const model = env.EKZA_MODEL;
  const device = gpu({ model, digest: env.EKZA_MODEL_DIGEST, port: Number(env.EKZA_OLLAMA_PORT) });
  device.probe = (signal) => probeGuide(device, model, signal);
  const send = computeClient({
    key: readFileSync(env.EKZA_COMPUTE_AGENT_KEY_FILE, "utf8").trim(),
    port: Number(env.EKZA_COMPUTE_PORT),
  });
  const manifest = manifestDigest(model, env.EKZA_MODEL_DIGEST);
  check(manifest === env.EKZA_COMPUTE_MANIFEST);
  const stop = new AbortController();
  for (const name of ["SIGINT", "SIGTERM"]) process.once(name, () => stop.abort());
  while (!stop.signal.aborted) {
    try {
      await runAgent({
        device,
        model,
        directory,
        send,
        manifest,
        signal: stop.signal,
        paused: () => existsSync(join(directory, "pause")),
      });
    } catch (error) {
      if (error.code === "EEXIST" || [401, 403].includes(error.status)) {
        console.error("Check the local GPU reservation and installation grant");
        process.exitCode = 1;
        break;
      }
    }
    if (!stop.signal.aborted)
      await sleep(15500 + Math.random() * 1500, undefined, { signal: stop.signal }).catch(() => {});
  }
}
