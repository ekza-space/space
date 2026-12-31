import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { handleGuideInput } from "../../gpu/cloud/guide.mjs";
import { runpodQueue } from "../../gpu/cloud/runpod.mjs";

// A disposable loopback HTTP service. Never forwards a request to the public
// endpoint. The token exists only for this process and has no provider rights.
export async function simulateRunpod(t, device) {
  const key = randomUUID();
  const jobs = new Map();
  const errors = [];
  const calls = [];
  const server = createServer(async (req, res) => {
    const send = (payload) => {
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify(payload));
    };
    try {
      assert.equal(req.headers.authorization, "Bearer " + key);
      const [, v, endpoint, op, id] = req.url.split("/");
      assert.equal(v, "v2");
      assert.equal(endpoint, "kitten-test");
      calls.push(op);
      if (op === "run") {
        assert.equal(req.method, "POST");
        let text = "";
        for await (const chunk of req) text += chunk;
        const { input, policy } = JSON.parse(text);
        assert.deepEqual(policy, { executionTimeout: 10000, ttl: 15000 });
        assert.deepEqual(Object.keys(input).sort(), ["manifest", "profile", "prompt", "system"]);
        const job = { id: randomUUID(), status: "IN_QUEUE" };
        const controller = new AbortController();
        jobs.set(job.id, { job, controller });
        send(job);
        job.status = "IN_PROGRESS";
        try {
          const output = await handleGuideInput(input, device, controller.signal);
          if (!controller.signal.aborted) Object.assign(job, { status: "COMPLETED", output });
        } catch {
          if (!controller.signal.aborted) job.status = "FAILED";
        }
        return;
      }
      const { job, controller } = jobs.get(id);
      if (op === "cancel") {
        assert.equal(req.method, "POST");
        controller.abort();
        job.status = "CANCELLED";
      } else {
        assert.equal(op, "status");
        assert.equal(req.method, "GET");
      }
      send(job);
    } catch (error) {
      errors.push(error);
      res.writeHead(400).end();
    }
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(async () => {
    for (const row of jobs.values()) row.controller.abort();
    const closed = once(server, "close");
    server.close();
    server.closeAllConnections();
    await closed;
    assert.deepEqual(errors, []);
  });
  const request = (url, options) => {
    const { origin, pathname } = new URL(url);
    assert.equal(origin, "https://api.runpod.ai");
    assert.equal(options.redirect, "error");
    return fetch("http://127.0.0.1:" + server.address().port + pathname, options);
  };
  return { calls, provider: runpodQueue({ key, endpoint: "kitten-test", request }) };
}
