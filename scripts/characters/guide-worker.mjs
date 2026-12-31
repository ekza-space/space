import { sharedGpu } from "../gpu/capacity.mjs";
import { readFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import { gpu } from "./guide-device.mjs";
import { slotDirectory, withSlot } from "../gpu/slot.mjs";

export { gpu };

const endpoint = "https://wss.ekza.io/api/characters/guide/worker";
const invalid = () => new Error("Guide worker unavailable");

export function relay(key, request = fetch) {
  if (!/^[a-f0-9]{64}$/.test(key)) throw invalid();
  return async (body) => {
    const res = await request(endpoint, {
      method: "POST",
      redirect: "error",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + key },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(body.action === "poll" ? 17_000 : 4_000),
    });
    if (!res.ok) throw invalid();
    return res.json();
  };
}

// Own the reservation before warming or polling. A normal stop drains the
// in-flight call and its reply before a different transport can start.
export function serve(device, send, { directory = slotDirectory(), signal } = {}) {
  return withSlot(directory, (uncertain) => loop(device, send, signal, uncertain));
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

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (sharedGpu()) throw Error("Use compute-agent.mjs for managed Guide work.");
  const env = process.env;
  const device = gpu({
    model: env.EKZA_MODEL,
    digest: env.EKZA_MODEL_DIGEST,
    port: Number(env.EKZA_OLLAMA_PORT),
  });
  const stop = new AbortController();
  for (const name of ["SIGINT", "SIGTERM"]) process.once(name, () => stop.abort());
  const send = relay(readFileSync(env.EKZA_HALL_WORKER_KEY_FILE, "utf8").trim());
  try {
    await serve(device, send, { signal: stop.signal });
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
    console.error("Guide or Compute already owns the local GPU reservation. Check the host before retrying.");
    process.exitCode = 1;
  }
}
