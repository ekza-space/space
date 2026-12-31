const OLLAMA = "http://127.0.0.1:11434";

function remote(info) {
  return [info, info?.details].some(
    (row) =>
      row &&
      (row.remote_host ||
        row.remote_model ||
        row.cloud ||
        [row.name, row.model, row.parent_model].some((value) => /cloud/i.test(value)))
  );
}

// Studio designs and hall conversations must stay on the configured machine.
// Never send player text to a substitute model, cloud tag or redirect.
export function createLocalModel(model, request = fetch) {
  if (
    typeof model !== "string" ||
    model.length > 128 ||
    /cloud/i.test(model) ||
    !/^[\w.-]+(?:\/[\w.-]+)*(?::[\w.-]+)?$/.test(model)
  ) {
    throw new Error("Invalid operator name or model.");
  }

  async function post(path, body, signal) {
    const res = await request(new URL(path, OLLAMA), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      redirect: "error",
      signal,
    });
    if (!res.ok) throw new Error("Local inference unavailable.");
    return res.json();
  }

  let digest;
  async function checkLocal(signal) {
    const res = await request(new URL("/api/tags", OLLAMA), { redirect: "error", signal });
    if (!res.ok) throw new Error("Local Ollama unavailable.");
    const tag = (await res.json()).models?.find((item) => item.name === model);
    if (
      !tag ||
      remote(tag) ||
      !(tag.size > 0) ||
      !/^[a-f0-9]{64}$/.test(tag.digest) ||
      (digest && tag.digest !== digest)
    ) {
      throw new Error("Expected the installed local model.");
    }
    const info = await post("/api/show", { model }, signal);
    if (remote(info) || !Array.isArray(info.capabilities) || !info.capabilities.includes("completion")) {
      throw new Error("Expected local text generation.");
    }
    // Another hall request can finish its first verification while we await show.
    if (digest && tag.digest !== digest) throw new Error("Local model changed.");
    digest = tag.digest;
  }

  async function generate(options, signal) {
    await checkLocal(AbortSignal.any([signal, AbortSignal.timeout(5_000)]));
    const data = await post("/api/generate", { ...options, model, stream: false }, signal);
    if (data.model !== model || data.done !== true || data.done_reason === "length")
      throw new Error("Incomplete generation.");
    return data;
  }

  return { checkLocal, generate };
}
