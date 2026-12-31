// No relay, socket or enrollment side effects. These checks are shared by
// personal integrations and the education worker.
import { availableParallelism } from "node:os";
import { MODEL, BUILD } from "../teachers/model.mjs";

// Pin each personal variant independently. Ollama's short 26b tag can also
// resolve to a different build on other platforms or after a pull.
const defaultBuild = Object.freeze({ model: MODEL, digest: BUILD });
const mlxBuild = Object.freeze({
  model: "gemma4:26b",
  digest: "48eb98ec778c163d87f69d735fcdd79e345063af9af4685613fd018ae5debf5e",
});

export function personalBuild(model = MODEL) {
  if (model === defaultBuild.model) return defaultBuild;
  if (model === mlxBuild.model) return mlxBuild;
  throw Error("Unsupported personal GPU model.");
}

function probeSignal(signal) {
  const timeout = AbortSignal.timeout(6000);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
}

export function endpoint(input) {
  const url = new URL(input);
  if (
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !(
      url.protocol === "https:" ||
      (url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))
    )
  )
    throw Error("Use HTTPS or a loopback URL, without credentials or query parameters.");
  return url.href.replace(/\/$/, "");
}
// The education worker always uses the original build.
export async function verifyLocal(config, signal) {
  return verifyBuild(config, signal, defaultBuild);
}

async function verifyBuild(config, signal, build) {
  const base = endpoint(config.baseURL);
  const url = new URL(base);
  if (
    config.provider !== "ollama" ||
    !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ||
    url.pathname !== "/" ||
    config.apiKeyEnv
  )
    throw Error("Use a local Ollama daemon.");
  const res = await fetch(base + "/api/tags", { redirect: "error", signal: probeSignal(signal) });
  if (!res.ok) throw Error("Local Ollama unavailable.");
  const data = await res.json();
  const found = data.models?.find((m) => m.name === config.model);
  if (
    config.model !== build.model ||
    found?.digest !== build.digest ||
    !found ||
    !found.size ||
    found.remote_model ||
    found.remote_host ||
    found.details?.remote_host ||
    /cloud/i.test(found.name)
  )
    throw Error("Install the approved local Gemma 26B build.");
}

// Fixed on the host. Applications can pass chat messages and a cancellation
// signal, never a provider URL, credentials, another model or an Ollama route.
export function privateGpu({ port = 11434, contextSize = 4096, model = MODEL } = {}) {
  const build = personalBuild(model);
  if (
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535 ||
    !Number.isInteger(contextSize) ||
    contextSize < 2048 ||
    contextSize > 32768
  )
    throw Error("Invalid local GPU configuration.");
  const baseURL = "http://127.0.0.1:" + port;
  const config = { provider: "ollama", model, baseURL };
  async function check(signal) {
    await verifyBuild(config, signal, build);
    const res = await fetch(baseURL + "/api/show", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ model }),
      redirect: "error",
      signal: probeSignal(signal),
    });
    if (!res.ok) throw Error("Local model unavailable.");
    const info = await res.json();
    if (
      info.remote_host ||
      info.remote_model ||
      info.details?.remote_host ||
      (build === mlxBuild &&
        (info.details?.runner !== "mlx" ||
          info.details?.family !== "gemma4" ||
          info.details?.quantization_level !== "nvfp4")) ||
      !info.capabilities?.includes("completion")
    )
      throw Error("Expected local text generation.");
  }
  async function loaded() {
    const res = await fetch(baseURL + "/api/ps", { redirect: "error", signal: probeSignal() });
    if (!res.ok) throw Error("Local GPU unavailable.");
    const row = (await res.json()).models?.find((m) => m.name === model && m.digest === build.digest);
    return row ? { bytes: row.size, vram: row.size_vram } : null;
  }
  async function generate(messages, { signal, onText, maxTokens = 2048, threads }) {
    if (
      !Array.isArray(messages) ||
      !messages.length ||
      messages.length > 64 ||
      messages.some(
        (m) => !["user", "assistant", "system"].includes(m?.role) || typeof m.content !== "string",
      ) ||
      !Number.isSafeInteger(maxTokens) ||
      maxTokens < 1 ||
      typeof onText !== "function"
    )
      throw Error("Invalid chat.");
    const turns = messages.map(({ role, content }) => ({ role, content }));
    if (Buffer.byteLength(JSON.stringify(turns)) > 2 * 1024 * 1024) throw Error("context");
    const deadline = AbortSignal.timeout(300000);
    const abort = signal ? AbortSignal.any([deadline, signal]) : deadline;
    await check(abort);
    const res = await fetch(baseURL + "/api/chat", {
      method: "POST",
      headers: { "content-type": "application/json" },
      redirect: "error",
      signal: abort,
      body: JSON.stringify({
        model,
        messages: turns,
        stream: true,
        think: false,
        options: {
          num_ctx: contextSize,
          num_predict: Math.min(maxTokens, 4096),
          ...(Number.isSafeInteger(threads) && threads > 0
            ? { num_thread: Math.min(threads, availableParallelism()) }
            : {}),
        },
      }),
    });
    if (!res.ok || !res.body) throw Error("compute");
    let buffer = "",
      size = 0;
    for await (const chunk of res.body.pipeThrough(new TextDecoderStream())) {
      abort.throwIfAborted();
      buffer += chunk;
      if (buffer.length > 1024 * 1024) throw Error("compute");
      let at;
      while ((at = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, at).trim();
        buffer = buffer.slice(at + 1);
        if (!line) continue;
        const row = JSON.parse(line);
        if (row.error || row.model !== model || typeof row.message?.content !== "string")
          throw Error("compute");
        const text = row.message.content;
        size += text.length;
        if (size > 64000) throw Error("context");
        if (text) onText(text);
        if (row.done === true && size > 0) return { tokens: row.eval_count, reason: row.done_reason };
      }
    }
    throw Error("Incomplete local response.");
  }
  return Object.freeze({ model, contextSize, check, loaded, generate });
}
