import { test } from "node:test";
import assert from "node:assert/strict";
import { windowsVault } from "../gpu/compute-windows.mjs";

test("Windows protects the entire record with CurrentUser and passes secrets only on stdin", () => {
  const record = JSON.stringify({ key: "9".repeat(64), port: 11434, name: "Desktop" });
  const input = Buffer.from(record).toString("base64");
  const payload = Buffer.from("sealed").toString("base64");
  const operations = [];
  const vault = windowsVault("D:\\Windows", (file, args, options) => {
    assert.equal(file, "D:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe");
    assert.equal(options.cwd, "D:\\Windows\\System32");
    assert.equal(options.windowsHide, true);
    assert.deepEqual(options.stdio, ["pipe", "pipe", "pipe"]);
    assert.ok(!options.shell);
    assert.ok(args.includes("-NoProfile") && args.includes("-NonInteractive"));
    assert.match(args.at(-1), /DataProtectionScope\]::CurrentUser/);
    assert.ok(args.at(-1).includes("[Reflection.Assembly]::Load('System.Security, Version=4.0.0.0"));
    assert.ok(!args.at(-1).includes("Add-Type"));
    const visible = JSON.stringify({ args, env: options.env });
    assert.ok(![record, input, payload, "ExecutionPolicy"].some((value) => visible.includes(value)));
    if (args.at(-1).includes("::Protect(")) {
      assert.equal(options.input, input + "\r\n");
      operations.push("seal");
      return payload;
    }
    assert.ok(args.at(-1).includes("::Unprotect("));
    assert.equal(options.input, payload + "\r\n");
    operations.push("open");
    return input;
  });
  const sealed = vault.seal(record);
  assert.deepEqual(JSON.parse(sealed), { format: "ekza.compute.dpapi.v1", payload });
  assert.equal(vault.open(sealed), record);
  assert.deepEqual(operations, ["seal", "open"]);
});

test("Windows vault rejects invalid roots, plaintext, untrusted encodings and helper failures", () => {
  for (const root of ["", ".", "..\\Windows", "\\\\server\\Windows", "D:\\Windows\\..\\User"])
    assert.throws(() => windowsVault(root), /Windows PowerShell/);
  const vault = windowsVault("C:\\Windows", () => { throw Error("secret untrusted output"); });
  for (const payload of ["", "not-base-64", "A".repeat(4100)]) {
    assert.throws(() => vault.open(JSON.stringify({ format: "ekza.compute.dpapi.v1", payload })), /Windows/);
  }
  assert.throws(() => vault.open('{"key":"plaintext"}'), /Windows/);
  assert.throws(() => vault.seal("private"), (e) => !/private|untrusted/.test(e.message) && /Windows/.test(e.message));
});
