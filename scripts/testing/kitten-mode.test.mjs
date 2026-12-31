import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connectPilot, connectionMode } from "../gpu/kitten-pilot.mjs";
import { reserve, control } from "../gpu/capacity.mjs";

test("GPU pilot defaults to personal and never guesses a public mode", () => {
  assert.equal(connectionMode(), "personal");
  for (const mode of ["personal", "donation", "commercial"]) assert.equal(connectionMode(mode), mode);
  for (const mode of ["", "public", "donation,commercial", "paid", null])
    assert.throws(() => connectionMode(mode));
});

test(
  "personal manager accepts only owner jobs and cannot be switched to sharing",
  { skip: process.platform === "win32", timeout: 5000 },
  async () => {
    const directory = mkdtempSync(join(tmpdir(), "eg-personal-"));
    const stop = new AbortController();
    const ready = Promise.withResolvers();
    const server = connectPilot("personal", { signal: stop.signal, ready: ready.resolve, directory });
    try {
      await Promise.race([ready.promise, server]);
      const status = await control("status", directory);
      assert.deepEqual(status.enabled, ["owner"]);
      for (const name of ["guide", "guest", "education", "studio"]) {
        await assert.rejects(control("enable " + name, directory));
        await assert.rejects(reserve(name, undefined, { directory, immediate: true }), { code: "EBUSY" });
      }
      const release = await reserve("owner", undefined, { directory });
      await release();
      assert.equal((await control("status", directory)).totals.owner.runs, 1);
    } finally {
      stop.abort();
      await server;
      rmSync(directory, { recursive: true, force: true });
    }
  }
);
