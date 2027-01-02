import { statfs } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { MODEL } from "../teachers/model.mjs";
import { personalBuild, isMlx } from "./local.mjs";
import { inspectLocalModel } from "./ollama.mjs";

// Only these public Ollama tags can be pulled. The default is the only one
// used by the Orbit Kitten worker. GB estimates describe storage, not VRAM.
const catalog = [
  { id: "orbit", tag: MODEL, gb: 18 },
  { id: "studio", tag: "gemma3:4b", gb: 3.4 },
  { id: "mlx", tag: "gemma4:26b", gb: 16 },
];

// Advisory only. Ollama can use a different volume or reuse cached layers.
// Never expose paths or the local model list to the browser.
async function diskSpace() {
  try {
    const { bavail, bsize } = await statfs(join(homedir(), ".ollama", "models"));
    return Math.max(0, Math.floor((bavail * bsize) / 1e8) / 10);
  } catch {
    return undefined;
  }
}

export function modelSetup(request, signal, appleSilicon = process.platform === "darwin" && process.arch === "arm64") {
  const entries = catalog.map((item) => ({
    ...item,
    state: item.id === "mlx" && !appleSilicon ? "unsupported" : "unknown",
  }));
  let bytes = 0, pending, abort, fetching, checking, freeGB;
  const snapshot = () => ({
    model: entries[0].state,
    downloaded: bytes,
    freeGB,
    fetching,
    library: entries.map((entry) => ({ ...entry })),
  });

  // Use only the launcher's local runtime or the saved installation's port.
  // Never send the full inventory or Ollama error text to the browser.
  async function inventory(origin, stop) {
    const result = await request(origin + "/api/tags", {
      redirect: "error",
      signal: AbortSignal.any([stop, AbortSignal.timeout(3500)]),
    });
    if (!result.ok) throw Error();
    const { models } = await result.json();
    if (!Array.isArray(models)) throw Error();
    return models;
  }

  async function inspect(entry, origin, digest, stop) {
    try {
      const mlx = entry.id === "mlx";
      const { details } = await inspectLocalModel({
        origin,
        model: entry.tag,
        digest: mlx ? personalBuild(entry.tag).digest : entry.id === "orbit" ? digest : undefined,
        request,
        signal: AbortSignal.any([stop, AbortSignal.timeout(6000)]),
      });
      return mlx && !isMlx(details) ? "incompatible" : "ready";
    } catch {
      return "incompatible";
    }
  }

  async function scan({ port = 11434, digest }) {
    const origin = "http://127.0.0.1:" + port;
    const models = await inventory(origin, signal).catch(() => null);
    freeGB = await diskSpace();
    await Promise.all(entries.map(async (entry) => {
      if (entry.state === "unsupported") return;
      if (!models) entry.state = "offline";
      else if (!models.some((item) => item?.name === entry.tag)) entry.state = "missing";
      else entry.state = await inspect(entry, origin, digest, signal);
    }));
  }

  async function download(entry, { port = 11434, digest }) {
    const origin = "http://127.0.0.1:" + port;
    const stop = AbortSignal.any([signal, abort.signal, AbortSignal.timeout(7200000)]);
    // Another tab or CLI might have installed this tag since the last check.
    if (!(await inventory(origin, stop)).some((item) => item?.name === entry.tag)) {
      const response = await request(origin + "/api/pull", {
        method: "POST",
        redirect: "error",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ model: entry.tag, stream: true }),
        signal: stop,
      });
      if (!response.ok) throw Error();
      await readProgress(response, (value) => { bytes = value; });
    }
    stop.throwIfAborted();
    entry.state = await inspect(entry, origin, digest, stop);
    stop.throwIfAborted();
  }

  return {
    snapshot,
    async check(target = {}) {
      if (pending) return;
      checking ??= scan(target).finally(() => { checking = undefined; });
      await checking;
    },
    pull(id = "orbit", target = {}) {
      const entry = entries.find((item) => item.id === id);
      if (entry?.state !== "missing" || pending || checking || signal.aborted) return false;
      abort = new AbortController();
      bytes = 0;
      fetching = id;
      entry.state = "downloading";
      pending = download(entry, target)
        .catch(() => { entry.state = abort.signal.aborted ? "missing" : "failed"; })
        .finally(() => { pending = fetching = undefined; });
      return true;
    },
    async cancel() {
      abort?.abort();
      await Promise.all([pending, checking]);
    },
  };
}

async function readProgress(response, progress) {
  const seen = new Map();
  const decoder = new TextDecoder();
  let line = "", success = false;
  const update = (text) => {
    if (!text.trim()) return;
    if (text.length > 65536) throw Error();
    const data = JSON.parse(text);
    if (data.error) throw Error();
    success = data.status === "success";
    if (typeof data.digest === "string" && Number.isSafeInteger(data.completed) && data.completed >= 0) {
      seen.set(data.digest, data.completed);
      if (seen.size > 256) throw Error();
      progress([...seen.values()].reduce((sum, size) => sum + size, 0));
    }
  };
  for await (const chunk of response.body) {
    const lines = (line + decoder.decode(chunk, { stream: true })).split("\n");
    line = lines.pop();
    if (line.length > 65536) throw Error();
    lines.forEach(update);
  }
  update(line + decoder.decode());
  if (!success) throw Error();
}
