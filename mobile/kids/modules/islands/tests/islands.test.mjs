import assert from "node:assert/strict";
import { test } from "node:test";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { checkpoint, courses, resume } from "../courses.mjs";
import { approved, checkedFile, sandbox } from "../prepare.mjs";

function catalog() {
  const sha = "a".repeat(40);
  const releaseId = "b".repeat(64);
  return {
    entries: [{
      id: "counting-islands", releaseId, listed: true, mode: "frame",
      manifest: "https://raw.githubusercontent.com/ekza-space/counting-islands/" +
        sha + "/published/releases/" + releaseId + "/manifest.json",
      app: { schemaVersion: 1, units: 12, placements: ["kids"],
        permissions: ["save.self", "progress.self", "practice.append"] },
    }],
    revokedReleaseIds: [],
  };
}

test("only the chosen courses with matching owners and releases may be packaged", () => {
  const id = "counting-islands";
  assert.equal(approved(catalog(), id).repo, id);
  assert.throws(() => approved(catalog(), "nightshift"));
  for (const edit of [
    (c, e) => c.entries.push(e),
    (c, e) => c.revokedReleaseIds.push(e.releaseId),
    (_, e) => e.listed = false,
    (_, e) => e.manifest = e.manifest.replace("/ekza-space/", "/unknown/"),
    (_, e) => e.manifest = e.manifest.replace("a".repeat(40), "main"),
    (_, e) => e.releaseId = "d".repeat(64),
    (_, e) => e.app.permissions.push("chat"),
    (_, e) => e.app.units = 1,
    (_, e) => e.app.placements.push("hall"),
  ]) {
    const c = catalog();
    edit(c, c.entries[0]);
    assert.throws(() => approved(c, id));
  }
});

test("offline mode requires an exact local digest even if a different file exists", async () => {
  const root = fileURLToPath(new URL("../", import.meta.url));
  const filename = "islands.test.mjs";
  const bytes = await readFile(new URL(import.meta.url));
  const digest = createHash("sha256").update(bytes).digest("hex");
  assert.deepEqual(await checkedFile("tests", "", filename, digest, [root]), bytes);
  await assert.rejects(checkedFile("tests", "", filename, "a".repeat(64), [root]), /modified/);
  await assert.rejects(checkedFile("tests", "", filename, digest, []), /Missing/);
});

test("isolated document authorizes only the adapter and the verified script", () => {
  const original = "<head></head><body><script>1</script><!-- notice --></body>";
  const { document, scriptHashes } = sandbox(original);
  assert.equal(scriptHashes.length, 2);
  assert.match(document, /default-src 'none'; script-src 'sha256-/);
  assert.ok(document.includes(scriptHashes.join(" ")));
  assert.ok(document.endsWith(original.slice(6)));
  assert.throws(() => sandbox(original + "<script>2</script>"));
  assert.throws(() => sandbox("<head><script src='external'></script>"));
});

test("only local checkpoints survive, isolated by course and schema", () => {
  for (const [id, course] of courses) {
    for (const completed of [0, 1, 2, 3, course.units]) {
      const value = { stage: completed };
      const save = checkpoint(id, value, { total: course.units, completed, practice: "not stored" });
      assert.equal(save.stars, Math.min(3, completed));
      assert.deepEqual(resume(id, save), value);
      assert.equal(resume(id, { ...save, schema: 2 }), null);
      assert.equal(resume("other", save), null);
      assert.ok(!JSON.stringify(save).includes("not stored"));
    }
  }
});

test("bad snapshots cannot bypass the SDK limit or invent progress", () => {
  const progress = { total: 12, completed: 1 };
  const id = "moon-mail";
  const cyclic = {};
  cyclic.loop = cyclic;
  assert.equal(checkpoint(id, "a".repeat(65534), progress).stars, 1);
  for (const value of ["a".repeat(65535), "я".repeat(32768), cyclic, undefined]) {
    assert.throws(() => checkpoint(id, value, progress));
  }
  for (const completed of [-1, 13, 1.1, "2", null]) {
    assert.throws(() => checkpoint(id, {}, { ...progress, completed }));
  }
  assert.throws(() => checkpoint("constructor", {}, progress));
});
