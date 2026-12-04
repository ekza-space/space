import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { describe, it } from "node:test";
import { fetchRelease, inspectCommunity, parseCatalog, SCENE_RUNTIME } from "../../src/experiences/releases";

const catalogUrl = "https://space.example/worlds/experiences/catalog.json";
const manifestUrl = "https://assets.example/r1/manifest.json";
const source = "export function createExperience() {}";
const html = "<body>Independent game</body>";
const sha = (value: string) => createHash("sha256").update(value).digest("hex");
const scene = { path: "game.mjs", sha256: sha(source), runtime: SCENE_RUNTIME };
const frame = { url: "game.html", sha256: sha(html) };

function fixture(mode: "scene" | "frame", artifact = { scene, frame }) {
  const manifest = JSON.stringify({ protocol: 1, id: "test-game", title: "Test", ...artifact });
  const releaseId = sha(manifest);
  const entry = { mode, manifest: manifestUrl, id: "test-game", title: "Test", releaseId, listed: false };
  const catalog = JSON.stringify({ version: 1, entries: [entry] });
  const files = new Map<string, string>([
    [catalogUrl, catalog], [manifestUrl, manifest],
    [new URL("game.mjs", manifestUrl).href, source], [new URL("game.html", manifestUrl).href, html],
  ]);
  const requests: string[] = [];
  const fetcher: typeof fetch = async (url, options) => {
    assert.equal(options?.credentials, "omit");
    assert.equal(options?.redirect, "error");
    assert.equal(options?.cache, "no-store");
    requests.push(String(url));
    const data = files.get(String(url));
    return new Response(data ?? "", { status: data === undefined ? 404 : 200 });
  };
  const load = (signal = new AbortController().signal) => fetchRelease(releaseId, catalogUrl, signal, fetcher);
  return { load, entry, files, requests, fetcher };
}

describe("runtime experience releases", () => {
  it("loads a pinned, unlisted release with relative assets from the manifest's origin", async () => {
    const { load, requests } = fixture("scene");
    const result = await load();
    assert.equal(result.mode, "scene");
    assert.equal(new TextDecoder().decode(result.bytes), source);
    assert.deepEqual(requests, [catalogUrl, manifestUrl, "https://assets.example/r1/game.mjs"]);
  });

  it("the host decides execution mode even if the author supplies both entry points", async () => {
    const { load, requests } = fixture("frame");
    const result = await load();
    assert.equal(result.mode, "frame");
    assert.equal(new TextDecoder().decode(result.bytes), html);
    assert.ok(!requests.includes("https://assets.example/r1/game.mjs"));
  });

  it("requires exact manifest and entry bytes and rejects withdrawn releases", async () => {
    const { load, files } = fixture("scene");
    const manifest = files.get(manifestUrl)!;
    files.set(manifestUrl, manifest + "\n");
    await assert.rejects(load(), /сумма/);
    files.set(manifestUrl, manifest);
    files.set("https://assets.example/r1/game.mjs", source + " ");
    await assert.rejects(load(), /сумма/);
    files.set(catalogUrl, JSON.stringify({ version: 1, entries: [] }));
    await assert.rejects(load(), /отсутствует/);
  });

  it("rejects an incompatible native runtime before requesting its module", async () => {
    const { load, requests } = fixture("scene", { scene: { ...scene, runtime: "react19" }, frame });
    await assert.rejects(load(), /версию R3F/);
    assert.deepEqual(requests, [catalogUrl, manifestUrl]);
  });

  it("rejects unexpected URL schemes, credentials, malformed entries and duplicate release IDs", () => {
    const { entry } = fixture("scene");
    for (const manifest of ["data:application/json,{}", "http://assets.example/r1.json", "https://a:b@assets.example/r1.json"]) {
      assert.throws(() => parseCatalog({ version: 1, entries: [{ ...entry, manifest }] }, catalogUrl));
    }
    assert.throws(() => parseCatalog({ version: 1, entries: [entry, entry] }, catalogUrl));
    assert.throws(() => parseCatalog({ version: 1, entries: [{ ...entry, releaseId: "latest" }] }, catalogUrl));
  });

  it("inspects external manifests without executing or fetching the game and pins an unlisted author's frame", async () => {
    const { entry, files, requests, fetcher } = fixture("scene");
    files.set(catalogUrl, JSON.stringify({ version: 1, entries: [] }));
    const signal = new AbortController().signal;
    assert.deepEqual(await inspectCommunity(manifestUrl, catalogUrl, signal, fetcher),
      { releaseId: entry.releaseId, title: "Test", manifestUrl });
    assert.deepEqual(requests, [catalogUrl, manifestUrl]);
    const result = await fetchRelease(entry.releaseId, catalogUrl, signal, fetcher, manifestUrl);
    assert.equal(result.mode, "frame");
    assert.equal(new TextDecoder().decode(result.bytes), html);
    // Installing exactly the same hash as a trusted scene never upgrades the room's frame.
    files.set(catalogUrl, JSON.stringify({ version: 1, entries: [entry] }));
    assert.equal((await fetchRelease(entry.releaseId, catalogUrl, signal, fetcher, manifestUrl)).mode, "frame");
    assert.ok(!requests.includes("https://assets.example/r1/game.mjs"));
  });

  it("enforces revocation for both launch modes and denies community imports when the host catalogue is unavailable", async () => {
    const { entry, files, requests, fetcher } = fixture("scene");
    files.set(catalogUrl, JSON.stringify({ version: 1, entries: [entry], revokedReleaseIds: [entry.releaseId] }));
    const signal = new AbortController().signal;
    for (const direct of [undefined, manifestUrl]) {
      await assert.rejects(fetchRelease(entry.releaseId, catalogUrl, signal, fetcher, direct), /отозван/);
    }
    assert.deepEqual(requests, [catalogUrl, catalogUrl]);
    await assert.rejects(inspectCommunity(manifestUrl, catalogUrl, signal, fetcher), /отозван/);
    files.delete(catalogUrl);
    await assert.rejects(fetchRelease(entry.releaseId, catalogUrl, signal, fetcher, manifestUrl), /404/);
    await assert.rejects(inspectCommunity(manifestUrl, catalogUrl, signal, fetcher), /404/);
  });

  it("validates community URLs including the normalized room storage limit before fetching", async () => {
    const { fetcher, requests } = fixture("frame");
    for (const url of [
      manifestUrl + "#", manifestUrl + " ", manifestUrl + "\n", manifestUrl + "\\x",
      manifestUrl + "/." + "世".repeat(58), "http://localhost:7123/game.json", "/relative.json",
    ]) {
      await assert.rejects(inspectCommunity(url, catalogUrl, new AbortController().signal, fetcher));
    }
    assert.deepEqual(requests, []);
  });
});
