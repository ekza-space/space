import test from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const exec=promisify(execFile);
const script=fileURLToPath(new URL("./publish.mjs",import.meta.url));
const sha=bytes=>createHash("sha256").update(bytes).digest("hex");
async function setup(t){
  const out=await mkdtemp(join(tmpdir(),"ekza-publish-test-"));
  t.after(()=>rm(out,{recursive:true,force:true}));
  const publish=(...args)=>exec(process.execPath,[script,"--out",out,...args]);
  const catalog=async()=>JSON.parse(await readFile(join(out,"catalog.json"),"utf8"));
  return {out,publish,catalog};
}

test("publishing is idempotent and versions preserve immutable pins",async t=>{
  const {out,publish,catalog}=await setup(t);
  await publish(); await publish();
  const before=await catalog();
  assert.equal(before.entries.length,1);
  const first=before.entries[0], manifestPath=join(out,first.manifest);
  const bytes=await readFile(manifestPath), manifest=JSON.parse(bytes.toString());
  assert.equal(sha(bytes),first.releaseId);
  assert.equal(sha(await readFile(join(dirname(manifestPath),manifest.scene.path))),manifest.scene.sha256);
  await publish("--title","Второй выпуск");
  const after=await catalog();
  assert.equal(after.entries.length,2);
  assert.deepEqual(after.entries[0],{...first,listed:false});
  assert.equal(after.entries[1].title,"Второй выпуск");
  assert.deepEqual(await readFile(manifestPath),bytes);
});

test("publisher refuses a competing catalog writer and can be retried",async t=>{
  const {out,publish,catalog}=await setup(t);
  await publish();
  const saved=await catalog(), lock=join(out,"catalog.json.lock");
  await writeFile(lock,"other process");
  await assert.rejects(()=>publish("--id","sample"),/locked by another publisher/);
  assert.deepEqual(await catalog(),saved);
  await rm(lock);
  await publish("--id","sample");
  assert.deepEqual((await catalog()).entries.map(e=>e.id),["computronium","sample"]);
});

test("isolated release hash covers precisely the HTML bytes",async t=>{
  const {out,publish,catalog}=await setup(t);
  const frame=join(out,"author.html");
  await writeFile(frame,"<!doctype html><p>R3F</p>");
  await publish("--frame",frame,"--mode","frame");
  const [entry]=(await catalog()).entries;
  assert.equal(entry.mode,"frame");
  const manifest=JSON.parse(await readFile(join(out,entry.manifest),"utf8"));
  assert.equal(manifest.frame.sha256,sha(await readFile(frame)));
});

test("incomplete ES module graphs are rejected before catalog publication",async t=>{
  const {out,publish}=await setup(t);
  const src=join(out,"source.mjs");
  for(const code of ['import "./unpublished.mjs"', 'export { game } from "./missing.mjs"', 'export const load=() => import("./next.mjs")']){
    await writeFile(src,code);
    await assert.rejects(()=>publish("--source",src),/self-contained ES module/);
  }
  await assert.rejects(()=>readFile(join(out,"catalog.json")),/ENOENT/);
});
