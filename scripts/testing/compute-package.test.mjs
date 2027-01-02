import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { strFromU8, strToU8, unzipSync } from "fflate";
import { computePackage } from "../gpu/compute-package.mjs";

const client = strToU8("console.log(JSON.stringify(process.argv.slice(1)));");

test("Compute ZIP contains the exact client and launchers that do not install software", () => {
  const zip = computePackage(client);
  assert.deepEqual(computePackage(client), zip);
  const files = unzipSync(zip);
  assert.deepEqual(Object.keys(files).sort(), [
    "Ekza Compute/Linux.sh",
    "Ekza Compute/Mac.command",
    "Ekza Compute/README.txt",
    "Ekza Compute/Windows.cmd",
    "Ekza Compute/ekza-compute.mjs",
  ]);
  assert.deepEqual(files["Ekza Compute/ekza-compute.mjs"], client);
  const windows = strFromU8(files["Ekza Compute/Windows.cmd"]);
  assert.ok(windows.includes('set "client=%~dp0ekza-compute.mjs"'));
  assert.ok(windows.includes('"%ProgramFiles%\\nodejs\\node.exe" "%client%" gui\r\n'));
  assert.doesNotMatch(windows, /%PATH%|powershell|curl|start |npm/i);
});

test("Mac and Linux launchers run the adjacent client from a path with spaces", {
  skip: process.platform === "win32" || !existsSync("/usr/bin/unzip"),
}, (t) => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "Ekza GPU тест & ")));
  t.after(() => rmSync(root, { force: true, recursive: true }));
  const zip = join(root, "ekza-compute.zip");
  writeFileSync(zip, computePackage(client));
  execFileSync("/usr/bin/unzip", ["-q", zip, "-d", root]);
  const dir = join(root, "Ekza Compute");
  for (const name of ["Mac.command", "Linux.sh"]) {
    const launcher = join(dir, name);
    assert.ok(statSync(launcher).mode & 0o100);
    const args = execFileSync(launcher, [], { cwd: root, encoding: "utf8", timeout: 15000 });
    assert.deepEqual(JSON.parse(args), [join(dir, "ekza-compute.mjs"), "gui"]);
  }
});
