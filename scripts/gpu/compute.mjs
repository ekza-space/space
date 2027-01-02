import { existsSync, realpathSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { ComputeError, deviceClient, website } from "./compute-client.mjs";
import { config, validSettings } from "./compute-config.mjs";
import { benchmark, inspect, start } from "./compute-run.mjs";
import { launchGui } from "./compute-gui.mjs";
import { gpuIndex } from "../characters/nvidia-load.mjs";
import { slotDirectory } from "./slot.mjs";

const command = "node ekza-compute.mjs ";
const help = [
  "Ekza Compute · Orbit Kitten · Windows, macOS or Linux · Node.js 22.13+",
  command + "gui  ·  Open the local GPU dashboard",
  command + 'connect [--port 11434] [--gpu 0] [--name "My GPU"]',
  command + "status | test | start | pause | resume | disconnect",
  "Press Ctrl+C once and wait for the worker to stop before closing the terminal.",
  "Connect pairs this computer. Test runs a local greeting and reports only elapsed milliseconds.",
  "Start serves public Orbit Kitten requests after approval. Keep it running to receive jobs.",
  "--gpu opts in to whole-device NVIDIA utilization samples. Ollama selects the hardware.",
].join("\n");

function options(args) {
  const values = {};
  for (let i = 0; i < args.length; i += 2) {
    const flag = args[i];
    if (!["--name", "--port", "--gpu"].includes(flag) || values[flag] !== undefined || !args[i + 1])
      throw new ComputeError(help);
    values[flag] = args[i + 1];
  }
  const settings = {};
  if (values["--port"]) {
    if (!/^[1-9][0-9]{0,4}$/.test(values["--port"])) throw new ComputeError(help);
    settings.port = Number(values["--port"]);
  }
  if (values["--name"]) settings.name = values["--name"].trim();
  if (values["--gpu"]) {
    try {
      settings.index = gpuIndex(values["--gpu"]);
    } catch {
      throw new ComputeError("Choose one NVIDIA GPU index from 0 to 15.");
    }
  }
  return settings;
}

function show(d, log) {
  log(d.name + " · " + d.state + (d.testMs === null ? "" : " · test " + d.testMs + " ms"));
  if (typeof d.online === "boolean") {
    const load =
      Number.isInteger(d.gpuPercent) && d.gpuPercent >= 0 && d.gpuPercent <= 100
        ? " · GPU " + d.gpuPercent + "%"
        : "";
    const replies = Number.isSafeInteger(d.replies) && d.replies >= 0 ? " · replies " + d.replies : "";
    log((d.online ? "Online" : "Offline") + load + replies);
  }
  if (d.state === "pending") log("Enter the code at " + website + ". Run connect again for a new code.");
  if (d.state === "paired") log("Run " + command + "test");
  if (d.state === "review") log("Waiting for approval. You can run " + command + "start to wait.");
  if (d.state === "paused")
    log("Run " + command + "resume for a local pause. Resume a website pause at " + website + ".");
  if (d.state === "active") log("Keep " + command + "start running to receive public tasks.");
}

async function pair(store, current, args, { log, request, now }) {
  const overrides = options(args);
  if (current && Object.entries(overrides).some(([k, v]) => current[k] !== v))
    throw new ComputeError("Already configured. Run status or disconnect before changing settings.");
  const settings = current ?? { name: "My GPU", port: 11434, ...overrides };
  if (!validSettings(settings)) throw new ComputeError(help);
  const digest = await inspect(settings, request);
  const record = current ?? store.create(settings, digest);
  const client = deviceClient(record.key, request, now);
  try {
    const { code, expiresAt } = await client.pair(record);
    log("Device " + record.name + " · model digest " + record.digest);
    log("In your open Compute tab or at " + website + " enter " + code);
    log("Expires " + new Date(expiresAt * 1000).toISOString() + ". Do not share this code.");
    log("After linking, run " + command + "test");
  } catch (error) {
    if (error.status !== 409) throw error;
    show(await client.device("status"), log);
  }
}

export async function compute(
  argv,
  {
    directory = slotDirectory(),
    request = fetch,
    log = console.log,
    signal = new AbortController().signal,
    now = Date.now,
    read,
  } = {}
) {
  const [action, ...args] = argv;
  if (action === "gui" && !args.length) return launchGui({ directory, request, log, signal, now, read });
  if (!action || ["help", "--help", "-h"].includes(action)) return log(help);
  if (
    !["connect", "status", "test", "start", "pause", "resume", "disconnect"].includes(action) ||
    (args.length && action !== "connect")
  )
    throw new ComputeError(help);
  const store = config(directory);
  const settings = store.load();
  const context = { directory, request, log, signal, now, read };
  if (action === "connect") return pair(store, settings, args, context);
  if (!settings) {
    if (action === "disconnect" || action === "status")
      return log("Not connected. Run " + command + "connect");
    throw new ComputeError("Run " + command + "connect first.");
  }
  const client = deviceClient(settings.key, request, now);
  if (action === "disconnect") {
    try {
      const device = await client.device("revoke");
      if (device.state !== "revoked") throw new ComputeError("Revocation not confirmed. Retry disconnect.");
    } catch (error) {
      // A server-confirmed missing or expired credential cannot receive work.
      // Keep local credentials on network failures for a later revocation.
      if (![401, 410].includes(error.status)) throw error;
    }
    store.forget(settings.key);
    return log("Device disconnected. Local credentials removed.");
  }
  if (action === "start") return start(settings, client, context);
  if (action === "test") {
    const device = await client.device("status");
    if (!["paired", "review", "active"].includes(device.state))
      throw new ComputeError("Link and enable the device at " + website + " before testing.");
    log("Running a local Orbit Kitten greeting. Only the time in milliseconds is reported.");
    const ms = await benchmark(settings, context);
    if (!signal.aborted && ms) show(await client.device("test", ms), log);
    return;
  }
  show(await client.device(action), log);
}

// Node resolves symlinked directories (for example macOS /var) before
// populating import.meta.url. Earlier Node 22 versions lack import.meta.main.
if (
  import.meta.main ??
  (process.argv[1] &&
    existsSync(process.argv[1]) &&
    import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href)
) {
  if (process.platform !== "win32") process.umask(0o077);
  const stop = new AbortController();
  for (const name of ["SIGINT", "SIGTERM", "SIGHUP"]) process.once(name, () => stop.abort());
  try {
    const [major, minor] = process.versions.node.split(".").map(Number);
    if (!["darwin", "linux", "win32"].includes(process.platform) || major < 22 || (major === 22 && minor < 13))
      throw new ComputeError("Use Node.js 22.13 or later on Windows, macOS or Linux.");
    await compute(process.argv.slice(2), { signal: stop.signal });
  } catch (error) {
    const fallback =
      error.code === "EEXIST"
        ? "GPU slot reserved. Check running processes and Ollama before retrying."
        : "Compute failed. Check local permissions, Ollama and your connection.";
    console.error(error instanceof ComputeError ? error.message : fallback);
    process.exitCode = 1;
  }
}
