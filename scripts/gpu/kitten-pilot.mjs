import { spawn } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { manage } from "./manager.mjs";

export function connectionMode(mode = "personal") {
  if (!["personal", "commercial", "donation"].includes(mode))
    throw Error("Choose personal, commercial or donation.");
  return mode;
}

// Keep personal use out of the public job queue altogether. Even an enable
// command cannot add a guest or guide workload to this manager.
export async function connectPilot(mode, { signal, directory, ready } = {}) {
  if (connectionMode(mode) === "personal") return manage({ signal, directory, ready, allow: [] });
  // Each shared experiment starts a fresh, isolated pool. The worker and
  // scheduler agree on the mode before registration. No live credentials.
  const runner = fileURLToPath(new URL("../testing/compute-pilot.integration.mjs", import.meta.url));
  const child = spawn(process.execPath, ["--test", runner], {
    signal,
    stdio: "inherit",
    env: { ...process.env, EKZA_KITTEN_GPU_MODE: mode },
  });
  await new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("exit", (code) => (code === 0 ? resolve() : reject(Error("Kitten pilot failed"))));
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.length > 3) throw Error("Select a single mode.");
  process.umask(0o077);
  const mode = connectionMode(process.argv[2]);
  const stop = new AbortController();
  if (mode === "personal") {
    for (const event of ["SIGINT", "SIGTERM"]) process.once(event, () => stop.abort());
  }
  console.log("Kitten GPU mode", mode);
  await connectPilot(mode, {
    signal: stop.signal,
    ready: () => console.log("Owner only. Use EKZA_GPU_SHARED=1 for local clients."),
  });
}
