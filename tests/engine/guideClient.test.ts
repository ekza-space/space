import assert from "node:assert/strict";
import { test } from "node:test";
import { createGuideClient } from "../../src/features/chat/guideClient";

const published = {
  mode: "production",
  origin: "https://space.ekza.io",
  socketUrl: "https://wss.ekza.io",
  productionSocketUrl: "https://wss.ekza.io",
};

test("the public guide requires both the Space origin and the matching room server", () => {
  for (const change of [
    { mode: "guest" },
    { mode: "development" },
    { origin: "https://space.ekza.io.example.org" },
    { origin: "http://space.ekza.io" },
    { origin: "http://127.0.0.1:7195" },
    { socketUrl: "https://wss.ekza.io.example.org" },
    { socketUrl: "https://wss.ekza.io/custom" },
  ]) {
    assert.equal(createGuideClient({ ...published, ...change }), undefined);
  }
});

test("guide tickets and history use the paired host and send no player identity", async () => {
  const local = "http://127.0.0.1:7195";
  for (const config of [
    { ...published, socketUrl: published.socketUrl + "/" },
    { ...published, mode: "characters", origin: local, socketUrl: local },
  ]) {
    const pilot = config.mode === "characters";
    const base = (pilot ? local : published.productionSocketUrl) + "/api/characters/guide/";
    const requests: [string, string][] = [];
    const ticket = "a".repeat(64);
    const archive = { turns: [{ id: 2, at: 123, question: "Hi!", answer: "Meow!" }], more: false };
    const guide = createGuideClient(config, async (url, opts) => {
      assert.equal(opts?.method, "POST");
      assert.equal(opts?.credentials, pilot ? "same-origin" : "include");
      assert.equal(opts?.redirect, "error");
      assert.equal(opts?.cache, "no-store");
      requests.push([String(url), String(opts?.body)]);
      if (url === base + "ticket") return Response.json({ ticket });
      if (url === base + "history") return Response.json(archive);
      return Response.json({ cleared: true });
    });
    assert.ok(guide);
    assert.deepEqual(requests, []);
    assert.equal(await guide.ticket("new-visit"), ticket);
    assert.deepEqual(await guide.history(6), archive);
    await guide.forget();
    assert.deepEqual(requests, [
      [base + "ticket", '{"visit":"new-visit"}'],
      [base + "history", '{"before":6}'],
      [base + "forget", "{}"],
    ]);
  }
});

test("a missing or malformed guide response cannot authorize chat or confirm deletion", async () => {
  for (const status of [200, 429]) {
    const guide = createGuideClient(published, async () => Response.json({}, { status }));
    assert.ok(guide);
    await assert.rejects(guide.ticket("visit"));
    await assert.rejects(guide.history());
    await assert.rejects(guide.forget());
  }
});
