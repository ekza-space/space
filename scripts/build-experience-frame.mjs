// Convert a protocol-1 R3F scene bundle into a self-contained community release.
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";

const [moduleFile, htmlFile] = process.argv.slice(2);
if (!moduleFile || !htmlFile) throw new Error("Usage: node scripts/build-experience-frame.mjs <scene.mjs> <game.html>");
const root = fileURLToPath(new URL("../", import.meta.url));
const entry = "\0ekza-isolated-entry";
const result = await build({
  root, configFile: false, publicDir: false, logLevel: "warn",
  define: { "process.env.NODE_ENV": '"production"' },
  esbuild: { jsx: "automatic" },
  plugins: [{
    name: "ekza-isolated-entry",
    resolveId(id) {
      if (id === "ekza-isolated-entry" || id === resolve(root, "ekza-isolated-entry")) return entry;
    },
    load(id) {
      if (id !== entry) return;
      return [
        'import { createExperience } from ' + JSON.stringify(resolve(moduleFile)) + ';',
        'import { connectIsolatedGame } from ' + JSON.stringify(resolve(root, "src/experiences/isolatedPlayer.tsx")) + ';',
        'connectIsolatedGame(createExperience);',
      ].join("\n");
    },
  }],
  build: {
    write: false, target: "es2020", minify: true,
    lib: { entry: "ekza-isolated-entry", name: "EkzaGame", formats: ["iife"] },
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
});
const files = (Array.isArray(result) ? result : [result]).flatMap(r => r.output);
if (files.length !== 1 || files[0].type !== "chunk") throw new Error("Frame releases must bundle all resources into one script");
const code = files[0].code.replace(/<\/script/gi, "<\\/script");
const html = '<!doctype html><html lang="ru"><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body,#game{height:100%;margin:0;background:#080a0d;color:#efe6cf;font-family:system-ui,sans-serif}*{box-sizing:border-box}</style><div id="game"></div><script>' + code + '</script></html>';
await mkdir(dirname(resolve(htmlFile)), { recursive: true });
await writeFile(htmlFile, html);
console.log("Frame ready:", resolve(htmlFile));
