import { setTimeout as delay } from "node:timers/promises";
import { gpu } from "../characters/guide-device.mjs";
import { serve } from "../characters/guide-runtime.mjs";
import { MODEL } from "../teachers/model.mjs";
import { sharedGpu } from "./capacity.mjs";
import { ComputeError } from "./compute-client.mjs";
import { inspectLocalModel } from "./ollama.mjs";
import { withSlot } from "./slot.mjs";

const heartbeatMs = 12000;
const active = (d) => d.state === "active" && d.approved && d.testMs !== null;
const modelError = () => new ComputeError("Check local Ollama and the installed build of " + MODEL + ".");
const exclusive = () => {
  if (sharedGpu())
    throw new ComputeError("Stop the GPU manager and unset EKZA_GPU_SHARED before using this worker.");
};

export async function inspect({ port, digest }, request) {
  try {
    const installed = await inspectLocalModel({
      origin: "http://127.0.0.1:" + port,
      model: MODEL,
      digest,
      request,
      signal: AbortSignal.timeout(6000),
    });
    return installed.digest;
  } catch {
    throw modelError();
  }
}

export async function benchmark(settings, { directory, request, signal }) {
  exclusive();
  return withSlot(directory, async (uncertain) => {
    await inspect(settings, request);
    const device = gpu({ model: MODEL, digest: settings.digest, port: settings.port, request });
    // Do not tear down Ollama in the middle of generation. A timeout does
    // not prove the GPU stopped, so preserve the same lock as the Guide.
    try {
      await device.warm();
      if (signal.aborted) return;
      const before = performance.now();
      const { result } = await device.run({
        model: MODEL,
        prompt: "Hello, Orbit Kitten!",
        system:
          'Return one line of JSON only. Give a brief greeting using {"reply":"Hi!","action":"help","target":1}.',
      });
      const ms = Math.max(1, Math.ceil(performance.now() - before));
      const text = JSON.parse(result.response);
      if (
        typeof text.reply !== "string" ||
        !text.reply.trim() ||
        [...text.reply].length > 240 ||
        text.target !== 1 ||
        !["ask", "help", "press", "resist", "reconcile"].includes(text.action)
      )
        throw modelError();
      return ms;
    } catch (error) {
      if (["AbortError", "TimeoutError"].includes(error.name)) uncertain();
      if (error.code === "EBUSY")
        throw new ComputeError("Ollama is busy with another model. Retry when idle.");
      throw new ComputeError("Local GPU test failed. Check Ollama, model and GPU memory.");
    }
  });
}

// Heartbeats run even while the GPU is generating. Losing approval cancels
// the pending poll and drains any in-flight call before releasing the slot.
async function session(settings, client, { signal, directory, request, read }) {
  exclusive();
  await inspect(settings, request);
  const device = gpu({ model: MODEL, digest: settings.digest, port: settings.port, request });
  const control = new AbortController();
  const stopped = AbortSignal.any([control.signal, signal]);
  let heartbeat,
    state,
    failure,
    denied = false;
  const timer = setInterval(() => {
    if (heartbeat || stopped.aborted) return;
    heartbeat = client
      .device("heartbeat")
      .then((d) => {
        if (!active(d)) {
          state = d;
          control.abort();
        }
      })
      .catch((error) => {
        failure = error;
        control.abort();
      })
      .finally(() => {
        heartbeat = undefined;
      });
  }, heartbeatMs);
  async function send(body) {
    if (stopped.aborted && body.action !== "result") return { job: null };
    try {
      return await client.worker(body, body.action === "poll" ? stopped : undefined);
    } catch (error) {
      if (stopped.aborted) return { job: null };
      if (error.status === 403) denied = true;
      else if ([401, 410].includes(error.status)) failure = error;
      else throw error;
      control.abort();
      return { job: null };
    }
  }
  try {
    await serve(device, send, { directory, signal: stopped, index: settings.index, read });
  } finally {
    clearInterval(timer);
    await heartbeat;
  }
  if (failure) throw failure;
  if (signal.aborted) return;
  if (denied) {
    state = await client.device("status");
    if (active(state)) throw new ComputeError("Worker access was denied. Check your device in Compute.");
  }
  return state;
}

export async function start(settings, client, context) {
  const { signal, log } = context;
  let previous;
  let d = await client.device("status");
  if (["review", "active"].includes(d.state)) d = await client.device("heartbeat");
  while (!signal.aborted && d) {
    if (previous !== d.state) {
      log("Orbit Kitten · " + d.state);
      previous = d.state;
    }
    if (active(d)) {
      d = await session(settings, client, context);
    } else if (d.state === "paused" || d.state === "review") {
      // Hold no GPU resources while waiting for a moderator or resume.
      try {
        await delay(heartbeatMs, undefined, { signal });
      } catch (error) {
        if (signal.aborted) return;
        throw error;
      }
      d = await client.device("heartbeat");
    } else if (d.state === "pending") {
      throw new ComputeError("Enter your pairing code at https://space.ekza.io/compute first.");
    } else if (d.state === "paired" || d.testMs === null) {
      throw new ComputeError("Run node ekza-compute.mjs test before starting.");
    } else {
      throw new ComputeError("This device is not approved to receive jobs.");
    }
  }
}
