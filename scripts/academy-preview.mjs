// Bundle the same world and HUD as Space into one portable, offline preview.
// Run from the repository root with node scripts/academy-preview.mjs [file.html].
import { build } from "esbuild";
import { mkdir, writeFile, readFile } from "node:fs/promises";
import { dirname } from "node:path";
const file = process.argv[2] || "dist/academy.html";
const bundle = await build({
  write: false,
  bundle: true,
  outdir: "dist",
  minify: true,
  format: "iife",
  target: "es2020",
  jsx: "automatic",
  define: { "process.env.NODE_ENV": '"production"' },
  loader: { ".glb": "dataurl", ".woff2": "dataurl", ".woff": "dataurl" },
  stdin: {
    loader: "tsx",
    resolveDir: process.cwd(),
    contents: `
    import {createRoot} from "react-dom/client";
    import {useState,useEffect,Suspense} from "react";
    import {Canvas} from "@react-three/fiber";
    import {ORBIT_AVATAR} from "./src/features/avatar/defaultAvatars";
    import model from "./public/avatars/defaults/orbit.glb";
    import {Academy} from "./src/features/academy/session";
    import Hud from "./src/features/academy/Hud";
    import World from "./src/features/academy/World";
    ORBIT_AVATAR.url=model;
    const session=new Academy();
    session.go=hash=>location.hash=hash;
    const room=()=>location.hash==="#piano"?"piano":"math";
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
  "react-use-measure",
  "its-fine",
  "suspend-react",
  "zustand",
  "use-sync-external-store",
];
const notices = (
  await Promise.all(
    packages.map(async (name) => name + "\n" + (await readFile("node_modules/" + name + "/LICENSE", "utf8"))),
  )
).join("\n\n");
const html = `<!doctype html><html lang="ru"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>EKZA Space · Лекторий и рояль</title>
<style>html,body,#app{width:100%;height:100%;margin:0;overflow:hidden;background:#0d1426}button,input,select{font:inherit}${style}</style></head>
<body><template id="third-party-notices">${notices.replaceAll("&", "&amp;").replaceAll("<", "&lt;")}</template><div id="app"></div><script>${code.replace(/<\/script/gi, "<\\/script")}</script></body></html>`;
await mkdir(dirname(file), { recursive: true });
await writeFile(file, html);
console.log(file, html.length);
