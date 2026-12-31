import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { personalBuild, privateGpu, verifyLocal } from "../local.mjs";
import { temporary } from "./guest.mjs";
import { MODEL, BUILD } from "../../teachers/model.mjs";

const model = "gemma4:26b";
test("personal MLX selection stays pinned and does not change education or Q4 defaults", async (t) => {
  const mlx = personalBuild(model);
  const local = { name: model, digest: mlx.digest, size: 42, size_vram: 42 };
  const details = { family: "gemma4", runner: "mlx", quantization_level: "nvfp4" };
  let reply = model;
  const server = createServer(async (req, res) => {
    if (req.url === "/api/tags" || req.url === "/api/ps") return res.end(JSON.stringify({ models: [local] }));
    let body = "";
    for await (const chunk of req) body += chunk;
    assert.equal(JSON.parse(body).model, model);
    if (req.url === "/api/show") return res.end(JSON.stringify({ capabilities: ["completion"], details }));
    assert.equal(req.url, "/api/chat");
    res.end(JSON.stringify({ model: reply, message: { content: "42" }, done: true, eval_count: 2 }) + "\n");
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const port = server.address().port;
  const gpu = privateGpu({ port, model });
  assert.equal(gpu.contextSize, 4096);
  const guest = JSON.stringify({ question: "Hello", turns: [], model: "unlisted" });
  assert.equal(JSON.parse(temporary(guest, gpu.model)).model, "ollama:" + model);
  assert.throws(() => privateGpu({ model: "unlisted" }), /Unsupported/);
  assert.deepEqual(personalBuild(), { model: MODEL, digest: BUILD });
  await assert.rejects(privateGpu({ port }).check(), /approved/);
  await assert.rejects(
    verifyLocal({ baseURL: "http://127.0.0.1:" + port, provider: "ollama", model }),
    /approved/,
  );
  const ask = () => gpu.generate([{ role: "user", content: "test" }], { onText: () => {} });
  assert.equal((await ask()).tokens, 2);
  assert.deepEqual(await gpu.loaded(), { bytes: 42, vram: 42 });
  reply = MODEL;
  await assert.rejects(ask(), /compute/);
  details.quantization_level = "other";
  await assert.rejects(gpu.check(), /local text/);
  details.quantization_level = "nvfp4";
  local.remote_host = "cloud";
  await assert.rejects(gpu.check(), /approved/);
  delete local.remote_host;
  local.digest = BUILD;
  await assert.rejects(ask(), /approved/);
  assert.equal(await gpu.loaded(), null);
});

test("enrollment binds a personal model to the new device without exposing credentials", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "ekza-model-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const cli = fileURLToPath(new URL("./provision.mjs", import.meta.url));
  for (const choice of [undefined, model]) {
    const path = join(dir, choice ? "mlx" : "default");
    const run = () =>
      execFileSync(process.execPath, [cli, path, "fixture", ...(choice ? [choice] : [])], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      });
    const registration = JSON.parse(run());
    assert.deepEqual(Object.keys(registration).sort(), ["id", "label", "model", "publicKey", "secretHash"]);
    assert.equal(registration.model, choice ?? MODEL);
    assert.equal(JSON.parse(readFileSync(path, "utf8")).model, registration.model);
    assert.equal(statSync(path).mode & 0o077, 0);
    assert.throws(run, /EEXIST/);
  }
});
