import { execFile } from "node:child_process";
import { win32 } from "node:path";
import { promisify } from "node:util";

const execute = promisify(execFile);

// The operator chooses one physical device. No inventory or identifiers
// leave this process. A missing reading is different from idle hardware.
export function gpuIndex(value) {
  if (Number.isInteger(value) && value >= 0 && value <= 15) return value;
  if (typeof value !== "string" || !/^(?:[0-9]|1[0-5])$/.test(value))
    throw new Error("Choose one NVIDIA GPU index from 0 to 15.");
  return Number(value);
}

// Users often launch Compute in Downloads. On Windows, never search the
// current directory or inherited PATH for a program or its supporting DLLs.
async function windowsSample(command, args, options, env) {
  const root = env.SystemRoot;
  if (!/^[a-z]:\\Windows\\?$/i.test(root)) return;
  const system = win32.join(root, "System32");
  const run = (directory) =>
    command(win32.join(directory, "nvidia-smi.exe"), args, {
      ...options,
      cwd: directory,
      env: { PATH: system, SystemRoot: root },
    });
  try {
    return await run(system);
  } catch (error) {
    // Older drivers may only install the utility in the 64-bit NVSMI folder.
    const programs = env.ProgramW6432 || env.ProgramFiles;
    if (error.code !== "ENOENT" || !/^[a-z]:\\Program Files\\?$/i.test(programs)) return;
    return run(win32.join(programs, "NVIDIA Corporation", "NVSMI"));
  }
}

export async function nvidiaLoad(index, command = execute, { platform = process.platform, env = process.env } = {}) {
  if (!Number.isInteger(index) || index < 0 || index > 15) return;
  const args = ["--id=" + index, "--query-gpu=utilization.gpu", "--format=csv,noheader,nounits"];
  const options = { timeout: 900, windowsHide: true, maxBuffer: 256 };
  try {
    const sample =
      platform === "win32"
        ? await windowsSample(command, args, options, env)
        : await command("nvidia-smi", args, { ...options, env: { PATH: env.PATH, SystemRoot: env.SystemRoot } });
    const value = sample?.stdout?.trim();
    if (/^(?:0|[1-9][0-9]?|100)$/.test(value)) return Number(value);
  } catch {
    // No executable, timeout, or unsupported hardware. Keep serving requests.
  }
}
