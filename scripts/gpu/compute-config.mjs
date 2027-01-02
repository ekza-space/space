import { randomBytes } from "node:crypto";
import {
  closeSync,
  constants,
  fstatSync,
  lstatSync,
  mkdirSync,
  openSync,
  readFileSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { ComputeError, deviceName, hex } from "./compute-client.mjs";
import { windowsVault } from "./compute-windows.mjs";

const windows = process.platform === "win32";
const invalid = () =>
  new ComputeError(
    windows
      ? "Use the same Windows account and a valid local, protected device.json. Links are not supported."
      : "Use a private GPU directory (0700) and a valid device.json (0600) owned by you."
  );

function privateEntry(stat, mode) {
  return windows || (stat.uid === process.getuid() && (stat.mode & 0o777) === mode);
}

export function validSettings({ name, port, index }) {
  return (
    deviceName(name) &&
    Number.isInteger(port) &&
    port > 0 &&
    port <= 65535 &&
    (index === undefined || (Number.isInteger(index) && index >= 0 && index <= 15))
  );
}

// This file is separate from slot-0.lock and the old operator service. Never
// import a key from environment variables, arguments or another installation.
export function config(directory) {
  // Windows junctions show up as symbolic links in lstat. Check the
  // parent before creating the compute directory, even on first run.
  if (windows) {
    if (!/^[a-z]:\\/i.test(directory)) throw invalid();
    const parent = lstatSync(dirname(directory), { throwIfNoEntry: false });
    if (parent && !parent.isDirectory()) throw invalid();
  }
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const dir = lstatSync(directory);
  if (!dir.isDirectory() || !privateEntry(dir, 0o700)) throw invalid();
  const vault = windows ? windowsVault() : null;
  const file = join(directory, "device.json");
  function load() {
    let fd;
    try {
      if (windows && !lstatSync(file).isFile()) throw invalid();
      fd = openSync(file, windows ? "r" : constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    } catch (e) {
      if (e.code === "ENOENT") return;
      throw invalid();
    }
    try {
      const st = fstatSync(fd);
      if (!st.isFile() || !privateEntry(st, 0o600) || st.nlink !== 1 || st.size > (windows ? 4608 : 2048))
        throw invalid();
      const stored = readFileSync(fd, "utf8");
      const data = JSON.parse(vault ? vault.open(stored) : stored);
      if (!validSettings(data) || !hex(data.digest) || !hex(data.key)) throw invalid();
      return data;
    } catch {
      throw invalid();
    } finally {
      closeSync(fd);
    }
  }
  return {
    load,
    create({ name, port, index }, digest) {
      const data = { name, port, index, digest, key: randomBytes(32).toString("hex") };
      if (!validSettings(data) || !hex(digest)) throw invalid();
      // Persist before the request. A retry after a network failure must
      // address the same pending device and cannot replace a linked key.
      const text = JSON.stringify(data);
      writeFileSync(file, vault ? vault.seal(text) : text, { flag: "wx", mode: 0o600 });
      return data;
    },
    forget(key) {
      if (load()?.key === key) unlinkSync(file);
    },
  };
}
