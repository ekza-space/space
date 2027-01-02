import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { windowsVault } from "../gpu/compute-windows.mjs";

// A fixed, public string isolates Windows startup and DPAPI failures from
// package installation and the integration suite. No device file is used.
assert.equal(process.platform, "win32");
const vault = windowsVault(process.env.SystemRoot, (file, args, options) => {
  const started = Date.now();
  try {
    return execFileSync(file, args, options);
  } catch (error) {
    console.error("Windows helper failed", error.code, error.status, error.signal);
    throw error;
  } finally {
    console.log("PowerShell elapsed (ms)", Date.now() - started);
  }
});
const value = "Ekza Compute Windows CI";
assert.equal(vault.open(vault.seal(value)), value);
