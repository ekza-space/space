import { createHash } from "node:crypto";
import { createLocalModel } from "./local-model.mjs";

const invalid = () => new Error("Guide model unavailable");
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

// The operator grants an exact revision, including the local weights and generation schema.
export function manifestDigest(model, digest) {
  const descriptor = {
    profile: "guide.gemma4.v1",
    engine: "kepos.npc/1",
    template: "920b261",
    languages: ["en", "ru", "zh"],
    model,
    digest,
    options,
    format,
    think: false,
  };
  return createHash("sha256").update(JSON.stringify(descriptor)).digest("hex");
}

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
  async function available() {
    const current = await request(new URL("http://127.0.0.1:" + port + "/api/ps"), {
      signal: AbortSignal.timeout(3000),
      redirect: "error",
    });
    // Give other local workloads priority over an idle warm-up.
    if (!current.ok) throw invalid();
    const models = (await current.json()).models;
    return (
      Array.isArray(models) &&
      models.every((item) => (item.model ?? item.name) === model && (!item.digest || item.digest === digest))
    );
  }
  return {
    available,
    async warm() {
      if (!(await available())) throw Object.assign(invalid(), { code: "EBUSY" });
      // A cold model on disk can take longer to load than the room deadline.
      // Load without a visitor message before accepting any work.
      await generate({ prompt: "" }, AbortSignal.timeout(240_000));
      if (!(await ollama.vramBytes(AbortSignal.timeout(3000)))) throw invalid();
    },
    async run(job, signal) {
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
        signal ? AbortSignal.any([signal, AbortSignal.timeout(15_000)]) : AbortSignal.timeout(15_000)
      );
      const vram = await ollama.vramBytes(AbortSignal.timeout(800));
      if (!vram || typeof response !== "string" || Buffer.byteLength(response) > 8192) throw invalid();
      return { result: { model, done: true, response, prompt_eval_count, eval_count }, vram };
    },
  };
}
