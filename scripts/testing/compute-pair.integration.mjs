// Explicit integration test. By default neither host nor Ollama is contacted.
import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, isAbsolute } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { personalBuild } from "../gpu/local.mjs";
import { pilot } from "../../../ekza-rust-server/e2e/compute/fixture.mjs";
import { exercise } from "./compute-pair/scenario.mjs";

async function fakePeer(t, build) {
  const home = mkdtempSync(join(tmpdir(), "eg-"));
  const tag = { name: build.model, digest: build.digest, size: 2 ** 30, size_vram: 2 ** 30 };
  const server = createServer(async (req, res) => {
    req.resume();
    if (req.url === "/api/tags" || req.url === "/api/ps") return res.end(JSON.stringify({ models: [tag] }));
    if (req.url === "/api/show") return res.end(JSON.stringify({ capabilities: ["completion"] }));
    if (req.url !== "/api/generate") return res.writeHead(404).end();
    await sleep(120);
    res.end(
      JSON.stringify({
        model: tag.name,
        done: true,
        prompt_eval_count: 40,
        eval_count: 10,
        response: JSON.stringify({ reply: "Hello!", action: "help", target: 1 }),
      })
    );
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => {
    server.close();
    rmSync(home, { recursive: true, force: true });
  });
  return { ...build, home, ollama: server.address().port };
}

test("two installations: concurrent offers, lost peer and restart", { timeout: 290000 }, async (t) => {
  const { EKZA_PAIR_LIVE: mode, EKZA_PAIR_PEER: launcher } = process.env;
  const local = personalBuild("gemma4:26b");
  const remote = personalBuild();
  const live = mode === "1";
  const single = mode === "local";
  assert.ok(!mode || live || single, "Use 1 or local for EKZA_PAIR_LIVE");
  if (live) assert.ok(launcher && isAbsolute(launcher), "Provide an absolute trusted peer launcher");
  const config = {
    a:
      live || single
        ? { ...local, ollama: Number(process.env.EKZA_PAIR_LOCAL_PORT || 11434) }
        : await fakePeer(t, local),
    b: live
      ? { ...remote, ollama: Number(process.env.EKZA_PAIR_REMOTE_PORT || 11434), launcher }
      : await fakePeer(t, remote),
  };
  const p = await pilot(t);
  await exercise(p, config, live ? 6 : single ? 3 : 1, (row) =>
    console.log(JSON.stringify({ hardware: live ? 2 : single ? 1 : 0, ...row }))
  );
});
