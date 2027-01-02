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
import { join } from "node:path";
import { ComputeError, deviceName, hex } from "./compute-client.mjs";

const invalid = () =>
  new ComputeError("Use a private GPU directory (0700) and a valid device.json (0600) owned by you.");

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
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const dir = lstatSync(directory);
  if (!dir.isDirectory() || dir.uid !== process.getuid() || (dir.mode & 0o777) !== 0o700) throw invalid();
  const file = join(directory, "device.json");
  function load() {
    let fd;
    try {
      fd = openSync(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    } catch (e) {
      if (e.code === "ENOENT") return;
      throw invalid();
    }
    try {
      const st = fstatSync(fd);
      if (
        !st.isFile() ||
        st.uid !== process.getuid() ||
        (st.mode & 0o777) !== 0o600 ||
        st.nlink !== 1 ||
        st.size > 2048
      )
        throw invalid();
      const data = JSON.parse(readFileSync(fd, "utf8"));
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
      writeFileSync(file, JSON.stringify(data), { flag: "wx", mode: 0o600 });
      return data;
    },
    forget(key) {
      if (load()?.key === key) unlinkSync(file);
    },
  };
}
