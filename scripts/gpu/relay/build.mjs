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
