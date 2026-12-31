import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { installPractice, unpackPractice } from "../omoba-package.mjs";

test("untrusted downloads never reach tar and a modified local game is never served", async () => {
  const root = await mkdtemp(join(tmpdir(), "space-package-"));
  try {
    assert.throws(
      () => unpackPractice(Buffer.from("not the pinned package"), root),
      /Unrecognized OMOBA download/
    );
    assert.deepEqual(await readdir(root), []);
    await writeFile(
      join(root, "BUILD_INFO.json"),
      JSON.stringify({ ekzaGame: 1, mode: "local-practice", sha256: {} })
    );
    await assert.rejects(installPractice(root), /Unrecognized OMOBA manifest/);
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});
