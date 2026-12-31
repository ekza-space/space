// One authenticated-by-OS local connection per reservation. Only a fixed
// workload name and state transitions cross it, never prompts or API keys.
import { createConnection } from "node:net";
import { join } from "node:path";
import { lstatSync } from "node:fs";
import { slotDirectory } from "./slot.mjs";

export const workloads = ["owner", "guest", "guide", "education", "studio"];
export const sharedGpu = () => {
  const setting = process.env.EKZA_GPU_SHARED;
  if (setting === undefined || setting === "0") return false;
  if (setting !== "1") throw Error("Set EKZA_GPU_SHARED to 0 or 1.");
  return true;
};

export function localSocket(directory = slotDirectory()) {
  if (process.platform === "win32") throw Error("Shared GPU mode requires macOS or Linux.");
  const lock = join(directory, "slot-0.lock");
  for (const path of [directory, lock]) {
    const stat = lstatSync(path);
    if (!stat.isDirectory() || stat.uid !== process.getuid() || stat.mode & 0o077)
      throw Error("Use a private GPU directory.");
  }
  const path = join(lock, "gpu.sock");
  if (Buffer.byteLength(path) >= 104) throw Error("GPU socket path is too long.");
  return path;
}

export const busy = () => Object.assign(Error("GPU unavailable"), { code: "EBUSY" });

function exchange(socket, command, signal) {
  return new Promise((resolve, reject) => {
    let line = "";
    const finish = (error) => {
      socket.off("data", data);
      socket.off("close", closed);
      signal.removeEventListener("abort", cancel);
      if (error) reject(error);
      else resolve(line.slice(0, -1));
    };
    const closed = () => finish(busy());
    const cancel = () => finish(signal.reason);
    const data = (part) => {
      line += part;
      if (line.length > 4096) return closed();
      if (line.endsWith("\n")) finish();
    };
    if (socket.destroyed) return closed();
    if (signal.aborted) return cancel();
    socket.on("data", data);
    socket.once("close", closed);
    signal.addEventListener("abort", cancel, { once: true });
    socket.write(command + "\n");
  });
}

function connect(directory) {
  const socket = createConnection(localSocket(directory));
  socket.setEncoding("utf8");
  socket.on("error", () => socket.destroy());
  return socket;
}

export async function control(command, directory) {
  if (
    !["status", "pause", "resume"].includes(command) &&
    !workloads.slice(1).some((kind) => command === "disable " + kind || command === "enable " + kind)
  )
    throw Error("Unknown GPU command.");
  const socket = connect(directory);
  try {
    const reply = await exchange(socket, command, AbortSignal.timeout(2000));
    if (reply === "busy") throw busy();
    return JSON.parse(reply);
  } finally {
    socket.destroy();
  }
}

export async function reserve(workload, signal, { immediate = false, directory } = {}) {
  if (!workloads.includes(workload)) throw Error("Unknown GPU workload.");
  signal?.throwIfAborted();
  const socket = connect(directory);
  try {
    const limit = AbortSignal.timeout(immediate ? 300 : 30000);
    const wait = signal ? AbortSignal.any([signal, limit]) : limit;
    const answer = await exchange(socket, (immediate ? "try " : "wait ") + workload, wait);
    if (answer !== "ready") throw busy();
    wait.throwIfAborted();
    if ((await exchange(socket, "begin", AbortSignal.timeout(2000))) !== "go") throw busy();
    let released = false;
    return async (uncertain = false, used = true) => {
      if (released) return;
      released = true;
      try {
        if (
          (await exchange(
            socket,
            uncertain ? "unknown" : used ? "done" : "unused",
            AbortSignal.timeout(2000)
          )) !== "ok"
        )
          throw busy();
      } finally {
        socket.destroy();
      }
    };
  } catch (error) {
    socket.destroy();
    throw error;
  }
}

// Reserve before checking the local model. Only a lost generation or stream
// leaves the backend in an unknown state. A failed preflight is safe to retry.
const direct = (operation) => operation();
export async function withGpu(workload, signal, operation, options) {
  if (!sharedGpu()) return operation(direct);
  const release = await reserve(workload, signal, options);
  let uncertain = false,
    used = false;
  const transfer = async (send) => {
    signal?.throwIfAborted();
    if (used) throw busy();
    used = true;
    uncertain = true;
    const result = await send();
    uncertain = false;
    return result;
  };
  try {
    signal?.throwIfAborted();
    return await operation(transfer);
  } finally {
    await release(uncertain, used);
  }
}
