// Optional local smoke. Requires Ollama with gemma3:4b already installed.
// Uses an ephemeral loopback port and an in-memory studio, independent of the dev server.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import { setTimeout as sleep } from "node:timers/promises";
import { ComputePool } from "./compute.mjs";
import { createGateway } from "./gateway.mjs";
import { Studio } from "./studio.mjs";
import { createWorker } from "./worker.mjs";

function session(origin) {
  let cookie;
  return async (path, body = {}) => {
    const res = await fetch(origin + "/api/characters/" + path, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(60_000),
      headers: { origin, "content-type": "application/json", ...(cookie && { cookie }) },
      body: JSON.stringify(body),
    });
    cookie ??= res.headers.get("set-cookie")?.split(";")[0];
    assert.equal(res.status, 200, `${path} returned HTTP ${res.status}`);
    return res.json();
  };
}

const pool = new ComputePool();
const studio = new Studio({ filename: ":memory:", pool });
const server = createServer();
try {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const origin = "http://127.0.0.1:" + server.address().port;
  const gateway = createGateway({ studio, pool, origin, roomsEnabled: false });
  server.on("request", (req, res) => gateway.middleware(req, res, () => res.writeHead(404).end()));

  const player = session(origin);
  const operator = session(origin);
  const { me } = await operator("state");
  const { key } = await operator("pair");
  const model = "gemma3:4b";
  let counts;
  const poll = createWorker(
    { EKZA_URL: origin, EKZA_NODE_KEY: key, EKZA_MODEL: model },
    async (url, init) => {
      assert.equal(url.hostname, "127.0.0.1");
      const response = await fetch(url, init);
      if (url.pathname === "/api/generate") {
        const { prompt_eval_count, eval_count } = await response.clone().json();
        counts = [prompt_eval_count, eval_count];
      }
      return response;
    }
  );

  await poll();
  const { nodes } = await player("state");
  assert.ok(nodes.some((node) => node.id === me.id && node.model === model));
  for (const brief of [
    "Design a little jazz club for two with a piano, soft lighting and comfortable seats.",
    "Обставь уютный уголок для чтения с диваном, растением и тёплым светом. Ответь по-русски.",
  ]) {
    const start = Date.now();
    counts = null;
    let done = false;
    const ask = player("ask", {
      characterId: "orbit-kitten",
      nodeId: me.id,
      requestId: randomUUID(),
      brief,
    }).finally(() => {
      done = true;
    });
    const [draft] = await Promise.all([
      ask,
      (async () => {
        while (!done) {
          await poll();
          await sleep(50);
        }
      })(),
    ]);
    assert.equal(draft.status, "ready");
    assert.ok(
      draft.props.length >= 3 && draft.props.length <= 5 && new Set(draft.props).size === draft.props.length
    );
    assert.ok(draft.inputTokens > 0 && draft.outputTokens > 0);
    assert.deepEqual([draft.inputTokens, draft.outputTokens], counts);
    const saved = await player("resolve", { id: draft.id, accept: true });
    assert.equal(saved.status, "saved");
    assert.equal(saved.gpuCredits, 6);
    console.log(
      JSON.stringify({
        ms: Date.now() - start,
        model,
        inputTokens: saved.inputTokens,
        outputTokens: saved.outputTokens,
        say: saved.say,
        props: saved.props,
      })
    );
  }
  const { history } = await operator("state");
  assert.equal(history.length, 2);
  assert.equal(
    history.reduce((sum, item) => sum + item.authorCredits, 0),
    4
  );
  assert.equal((await player("state")).rooms.length, 2);
} finally {
  server.close();
  server.closeAllConnections();
  studio.close();
}
