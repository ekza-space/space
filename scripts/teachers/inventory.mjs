// Only the optional diagnostic reads device IDs. Raw output and failures stay local.
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { promisify } from "node:util";

export function deviceTags(raw, salt, visible) {
  const filter = visible == null || visible === "all" ? null : visible.split(",").map((s) => s.trim());
  const ids = new Set();
  for (const line of raw.trim().split(/\r?\n/)) {
    const [index, uuid] = line.split(",").map((s) => s.trim());
    if (!/^\d+$/.test(index) || !/^GPU-[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(uuid)) continue;
    if (filter && !filter.includes(index) && !filter.includes(uuid)) continue;
    ids.add(
      createHash("sha256")
        .update("ekza-gpu/" + salt + "/" + uuid.toLowerCase())
        .digest("hex"),
    );
  }
  return [...ids].slice(0, 16);
}

export async function inventory(salt) {
  if (!/^[a-f0-9]{32}$/.test(salt)) return;
  try {
    const { stdout } = await promisify(execFile)(
      "nvidia-smi",
      ["--query-gpu=index,uuid", "--format=csv,noheader"],
      { timeout: 3500, windowsHide: true, maxBuffer: 16384 },
    );
    const tags = deviceTags(stdout, salt, process.env.CUDA_VISIBLE_DEVICES);
    if (tags.length) return tags;
  } catch {
    // Unsupported or unavailable is unknown, never an inferred GPU.
  }
}
