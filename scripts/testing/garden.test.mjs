import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { parseTree, stringifyTree } from "../../src/features/garden/kepos/document.mjs";

const root = new URL("../../src/features/garden/", import.meta.url);
const bundle = await build({
  entryPoints: [fileURLToPath(new URL("forest.ts", root))],
  bundle: true,
  format: "esm",
  platform: "node",
  write: false,
});
const { grow, fork, readingPath, selectPath, importPlant, commit, initial, canGrow } = await import(
  "data:text/javascript;base64," + Buffer.from(bundle.outputFiles[0].contents).toString("base64")
);

for (const file of ["example.tree.json", "example-v2.tree.json"]) {
  test("Kepos import, extension and export preserve " + file, async () => {
    const text = await readFile(new URL("kepos/" + file, root), "utf8");
    const plant = importPlant(parseTree(text));
    assert.deepEqual(JSON.parse(stringifyTree(plant.doc)), JSON.parse(text));
    const result = parseTree(stringifyTree(grow(plant, "More?", "Yes.").doc));
    assert.deepEqual({ ...result, turns: result.turns.slice(0, -1) }, plant.doc);
  });
}
test("Only selected ancestors and the chosen quote go to the tutor", () => {
  let p = grow(undefined, "Root", "Before. A quote. After.");
  p = grow(p, "Unrelated", "Secret");
  const branch = fork(p, p.doc.turns[0], "A quote.");
  assert.deepEqual(readingPath(branch), [{ question: "Root", answer: "A quote." }]);
  const child = grow(branch, "Child", "Leaf");
  const next = grow(child, "Another", "Here");
  assert.deepEqual(readingPath(next), [
    { question: "Child", answer: "Leaf" },
    { question: "Another", answer: "Here" },
  ]);
  assert.deepEqual(selectPath(next.doc, "root"), p.doc.turns);
  assert.deepEqual(
    selectPath(next.doc, child.branch).map((t) => t.question),
    ["Root", "Child", "Another"],
  );
  assert.equal(p.doc.branches.length, 0);
  assert.equal(commit(commit(initial, p), next).plants.length, 1);
});
test("Enforce the exchange and prompt bounds for imported trees", () => {
  const p = grow(undefined, "🤔".repeat(580), "🌳".repeat(790));
  const [pair] = readingPath(p);
  assert.equal(Array.from(pair.question).length, 500);
  assert.equal(Array.from(pair.answer).length, 650);
  const full = importPlant({
    ...p.doc,
    turns: Array.from({ length: 200 }, (_, i) => ({
      id: "turn" + i,
      question: "Q",
      answer: "A",
      branch: "root",
    })),
  });
  assert.equal(canGrow(full), false);
  assert.throws(() => grow(full, "more", "more"));
  assert.throws(() =>
    parseTree(JSON.stringify({ ...full.doc, turns: [{ ...full.doc.turns[0], branch: "missing" }] })),
  );
  assert.throws(() => parseTree(JSON.stringify({ ...full.doc, system: "extra" })));
});
