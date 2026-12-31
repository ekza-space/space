import { build } from "esbuild";
import { cp, copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve, join } from "node:path";
const web = resolve(process.argv[2], "tools/qwen-runner/web");
const out = resolve(process.argv[3]);
const pub = join(out, "public");
await mkdir(pub, { recursive: true });
const html = await readFile(join(web, "dist/owner/index.html"), "utf8");
const link = (ext) => html.match(new RegExp('"(\\/assets\\/index-[\\w-]+\\.' + ext + ')"'))[1];
await cp(join(web, "dist/owner/assets"), join(pub, "assets"), { recursive: true });
await copyFile(join(web, "public/kepos.svg"), join(pub, "kepos.svg"));
await copyFile("../../../node_modules/katex/dist/katex.min.js", join(pub, "katex.js"));
await copyFile("picker.css", join(pub, "picker.css"));
await writeFile(
  join(pub, "index.html"),
  (await readFile("shell.html", "utf8")).replace("ENTRY", link("js")).replace("STYLE", link("css")),
);
await build({ entryPoints: ["picker.mjs"], bundle: true, format: "esm", outfile: join(pub, "picker.js") });
for (const target of ["run", "server", "provision"]) {
  await build({
    entryPoints: [target + ".mjs"],
    bundle: true,
    platform: "node",
    target: "node22",
    format: target === "run" ? "esm" : "cjs",
    outfile: join(out, target + (target === "run" ? ".mjs" : ".cjs")),
    banner:
      target === "run"
        ? { js: "import {createRequire} from 'node:module'; const require=createRequire(import.meta.url);" }
        : undefined,
  });
}

// A portable, headless host. The site already serves the web assets.
// Exclude desktop entry points and local sensor scripts from the download.
await build({
  entryPoints: ["client.mjs"],
  bundle: true,
  format: "esm",
  platform: "node",
  target: "node22",
  minifySyntax: true,
  outfile: join(pub, "kepos-gpu.mjs"),
  alias: { "kepos-runtime": join(web, "../kepos/ekza.mjs") },
  banner: { js: "import {createRequire} from 'node:module'; const require=createRequire(import.meta.url);" },
  plugins: [
    {
      name: "headless-kepos",
      setup(api) {
        api.onLoad({ filter: /[/\\]kepos[/\\]assets\.mjs$/ }, () => ({
          contents: "export const webAssets=()=>()=>false",
        }));
        api.onLoad({ filter: /[/\\](talk|cloudflare|memory)\.mjs$/ }, async ({ path }) => {
          const src = await readFile(path, "utf8");
          return {
            contents: src.replaceAll("import.meta.url===pathToFileURL(process.argv[1]).href", "false"),
          };
        });
        api.onLoad({ filter: /[/\\]kepos[/\\]power\.mjs$/ }, async ({ path }) => ({
          contents: (await readFile(path, "utf8")).replaceAll("process.platform", "'portable'"),
        }));
      },
    },
  ],
});
