import { sharedGpu } from "../gpu/capacity.mjs";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { gpu } from "./guide-device.mjs";
import { serve } from "./guide-runtime.mjs";

export { gpu, serve };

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
    await serve(device, send, { signal: stop.signal, index: env.EKZA_HALL_GPU_INDEX });
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
    console.error("Guide or Compute already owns the local GPU reservation. Check the host before retrying.");
    process.exitCode = 1;
  }
}
