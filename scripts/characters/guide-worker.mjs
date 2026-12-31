import { readFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import { gpu } from "./guide-device.mjs";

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

export async function serve(device, send) {
  let ready = false;
  let refresh = 0;
  let retry = 1000;
  for (;;) {
    try {
      if (!ready || Date.now() >= refresh) {
        ready = false;
        await device.warm();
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
        reply = await device.run(job);
        refresh = Date.now() + 10 * 60_000;
      } catch {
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
      await delay(retry);
      retry = Math.min(ready ? 15_000 : 120_000, retry * 2);
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const env = process.env;
  const device = gpu({
    model: env.EKZA_MODEL,
    digest: env.EKZA_MODEL_DIGEST,
    port: Number(env.EKZA_OLLAMA_PORT),
  });
  await serve(device, relay(readFileSync(env.EKZA_HALL_WORKER_KEY_FILE, "utf8").trim()));
}
