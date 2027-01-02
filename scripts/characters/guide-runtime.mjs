import { gpuIndex, nvidiaLoad } from "./nvidia-load.mjs";
import { setTimeout as delay } from "node:timers/promises";
import { slotDirectory, withSlot } from "../gpu/slot.mjs";

// Do not tie samples to poll or result: either can block during a busy spell.
// The only reported value is utilization for the selected GPU, all apps combined.
function monitor(raw, send, read) {
  if (raw === undefined) return;
  let index;
  try {
    index = gpuIndex(raw);
  } catch {
    console.warn("Skipping Guide telemetry: expected EKZA_HALL_GPU_INDEX from 0 to 15.");
    return;
  }
  let pending = false;
  let stopped = false;
  async function sample() {
    if (pending || stopped) return;
    pending = true;
    try {
      const percent = await read(index);
      if (!stopped && Number.isInteger(percent) && percent >= 0 && percent <= 100) {
        await send({ action: "gpuLoad", gpuPercent: percent });
      }
    } catch {
      // A missed sample must not interrupt inference or be counted as zero.
    } finally {
      pending = false;
    }
  }
  const timer = setInterval(sample, 5000);
  timer.unref();
  void sample();
  return () => {
    stopped = true;
    clearInterval(timer);
  };
}

// Own the reservation before warming or polling. A normal stop drains the
// in-flight call and its reply before a different transport can start.
export function serve(device, send, { directory = slotDirectory(), signal, index, read = nvidiaLoad } = {}) {
  return withSlot(directory, async (uncertain) => {
    const stop = monitor(index, send, read);
    try {
      await loop(device, send, signal, uncertain);
    } finally {
      stop?.();
    }
  });
}

async function loop(device, send, signal, uncertain) {
  let ready = false;
  let unresolved = false;
  let refresh = 0;
  let retry = 1000;
  while (!signal?.aborted) {
    try {
      if (!ready || Date.now() >= refresh) {
        ready = false;
        try {
          await device.warm();
        } catch (error) {
          if (error.code !== "EBUSY") unresolved = true;
          throw error;
        }
        unresolved = false;
        if (signal?.aborted) return;
        refresh = Date.now() + 10 * 60_000;
        ready = true;
        console.log("Guide model loaded on GPU");
      }
      const { job } = await send({ action: "poll" });
      retry = 1000;
      if (!job) continue;
      const start = Date.now();
      let reply;
      try {
        if (!signal?.aborted) reply = await device.run(job);
        refresh = Date.now() + 10 * 60_000;
      } catch {
        unresolved = true;
        ready = false;
      }
      const { accepted } = await send({ action: "result", id: job.id, result: reply?.result ?? null });
      console.log(
        JSON.stringify({
          accepted: !!accepted && !!reply,
          ms: Date.now() - start,
          vram: reply?.vram,
          input: reply?.result.prompt_eval_count,
          output: reply?.result.eval_count,
        })
      );
    } catch {
      console.warn(ready ? "Guide relay unavailable" : "Guide model unavailable");
      try {
        await delay(retry, undefined, { signal });
      } catch (error) {
        if (!signal?.aborted) throw error;
      }
      retry = Math.min(ready ? 15_000 : 120_000, retry * 2);
    }
  }
  if (unresolved) uncertain();
}
