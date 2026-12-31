import { execFile } from "node:child_process";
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

export async function nvidiaLoad(index, command = execute) {
  if (!Number.isInteger(index) || index < 0 || index > 15) return;
  try {
    const { stdout } = await command(
      "nvidia-smi",
      ["--id=" + index, "--query-gpu=utilization.gpu", "--format=csv,noheader,nounits"],
      {
        timeout: 900,
        windowsHide: true,
        maxBuffer: 256,
        env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot },
      }
    );
    const value = stdout.trim();
    if (/^(?:0|[1-9][0-9]?|100)$/.test(value)) return Number(value);
  } catch {
    // No executable, timeout, or unsupported hardware. Keep serving requests.
  }
}
