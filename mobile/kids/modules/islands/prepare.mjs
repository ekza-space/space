import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { courses } from "./courses.mjs";

// Pin the approved catalog, not a mutable branch. The catalog pins each
// manifest by SHA-256, which in turn pins the entire standalone document.
const catalogCommit = "405eb6ff1375bc734d82de40c4d1e5cc72b0469b";
const catalogDigest = "e3436bf65d48a0cc9e9b468a7aa4e873773d3b977ce6963621aa51465a11d6a9";
const raw = "https://raw.githubusercontent.com/ekza-space/";
const digest = (bytes, encoding = "hex") => createHash("sha256").update(bytes).digest(encoding);

export async function checkedFile(repo, commit, file, expected, roots) {
  let bytes;
  if (roots) {
    // When offline was requested never fall through to a network download.
    for (const root of roots) {
      try {
        const candidate = await readFile(join(root, repo, file));
        if (digest(candidate) === expected) return candidate;
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
      }
    }
    throw new Error("Missing or modified local release: " + repo + "/" + file);
  }
  const response = await fetch(raw + repo + "/" + commit + "/" + file, {
    redirect: "error", signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error("Cannot fetch " + repo + "/" + file + " (" + response.status + ")");
  bytes = Buffer.from(await response.arrayBuffer());
  if (digest(bytes) !== expected) throw new Error("Modified release: " + repo + "/" + file);
  return bytes;
}

export function approved(catalog, id) {
  const grant = courses.get(id);
  const matches = catalog.entries.filter(entry => entry.id === id);
  const entry = matches[0];
  if (!grant || matches.length !== 1 || !entry.listed || entry.mode !== "frame" ||
      !/^[0-9a-f]{64}$/.test(entry.releaseId) || catalog.revokedReleaseIds.includes(entry.releaseId) ||
      entry.app?.schemaVersion !== 1 || entry.app.units !== grant.units ||
      entry.app.placements?.join(",") !== "kids" ||
      entry.app.permissions?.join(",") !== "save.self,progress.self,practice.append")
    throw new Error("Unapproved course: " + id);

  const commit = new URL(entry.manifest).pathname.split("/")[3];
  const folder = "published/releases/" + entry.releaseId + "/";
  if (!/^[0-9a-f]{40}$/.test(commit) ||
      entry.manifest !== raw + grant.repo + "/" + commit + "/" + folder + "manifest.json")
    throw new Error("Unapproved publisher: " + id);
  return { ...entry, repo: grant.repo, folder, commit };
}

// WKWebView custom-scheme pages may lack secure-context-only randomUUID.
// The games generate an ephemeral UUID when finishing a unit. Keep it
// entirely in the opaque frame and use the platform's random source.
const uuid = `if (!crypto.randomUUID) {
  crypto.randomUUID = () => {
    const b = crypto.getRandomValues(new Uint8Array(16));
    b[6] = (b[6] & 15) | 64;
    b[8] = (b[8] & 63) | 128;
    return Array.from(b, (n, i) => ([4, 6, 8, 10].includes(i) ? "-" : "") + n.toString(16).padStart(2, "0")).join("");
  };
}`;

export function sandbox(html) {
  const scripts = Array.from(html.matchAll(/<script>([\s\S]*?)<\/script>/gi), match => match[1]);
  if (scripts.length !== 1 || !html.includes("<head>")) throw new Error("Unexpected lesson template");
  const scriptHashes = [uuid, ...scripts].map(s => "'sha256-" + digest(s.replace(/\r\n?/g, "\n"), "base64") + "'");
  const policy = "default-src 'none'; script-src " + scriptHashes.join(" ") +
    "; img-src data:; font-src data:; style-src 'unsafe-inline'; form-action 'none'; base-uri 'none'";
  const head = '<head><meta http-equiv="Content-Security-Policy" content="' + policy + '"><script>' + uuid + '</script>';
  return { scriptHashes, document: html.replace("<head>", head) };
}

export async function prepare(outDir) {
  const sources = process.env.EKZA_KIDS_SOURCES;
  const roots = sources && [sources, ...(await readdir(sources, { withFileTypes: true }))
    .filter(d => d.isDirectory()).map(d => join(sources, d.name))];
  const catalog = JSON.parse(await checkedFile("space-games", catalogCommit, "catalog.json", catalogDigest, roots));
  const destination = join(outDir, "islands");
  await mkdir(destination, { recursive: true });
  const hashes = new Set();
  for (const id of courses.keys()) {
    const { repo, folder, commit, title, releaseId } = approved(catalog, id);
    const manifest = JSON.parse(await checkedFile(repo, commit, folder + "manifest.json", releaseId, roots));
    if (manifest.protocol !== 1 || manifest.id !== id || manifest.title !== title ||
        manifest.frame?.url !== "./frame.html" || !/^[0-9a-f]{64}$/.test(manifest.frame.sha256))
      throw new Error("Unexpected game manifest: " + id);
    const frame = await checkedFile(repo, commit, folder + "frame.html", manifest.frame.sha256, roots);
    const result = sandbox(frame.toString("utf8"));
    for (const hash of result.scriptHashes) hashes.add(hash);
    // Keep HTML (including its original license notices) inert in the
    // parent. Only the selected island is read into memory, by a classic
    // local script so WebViews need no Fetch, CORS or network bridge.
    await writeFile(join(destination, id + ".js"),
      "document.currentScript.ekzaLesson = " + JSON.stringify(result.document) + ";\n");
  }
  return { scriptHashes: Array.from(hashes) };
}
