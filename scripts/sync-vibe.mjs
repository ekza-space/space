// Export only catalogue fields, the author's CC0 school and generated exercises.
// Run manually on the reviewed Vibe revision. Never give GitHub credentials to a browser.
import { build } from "esbuild";
import ts from "typescript";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const sha = "bd274730fd329eb53731152f418e4ba3b0786a56";
const token = process.env.GITHUB_TOKEN;
if (!token) throw new Error("Set GITHUB_TOKEN with read access to wotori/piano");
const manifests =
  "bachInventions chopinPreludes chopinWaltzes czerny favorites firstPieces grieg hanon hanonComplete hanonPart2 miniatures moonlightSonata mozart repertoire wtc1".split(
    " ",
  );
const dir = await mkdtemp(join(tmpdir(), "vibe-library-"));
const out = "public/vibe/v1";
const write = async (path, data) => {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, data);
};
const download = async (path) => {
  const r = await fetch("https://api.github.com/repos/wotori/piano/contents/lib/" + path + "?ref=" + sha, {
    headers: { Accept: "application/vnd.github.raw+json", Authorization: "Bearer " + token },
  });
  if (!r.ok) throw Error(path + " " + r.status);
  return r.text();
};
// Read literal public metadata only. Don't load events, fingerings or editorial content.
function metadata(source) {
  const tree = ts.createSourceFile("manifest.ts", source, ts.ScriptTarget.Latest, true);
  const pieces = [];
  function visit(node) {
    if (ts.isObjectLiteralExpression(node)) {
      const record = {};
      for (const prop of node.properties) {
        if (!ts.isPropertyAssignment(prop)) continue;
        const field = prop.name.text,
          v = prop.initializer;
        if (
          ![
            "id",
            "number",
            "title",
            "composer",
            "collection",
            "bwv",
            "keySignature",
            "sheetKeySignature",
          ].includes(field)
        )
          continue;
        if (ts.isStringLiteralLike(v)) record[field] = v.text;
        if (ts.isNumericLiteral(v)) record[field] = Number(v.text);
      }
      if (record.id && record.composer && record.title) pieces.push(record);
    } else ts.forEachChild(node, visit);
  }
  visit(tree);
  assert(pieces.length);
  return pieces;
}
try {
  const sources = [
    "compositionCopy.ts",
    "contentAccess.ts",
    ...[
      "repertoire/copy.ts",
      "pianoSchool/metadata.ts",
      "pianoSchool/index.ts",
      "pianoSchool/freeScoreIds.mjs",
      "nikolaevSchool/metadata.ts",
      "nikolaevSchool/freeScoreIds.mjs",
      "scales/index.ts",
      "technique/index.ts",
      "technique/arpeggioGenerator.ts",
      "aiInventions/index.ts",
    ].map((path) => "music/" + path),
  ];
  for (const path of sources) await write(join(dir, path), await download(path));
  const items = [];
  for (const id of manifests) items.push(...metadata(await download("music/" + id + "/manifest.ts")));
  const outfile = join(dir, "export.mjs");
  await build({
    bundle: true,
    format: "esm",
    platform: "node",
    outfile,
    stdin: {
      contents: [
        'export {compositionTitle} from "./compositionCopy";',
        'export {isBasePieceFree} from "./contentAccess";',
        'export {NIKOLAEV_SCORE_DEFINITIONS as nikolaev} from "./music/nikolaevSchool/metadata";',
        ...["technique", "scales", "aiInventions", "pianoSchool"].map(
          (name) => 'export * from "./music/' + name + '";',
        ),
      ].join("\n"),
      resolveDir: dir,
    },
  });
  const lib = await import(pathToFileURL(outfile));
  const catalog = [],
    lessons = {};
  const add = (piece, group) => {
    const { id, composer, bwv, collection } = piece;
    const titles = ["ru", "en", "zh"].map((lang) => lib.compositionTitle(piece, lang));
    const free = lib.isBasePieceFree(id);
    assert(
      titles.every((t) => typeof t === "string" && t.length),
      id,
    );
    catalog.push({ id, titles, composer, code: bwv || undefined, collection, group, free });
    if (group === "vibe" || group === "bach") return;
    assert(free && ["Public Domain", "CC0 1.0"].includes(piece.license), id);
    const ratio = 384 / piece.ppq;
    const quarters = piece.quartersPerBar ?? 4;
    const rows = piece.events.map(([tick, ...notes]) => {
      const row = [tick * ratio];
      for (let i = 0; i < notes.length; i += 2) {
        const left = piece.handsInEvents
          ? notes[i + 1] < 0
          : piece.parallelHands
            ? notes[i] < Math.max(notes[0], notes[2])
            : notes[i] < 60;
        row.push(notes[i], Math.abs(notes[i + 1]) * ratio * (left ? -1 : 1));
      }
      assert(row.every(Number.isInteger), id);
      return row;
    });
    lessons[id] = {
      rows,
      bar: quarters * 384,
      length: piece.durationTicks * ratio,
      bpm: piece.bpm,
      meter: quarters + "/4",
      key: piece.sheetKeySignature || "C",
      license: piece.license,
    };
  };
  for (const item of [...items, ...lib.aiInventions])
    add(item, /^bach-invention-\d\d$/.test(item.id) ? "bach" : "vibe");
  for (const item of lib.nikolaev) add({ ...item, title: item.title.ru }, "vibe");
  for (const item of lib.pianoSchoolScores) add(item, "school");
  for (const item of lib.scales) add(item, "scales");
  for (const item of lib.technique) add(item, "technique");
  assert.equal(new Set(catalog.map((p) => p.id)).size, catalog.length);
  assert.equal(catalog.filter((p) => p.group === "bach").length, 15);
  await write(out + "/catalog.json", JSON.stringify({ sha, items: catalog }) + "\n");
  await write(out + "/practice.json", JSON.stringify({ sha, lessons }) + "\n");
  console.log(catalog.length, "entries,", Object.keys(lessons).length, "new practice scores");
} finally {
  await rm(dir, { recursive: true, force: true });
}
