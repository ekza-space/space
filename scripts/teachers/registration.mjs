// A saved grant is valid only for attributing work. Never store a user's Hub session here.
import { readFile, mkdir, rename, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { dirname, join } from "node:path";
import { homedir } from "node:os";

export function registrationFile(name) {
  return join(homedir(), ".config", "ekza-teachers", name + ".grant");
}

export async function savedGrant(file) {
  if (!file) return;
  try {
    const value = (await readFile(file, "utf8")).trim();
    if (/^[a-f0-9]{64}$/.test(value)) return value;
  } catch (e) {
    if (e.code !== "ENOENT") throw e;
  }
}

export async function storeGrant(file, grant) {
  if (!file || !/^[a-f0-9]{64}$/.test(grant)) throw Error("Invalid device registration.");
  await mkdir(dirname(file), { recursive: true, mode: 0o700 });
  const tmp = file + "." + randomUUID();
  await writeFile(tmp, grant + "\n", { flag: "wx", mode: 0o600 });
  await rename(tmp, file);
}
