import test from "node:test";
import assert from "node:assert/strict";
import { account } from "./account.mjs";

const code = "ABCDEFGH", tag = "12345678";
const request = { headers: { cookie: "session=example" } };
const user = { id: "owner", username: "legacy", email: "private@example.test",
  identity: { tag, handle: "ada", displayName: "Ada" } };
const device = { userCode: code, project: { projectId: "ekza-space" }, scope: "space-session", status: "pending" };

test("registration only forwards signup fields and keeps cookies off the response body", async t => {
  const values = { email: "a@example.test", username: "ada", password: "example-only" };
  const cookie = "session=test; HttpOnly; Secure; Path=/api/studio";
  const response = new Map();
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    assert.equal(url, "https://hub.ekza.io/api/studio/registrations");
    assert.equal(opts.headers.cookie, undefined);
    assert.deepEqual(JSON.parse(opts.body), values);
    return Response.json({ user }, { headers: { "Set-Cookie": cookie } });
  });
  const result = await account(request, {
    setHeader: response.set.bind(response), getHeader: response.get.bind(response),
  }, "signup", { ...values, admin: true });
  assert.deepEqual(result, { requiresEmailConfirmation: false });
  assert.deepEqual(response.get("Set-Cookie"), [cookie]);
});

test("approval requires a matching account, pending Space session and explicit confirmation", async t => {
  let link = device, writes = 0;
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    assert.equal(opts.headers.cookie, request.headers.cookie);
    if (url.endsWith("/session")) return Response.json({ user });
    if (url.endsWith("/devices/" + code)) return Response.json(link);
    assert.equal(url, "https://hub.ekza.io/api/studio/devices/" + code + "/approve");
    assert.equal(opts.method, "POST");
    assert.deepEqual(JSON.parse(opts.body), { scope: "space-session" });
    writes++;
    return Response.json({});
  });
  const act = (action, data = { code, tag }) => account(request, {}, action, data);
  assert.deepEqual(await act("me"), { id: "owner", username: "ada", displayName: "Ada", tag });
  assert.deepEqual(await act("review"), { code });
  await assert.rejects(act("approve", { code, tag: "87654321" }), { status: 409 });
  await assert.rejects(act("approve", { code: "../", tag }), { status: 400 });
  for (const change of [{ scope: "library" }, { project: { projectId: "other" } },
    { userCode: "XXXXYYYY" }, { status: "linked" }]) {
    link = { ...device, ...change };
    await assert.rejects(act("approve"), { status: 410 });
  }
  assert.equal(writes, 0);
  link = device;
  assert.deepEqual(await act("approve"), { code });
  assert.equal(writes, 1);
});
