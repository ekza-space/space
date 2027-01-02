import { copyFile, mkdir, writeFile, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { build } from "esbuild";
import { mobileKitten } from "./world/model.mjs";
import { prepareForest } from "./modules/forest/prepare.mjs";
import { prepare } from "./modules/islands/prepare.mjs";

const root = fileURLToPath(new URL(".", import.meta.url));
const out = join(root, "www");
await mkdir(out, { recursive: true });
const basic = process.argv.includes("--basic-piano");
await prepareForest(out, process.env.EKZA_FOREST_PIANO, basic);
const { scriptHashes } = await prepare(out);
const policy = [
  "default-src 'none'", "base-uri 'none'", "form-action 'none'",
  "script-src 'self' " + scriptHashes.join(" "), "connect-src 'none'",
  "style-src 'self' 'unsafe-inline'", "font-src 'self' data:",
  "img-src 'self' data:", "frame-src 'self'", "object-src 'none'",
].join("; ");
const template = await readFile(join(root, "shell/index.html"), "utf8");
await build({
  absWorkingDir: root, entryPoints: ["shell/app.js"], bundle: true,
  outfile: join(out, "app.js"), format: "iife", target: ["safari16", "chrome89"],
  define: { __FOREST_PIANO__: String(!basic) },
  minify: true, legalComments: "eof", external: ["./Nunito.ttf"],
});
await build({
  absWorkingDir: root, entryPoints: ["world/world.js"], bundle: true,
  outfile: join(out, "world.js"), format: "iife", globalName: "ekzaIsland",
  target: ["safari16", "chrome89"], minify: true, legalComments: "eof",
  plugins: [{
    name: "kitten",
    setup(builder) {
      builder.onLoad({filter: /orbit-kitten[.]glb$/}, async args => ({
        contents: mobileKitten(await readFile(args.path)), loader: "binary",
      }));
    },
  }],
});
await copyFile(join(root,"../../node_modules/three/LICENSE"), join(out, "Three-LICENSE.txt"));
for (const name of ["Nunito.ttf", "OFL.txt"]) {
  await copyFile(join(root, "assets", name), join(out, name));
}
await copyFile(join(root, "../../public/avatars/defaults/thumbs/orbit-kitten.webp"), join(out, "kitten.webp"));
await writeFile(join(out, "index.html"), template.replace("{{CSP}}", policy));
console.log("Ekza Kids · offline web resources ready");
