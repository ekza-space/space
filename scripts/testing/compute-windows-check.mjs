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
    // Distinguish process startup from a blocked input pipe using fixed
    // public data. Never print environment, shell output, or protected data.
    for (const [phase, command, input] of [
      ["startup", "[Console]::Write('ok')", false],
      ["with redirected input", "[Console]::Write('ok')", true],
      ["console input", "[Console]::Write([Console]::In.ReadLine())", true],
      ["pipeline input", "[Console]::Write(@($input)[0])", true],
      ["system assembly", "Add-Type -AssemblyName System.Security; [Console]::Write('ok')", false],
    ]) {
      try {
        const out = execFileSync(file, [...args.slice(0, -1), command], {
          ...options, timeout: 5000, input: input ? "ok\r\n" : undefined,
          stdio: [input ? "pipe" : "ignore", "pipe", "pipe"],
        });
        console.log(phase, out.trim() === "ok");
      } catch (e) {
        console.log(phase, e.code, e.status);
      }
    }
    throw error;
  } finally {
    console.log("PowerShell elapsed (ms)", Date.now() - started);
  }
});
const value = "Ekza Compute Windows CI";
assert.equal(vault.open(vault.seal(value)), value);
