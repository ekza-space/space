// Bundle the same world and HUD as Space into one portable, offline preview.
// Run from the repository root with node scripts/academy-preview.mjs [file.html] [--chess].
import { build } from "esbuild";
import { mkdir, writeFile, readFile } from "node:fs/promises";
import { dirname } from "node:path";
const offline = process.argv.includes("--offline");
const club = process.argv.includes("--club");
if (offline && club) throw Error("Choose either --offline or --club");
const file = process.argv[2] || "dist/academy.html";
const localLibrary=async()=>{
  const read=async file=>JSON.parse(await readFile("public/vibe/v1/"+file+".json","utf8"));
  const catalog=await read("catalog"), practice=await read("practice");
  if (catalog.sha!==practice.sha) throw Error("Vibe library revision mismatch");
  catalog.items=catalog.items.filter(item=>item.group!=="vibe");
  return JSON.stringify({catalog,practice});
};
const bundle = await build({
  write: false,
  bundle: true,
  // sql.js has two Node-only requires guarded by its runtime check.
  external: ["node:fs", "node:crypto"],
  outdir: "dist",
  minify: true,
  format: "iife",
  target: "es2020",
  jsx: "automatic",
  define: { __VIBE_OFFLINE__: offline ? await localLibrary() : "undefined", "process.env.NODE_ENV": '"production"', __EKZA_OFFLINE__: String(offline) },
  loader: { ".jpg": "dataurl", ".glb": "dataurl", ".woff2": "dataurl", ".woff": "dataurl" },
  stdin: {
    loader: "tsx",
    resolveDir: process.cwd(),
    contents: offline
      ? 'import "./src/features/academy/offline/entry";'
      : `
    import {createRoot} from "react-dom/client";
    import {useState,useEffect,Suspense} from "react";
    import {Canvas} from "@react-three/fiber";
    import {ORBIT_AVATAR} from "./src/features/avatar/defaultAvatars";
    import model from "./public/avatars/defaults/orbit.glb";
    import {Academy,academyRoom} from "./src/features/academy/session";
    import Hud from "./src/features/academy/Hud";
    import World from "./src/features/academy/World";
    ORBIT_AVATAR.url=model;
    const session=new Academy();
    ${club ? 'import {clubConnection} from "./src/features/academy/chess/network"; if(location.protocol.startsWith("http"))session.connectClub=clubConnection(location.origin);' : ""}
    session.go=hash=>location.hash=hash;
    const room=()=>academyRoom("1",location.hash)||${club || process.argv.includes("--chess") ? '"chess"' : '"math"'};
    function Preview(){
      const [current,update]=useState(room);
      useEffect(()=>{
        const change=()=>update(room());
        window.addEventListener("hashchange",change);
        return ()=>window.removeEventListener("hashchange",change);
      },[]);
      return <>
        <Canvas dpr={[1,1.65]}><Suspense fallback={null}><World session={session} room={current} avatar={model}/></Suspense></Canvas>
        <Hud session={session} room={current} enabled/>
      </>;
    }
    createRoot(document.getElementById("app")).render(<Preview/>)
  `,
  },
});
const code = bundle.outputFiles.find((f) => f.path.endsWith(".js")).text;
const style = bundle.outputFiles.find((f) => f.path.endsWith(".css")).text;
const packages = [
  "@fontsource-variable/manrope",
  "@fontsource/caveat",
  "react",
  "react-dom",
  "react-reconciler",
  "scheduler",
  "three",
  "vexflow",
  "chess.js",
  ...(offline ? [] : ["sql.js"]),
  ...(club
    ? [
        "socket.io-client",
        "engine.io-client",
        "engine.io-parser",
        "socket.io-parser",
        "@socket.io/component-emitter",
        "debug",
        "ms",
      ]
    : []),
  "react-use-measure",
  "its-fine",
  "suspend-react",
  "zustand",
  "use-sync-external-store",
];
const notices = (
  await Promise.all(
    packages.map(
      async (name) =>
        name +
        "\n" +
        (await readFile("node_modules/" + name + (name === "ms" ? "/license.md" : "/LICENSE"), "utf8")),
    ),
  )
).join("\n\n");
const pocket = await readFile("src/features/academy/chess/Chess-Pocket.LICENSE", "utf8");
if (
  offline &&
  (code.includes("/socket.io") ||
    code.includes("archive.sqlite.gz?v=") ||
    code.includes("raw.githubusercontent.com/wotori/chess-pocket") ||
    code.includes("wasmBinaryFile="))
)
  throw Error("Remote catalog in offline build");
const policy = offline
  ? `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src data:; img-src data: blob:; media-src data: blob:; connect-src data: blob:; worker-src blob:; base-uri 'none'; form-action 'none'">`
  : "";
const html = `<!doctype html><html lang="ru"><head><meta charset="utf-8">${policy}
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Ekza Space</title>
<style>html,body,#app{width:100%;height:100%;margin:0;overflow:hidden;background:#0d1426}button,input,select{font:inherit}${style}</style></head>
<body><template id="third-party-notices">${(notices + "\nChess Pocket\n" + pocket).replaceAll("&", "&amp;").replaceAll("<", "&lt;")}</template><div id="app"></div><script>${process.argv.includes("--duel") ? 'if (!location.hash) location.hash = "duel";' : process.argv.includes("--radar") ? 'if (!location.hash) location.hash = "radar";' : ""}${code.replace(/<\/script/gi, "<\\/script")}</script></body></html>`;
await mkdir(dirname(file), { recursive: true });
await writeFile(file, html);
console.log(file, html.length);
