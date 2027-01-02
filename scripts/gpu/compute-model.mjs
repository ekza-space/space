import { MODEL } from "../teachers/model.mjs";

const origin = "http://127.0.0.1:11434";

// The launcher can only ask the local runtime for the single pilot model.
// No URL, model, filesystem path or credentials are accepted from the UI.
export function modelSetup(request, signal) {
  let state = "unknown",
    bytes = 0,
    pending,
    abort;
  const snapshot = () => ({ model: state, downloaded: bytes });

  async function check() {
    if (pending) return;
    try {
      const result = await request(origin + "/api/tags", {
        redirect: "error",
        signal: AbortSignal.any([signal, AbortSignal.timeout(3500)]),
      });
      if (!result.ok) throw Error();
      const { models } = await result.json();
      if (!Array.isArray(models)) throw Error();
      state = models.some((item) => item?.name === MODEL) ? "ready" : "missing";
    } catch {
      state = "offline";
    }
  }

  async function download() {
    const response = await request(origin + "/api/pull", {
      method: "POST",
      redirect: "error",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ model: MODEL, stream: true }),
      signal: AbortSignal.any([signal, abort.signal, AbortSignal.timeout(7200000)]),
    });
    if (!response.ok) throw Error();
    const seen = new Map();
    const decoder = new TextDecoder();
    let line = "",
      success = false;
    const update = (text) => {
      if (!text.trim()) return;
      const data = JSON.parse(text);
      if (data.error) throw Error();
      success = data.status === "success";
      if (typeof data.digest === "string" && Number.isSafeInteger(data.completed) && data.completed >= 0) {
        if (seen.size > 256) throw Error();
        seen.set(data.digest, data.completed);
        bytes = [...seen.values()].reduce((sum, size) => sum + size, 0);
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

  return {
    snapshot,
    check,
    pull() {
      if (state !== "missing" || pending) return false;
      abort = new AbortController();
      bytes = 0;
      state = "downloading";
      pending = download()
        .then(
          () => {
            state = "ready";
          },
          () => {
            state = abort.signal.aborted ? "missing" : "failed";
          }
        )
        .finally(() => {
          pending = undefined;
        });
      return true;
    },
    async cancel() {
      abort?.abort();
      await pending;
    },
  };
}
