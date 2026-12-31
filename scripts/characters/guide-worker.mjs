import { readFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import { createLocalModel } from "./local-model.mjs";

const endpoint = "https://wss.ekza.io/api/characters/guide/worker";
const invalid = () => new Error("Guide worker unavailable");
const options = { num_ctx: 4096, num_predict: 192, temperature: 0.55 };

// This host accepts text only. Never accept model URLs, executable tools,
// arbitrary generation settings or output grammars from a remote operator.
const format = {
  additionalProperties: false,
  properties: {
    reply: { maxLength: 240, minLength: 1, type: "string" },
    action: { enum: ["ask", "help", "press", "resist", "reconcile"], type: "string" },
    target: { enum: [1], type: "integer" },
  },
  required: ["reply", "action", "target"],
  type: "object",
};

export function gpu({ model, digest, port, request = fetch }) {
  if (!/^[a-f0-9]{64}$/.test(digest)) throw invalid();
  const checked = async (url, init) => {
    const res = await request(url, init);
    if (url.pathname !== "/api/tags" || !res.ok) return res;
    const body = await res.json();
    if (!body.models?.some((m) => m.name === model && m.digest === digest)) throw invalid();
    return { ok: true, json: async () => body };
  };
  const ollama = createLocalModel(model, checked, port);
  const generate = (input, signal) =>
    ollama.generate({ ...input, options, think: false, keep_alive: "15m" }, signal);
  return {
    async warm() {
      const current = await request(new URL("http://127.0.0.1:" + port + "/api/ps"), {
        signal: AbortSignal.timeout(3000),
        redirect: "error",
      });
      // Give other local workloads priority over an idle warm-up.
      if (!current.ok || (await current.json()).models?.some((item) => (item.model ?? item.name) !== model))
        throw invalid();
      // A cold model on disk can take longer to load than the room deadline.
      // Load without a visitor message before accepting any work.
      await generate({ prompt: "" }, AbortSignal.timeout(240_000));
      if (!(await ollama.vramBytes(AbortSignal.timeout(3000)))) throw invalid();
    },
    async run(job) {
      if (
        !job ||
        job.model !== model ||
        typeof job.prompt !== "string" ||
        typeof job.system !== "string" ||
        Buffer.byteLength(job.prompt) > 16000 ||
        Buffer.byteLength(job.system) > 5000
      )
        throw invalid();
      const { response, prompt_eval_count, eval_count } = await generate(
        { system: job.system, prompt: job.prompt, format },
        AbortSignal.timeout(15_000)
      );
      const vram = await ollama.vramBytes(AbortSignal.timeout(800));
      if (!vram || typeof response !== "string" || Buffer.byteLength(response) > 8192) throw invalid();
      return { result: { model, done: true, response, prompt_eval_count, eval_count }, vram };
    },
  };
}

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
