import { execFileSync } from "node:child_process";
import { win32 } from "node:path";
import { ComputeError } from "./compute-client.mjs";

const format = "ekza.compute.dpapi.v1";
const invalid = () =>
  new ComputeError("Cannot protect or read device.json. Use Windows PowerShell with the same Windows account.");

// Use the Windows user profile, never a machine-wide key. The only variable
// in the command is the fixed operation name. Both inputs and results travel
// over anonymous pipes. Do not forward PowerShell diagnostics to the terminal.
function command(operation) {
  return [
    "$ErrorActionPreference = 'Stop'",
    // Resolve the framework assembly directly. Add-Type would autoload
    // PowerShell modules, which can block on a restricted module path.
    "[void][Reflection.Assembly]::Load('System.Security, Version=4.0.0.0, Culture=neutral, PublicKeyToken=b03f5f7f11d50a3a')",
    "$data = [Convert]::FromBase64String([Console]::In.ReadLine())",
    "$purpose = [Text.Encoding]::ASCII.GetBytes('ekza.compute.dpapi.v1')",
    "$scope = [Security.Cryptography.DataProtectionScope]::CurrentUser",
    "$out = [Security.Cryptography.ProtectedData]::" + operation + "($data, $purpose, $scope)",
    "[Console]::Out.Write([Convert]::ToBase64String($out))",
    "exit 0",
  ].join("; ");
}

function base64(text) {
  if (
    typeof text !== "string" ||
    !text.length ||
    text.length > 4096 ||
    Buffer.from(text, "base64").toString("base64") !== text
  )
    throw invalid();
  return text;
}

export function windowsVault(root = process.env.SystemRoot, run = execFileSync) {
  if (!/^[a-z]:\\Windows\\?$/i.test(root)) throw invalid();
  const system = win32.join(root, "System32");
  const powershell = win32.join(system, "WindowsPowerShell", "v1.0", "powershell.exe");
  // Windows PowerShell resolves the current profile and system assemblies
  // during startup. Pass only those OS settings, never arbitrary shell state.
  const env = { SystemRoot: root, WINDIR: root, PATH: system };
  for (const name of [
    "SystemDrive", "ProgramData", "ProgramFiles", "ProgramFiles(x86)", "ProgramW6432",
    "USERPROFILE", "APPDATA", "LOCALAPPDATA", "TEMP", "TMP", "USERNAME",
  ]) {
    if (process.env[name]) env[name] = process.env[name];
  }
  function transform(operation, input) {
    try {
      return base64(
        run(powershell, ["-NoLogo", "-NoProfile", "-NonInteractive", "-InputFormat", "Text", "-Command", command(operation)], {
          windowsHide: true,
          timeout: 15000,
          maxBuffer: 8192,
          encoding: "utf8",
          // One record per process. PowerShell must not wait for EOF on
          // the redirected Windows pipe while the caller waits for exit.
          input: base64(input) + "\r\n",
          stdio: ["pipe", "pipe", "pipe"],
          cwd: system,
          env,
        }).trim()
      );
    } catch {
      throw invalid();
    }
  }
  return {
    seal(text) {
      return JSON.stringify({ format, payload: transform("Protect", Buffer.from(text).toString("base64")) });
    },
    open(envelope) {
      const wrapped = JSON.parse(envelope);
      if (wrapped?.format !== format) throw invalid();
      return Buffer.from(transform("Unprotect", wrapped.payload), "base64").toString("utf8");
    },
  };
}
