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
const { grow, fork, readingPath, readingCursor, selectPath, importPlant, commit, initial, canGrow } =
  await import(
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
  assert.equal(readingCursor(p).turn.question, "Root");
  assert.equal(readingCursor(branch).turn.question, "Root");
  assert.equal(readingCursor(next).turn.question, "Child");
  assert.equal(readingCursor(next, next.doc.turns.at(-1).id).turn.question, "Another");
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

async function gardenModule(file) {
  const built = await build({
    entryPoints: [fileURLToPath(new URL(file, root))],
    bundle: true,
    platform: "node",
    format: "esm",
    write: false,
  });
  return import(
    "data:text/javascript;base64," + Buffer.from(built.outputFiles[0].contents).toString("base64")
  );
}

test("public plots stay aligned across collections and the walkable boundary scales with the grove", async () => {
  const { planGarden, nearestPlot, visibleGarden, approachPosition } = await gardenModule("layout.ts");
  const entries = Array.from({ length: 12 }, (_, i) => ({ id: "public" + i, author: "reader " + i }));
  const plants = Array.from({ length: 18 }, (_, i) => ({ key: "local" + i }));
  const empty = planGarden([], [], "");
  const guests = planGarden([], entries, "");
  const visitors = planGarden(plants, entries, "local17");
  assert.ok(empty.radius >= 20 && visitors.radius > empty.radius);
  assert.deepEqual(guests.plots.slice(1), visitors.plots.slice(1, 13));
  assert.equal(visitors.plots[0].local.key, "local17");
  assert.equal(visitors.plots.length, 25);
  for (const plot of visitors.plots) {
    const [x, , z] = plot.position;
    assert.ok(Math.hypot(x, z) + 4 < visitors.radius);
    assert.equal(nearestPlot(visitors.plots, [x, 2, z])?.key, plot.key);
    if (plot.entry) assert.equal(nearestPlot(visitors.plots, approachPosition(plot.position))?.key, plot.key);
    for (const other of visitors.plots) {
      if (plot !== other) assert.ok(Math.hypot(other.position[0] - x, other.position[2] - z) > 5);
    }
  }
  const link = visibleGarden({
    entries,
    plants,
    active: "local17",
    publication: "other",
    guestTree: {
      doc: { turns: [{}], branches: [], title: "Shared" },
      sourceAuthor: "Ada",
    },
  });
  assert.equal(link.plots[0].entry.author, "Ada");
  assert.equal(link.plots[0].local, undefined);
});

test("visits to public trees never overwrite a local tree, even if responses arrive out of order", async () => {
  const { Garden } = await gardenModule("session.ts");
  const local = importPlant(parseTree(await readFile(new URL("kepos/example-v2.tree.json", root), "utf8")));
  const pending = new Map();
  const garden = new Garden(
    "guest",
    {
      snapshot: () => ({ online: true }),
      grove: ({ id }) => new Promise((resolve) => pending.set(id, resolve)),
    },
    () => {},
  );
  garden.set({ ...commit(initial, local), ready: true, draft: "unsent" });
  garden.visit("first");
  garden.visit("second");
  const reply = async (id) => {
    pending.get(id)({
      author: id,
      data: Buffer.from(stringifyTree({ ...local.doc, title: id })).toString("base64"),
      last: true,
    });
    await new Promise((resolve) => setImmediate(resolve));
  };
  await reply("second");
  await reply("first");
  assert.equal(garden.current.doc.title, "second");
  assert.equal(garden.current.sourceAuthor, "second");
  garden.branch(local.doc.branches[0].id);
  garden.remove();
  garden.fork(local.doc.turns[0], "");
  assert.equal(garden.current.doc.branches.length, local.doc.branches.length);
  garden.visit(undefined);
  assert.equal(garden.current, local);
  assert.equal(garden.snapshot().draft, "unsent");
  assert.equal(local.branch, "root");
});
