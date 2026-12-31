import { setTimeout as sleep } from "node:timers/promises";

// Queue-based Runpod Serverless endpoint with an Ekza handler. No auto-discovery,
// dynamic origins, submission retries, or credentials read from the environment.
const invalid = () => Error("Runpod job unavailable");
const idPattern = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,127}$/;
const terminal = new Set(["FAILED", "CANCELLED", "TIMED_OUT"]);
const pending = new Set(["IN_QUEUE", "IN_PROGRESS"]);

async function packet(response) {
  if (!response.ok || !response.body) throw invalid();
  const reader = response.body.getReader();
  const chunks = [];
  let length = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > 16384) throw invalid();
      chunks.push(value);
    }
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } finally {
    await reader.cancel().catch(() => {});
  }
}

export function runpodQueue({ endpoint, key, request }) {
  if (
    typeof endpoint !== "string" ||
    !/^[a-zA-Z0-9_-]{4,64}$/.test(endpoint) ||
    typeof key !== "string" ||
    !/^[!-~]{8,512}$/.test(key) ||
    typeof request !== "function"
  )
    throw Error("Invalid Runpod configuration");
  const base = "https://api.runpod.ai/v2/" + endpoint + "/";
  function call(path, method, signal, data) {
    return request(base + path, {
      method,
      redirect: "error",
      credentials: "omit",
      cache: "no-store",
      headers: { authorization: "Bearer " + key, "content-type": "application/json" },
      ...(data ? { body: JSON.stringify(data) } : {}),
      signal,
    });
  }
  return {
    async generate(input, signal) {
      signal.throwIfAborted();
      let id;
      let finished = false;
      try {
        let row = await packet(
          await call("run", "POST", signal, {
            input,
            policy: { executionTimeout: 10000, ttl: 15000 },
          })
        );
        if (typeof row?.id !== "string" || !idPattern.test(row.id)) throw invalid();
        id = row.id;
        for (;;) {
          signal.throwIfAborted();
          if (row?.id !== id) throw invalid();
          if (row.status === "COMPLETED") {
            finished = true;
            return row.output;
          }
          if (terminal.has(row.status)) {
            finished = true;
            throw invalid();
          }
          if (!pending.has(row.status)) throw invalid();
          await sleep(120, undefined, { signal });
          row = await packet(await call("status/" + id, "GET", signal));
        }
      } catch {
        // Never expose the provider's error body, auth header or prompt.
        throw invalid();
      } finally {
        if (id && !finished) {
          // Independent timeout. A cancellation request is not a billing receipt.
          try {
            const response = await call("cancel/" + id, "POST", AbortSignal.timeout(600));
            await response.body?.cancel();
          } catch {}
        }
      }
    },
  };
}
