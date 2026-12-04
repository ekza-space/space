// Local authoring utility. The release directory is immutable; catalog.json is discovery.
import {createHash, randomUUID} from "node:crypto";
import {link, mkdir, open, readFile, rename, unlink, writeFile} from "node:fs/promises";
import {dirname, resolve, join} from "node:path";
import {fileURLToPath} from "node:url";
import {parseArgs} from "node:util";
import ts from "typescript";

const root=dirname(fileURLToPath(import.meta.url));
const {values:args}=parseArgs({options:Object.fromEntries(
  ["out","source","frame","mode","id","title","bundle-out"].map(name=>[name,{type:"string"}])
)});
const out=resolve(args.out||join(root,"../public/experiences"));
const id=args.id||"computronium";
const title=args.title||"Компьютрониум · Первая привычка";
const mode=args.mode||"scene";
if (!/^[a-z][a-z0-9-]{0,62}$/.test(id)) throw new Error("Use a lowercase game id (1–63 letters, numbers or hyphens).");
if (!title.trim() || title.length>100) throw new Error("Expected a title of 1–100 characters.");
if (!["scene","frame"].includes(mode) || mode==="frame"&&!args.frame) throw new Error("Frame mode requires --frame path/to/standalone.html");
const hash=data=>createHash("sha256").update(data).digest("hex");

async function bundle() {
  if (args.source) return readFile(resolve(args.source));
  const rules=await readFile(join(root,"computronium/model.mjs"),"utf8");
  const visual=await readFile(join(root,"computronium/view.mjs"),"utf8");
  const importLine='import { createSession, growthChoices, heatOf } from "./model.mjs";';
  if (!visual.startsWith(importLine)) throw new Error("Unexpected Computronium entry imports.");
  return Buffer.from(rules+"\n"+visual.slice(importLine.length));
}
function checkScene(bytes) {
  if (bytes.length > 4 * 1024 * 1024) throw new Error("A native scene must fit within 4 MiB");
  const ast = ts.createSourceFile("scene.mjs", bytes.toString("utf8"), ts.ScriptTarget.Latest, false, ts.ScriptKind.JS);
  if (ast.parseDiagnostics.length) throw new Error("Scene is not valid JavaScript: " + ts.flattenDiagnosticMessageText(ast.parseDiagnostics[0].messageText, " "));
  function inspect(node) {
    const external = ts.isImportDeclaration(node) ||
      (ts.isExportDeclaration(node) && node.moduleSpecifier) ||
      (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword);
    if (external) throw new Error("Scene must be a self-contained ES module. Bundle imports and use injected React, THREE and fiber.");
    ts.forEachChild(node, inspect);
  }
  inspect(ast);
}
const scene=await bundle();
checkScene(scene);
if (args["bundle-out"]) {
  const destination=resolve(args["bundle-out"]); await mkdir(dirname(destination),{recursive:true});
  await writeFile(destination,scene); console.log(destination);
} else {
  const frame=args.frame?await readFile(resolve(args.frame)):null;
  if (frame && frame.length > 16 * 1024 * 1024) throw new Error("An isolated frame must fit within 16 MiB");
  const manifest={protocol:1,id,title,scene:{path:"scene.mjs",sha256:hash(scene),runtime:"react18-fiber8-three185"}};
  if (frame) manifest.frame={url:"frame.html",sha256:hash(frame)};
  const bytes=JSON.stringify(manifest,null,2)+"\n", releaseId=hash(bytes);
  const relative="releases/"+releaseId;
  const dest=join(out,relative);
  await mkdir(dest,{recursive:true});
  async function immutable(name,bytes) {
    const target=join(dest,name);
    const tmp=target+"."+randomUUID()+".tmp";
    await writeFile(tmp,bytes,{flag:"wx"});
    try {await link(tmp,target);}
    catch (error) {
      if(error.code!=="EEXIST" || !Buffer.from(bytes).equals(await readFile(target))) throw error;
    } finally {
      await unlink(tmp);
    }
  }
  await immutable("scene.mjs",scene);
  if(frame) await immutable("frame.html",frame);
  await immutable("manifest.json",bytes);
  const catalogPath=join(out,"catalog.json");
  const lockPath=catalogPath+".lock";
  let lock;
  try {lock=await open(lockPath,"wx");}
  catch(error) {
    if(error.code!=="EEXIST") throw error;
    throw new Error("Catalog is locked by another publisher. Retry after that publication finishes.");
  }
  try {
    let catalog;
    try {catalog=JSON.parse(await readFile(catalogPath,"utf8"));}
    catch(error) {if(error.code!=="ENOENT")throw error;catalog={version:1,entries:[]};}
    if (catalog.version!==1 || !Array.isArray(catalog.entries)) throw new Error("Unsupported catalog version");
    const entry={id,title,releaseId,manifest:relative+"/manifest.json",mode};
    // The catalogue is also the host's approval list. Keep pinned earlier placements resolvable.
    catalog.entries=[...catalog.entries.filter(e=>!(e.id===id&&e.releaseId===releaseId))
      .map(e=>e.id===id?{...e,listed:false}:e), entry];
    const staging=catalogPath+"."+randomUUID()+".tmp";
    await writeFile(staging,JSON.stringify(catalog,null,2)+"\n",{flag:"wx"});
    try {await rename(staging,catalogPath);}
    catch(error) {await unlink(staging);throw error;}
  } finally {
    await lock.close();
    await unlink(lockPath);
  }
  console.log(id+" @ "+releaseId+" ("+mode+")");
}
