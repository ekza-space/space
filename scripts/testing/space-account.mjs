// Disposable Registry identity fixture for browser tests. It cannot send mail,
// reach a real service or issue a valid Hub session.
import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";

export function accountFixture() {
  const accounts = new Map(), choices = new Map(), codes = new Map();
  const expiresAt = new Date(Date.now() + 600000).toISOString();
  const projectId = "ekza-space", scope = "space-session";
  async function serve(req, res, origin) {
    const reply = (data, status = 200) => {
      res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      res.end(JSON.stringify(data));
    };
    let raw = "";
    for await (const part of req) raw += part;
    const body = raw ? JSON.parse(raw) : {};
    if (req.url === "/v1/account/device") {
      assert.deepEqual(body, { projectId, scope });
      const n = accounts.size + 1;
      const deviceCode = "local-approval-".repeat(4) + n;
      const userCode = "EKZATEST";
      const accessToken = "example-only-".repeat(4) + n;
      const account = { id: "33333333-3333-4333-8333-" + String(n).padStart(12, "0"), username: "Player" + n,
        displayName: "Player" + n, handle: "player" + n, tag: String(10000000 + n), listed: false };
      accounts.set(accessToken, account);
      codes.set(deviceCode, accessToken);
      return reply({ userCode, deviceCode, interval: 3, expiresAt,
        verificationUrl: origin + "/account?view=connect&code=" + userCode });
    }
    if (req.url === "/v1/account/device/poll") {
      const accessToken = codes.get(body.deviceCode);
      if (!accessToken) return reply({}, 410);
      codes.delete(body.deviceCode);
      return reply({ status: "approved", projectId, scope, accessToken });
    }
    const account = accounts.get(req.headers.authorization?.replace(/^Bearer /, ""));
    if (!account) return reply({}, 401);
    if (req.url === "/v1/account/session") return reply({ projectId, account, expiresAt });
    if (req.url === "/v1/account/space/identity") {
      assert.equal(account.id, body.accountId);
      const handle = body.handle.toLowerCase();
      if ([...accounts.values()].some(p => p !== account && p.handle === handle)) return reply({}, 409);
      const identity = { handle, tag: account.tag, displayName: body.displayName, listed: body.listed };
      Object.assign(account, identity);
      return reply(identity);
    }
    if (req.url === "/v1/account/space/players") {
      assert.equal(account.id, body.accountId);
      return reply({ items: [...accounts.values()].filter(p => p.listed &&
        (p.displayName.startsWith(body.query) || "@" + p.handle === body.query || "#" + p.tag === body.query))
        .map(({ handle, tag, displayName }) => ({ handle, tag, displayName })) });
    }
    if (req.url === "/v1/account/space/member-date") return reply({ registeredOn: "2025-03-14" });
    if (req.url === "/v1/account/library") return reply({ schema: "ekza.account.library.v1", projectId, account, items: [] });
    if (req.url === "/v1/account/space/wardrobe") {
      assert.equal(account.id, body.accountId);
      if (body.action === "save") choices.set(account.id, body.avatar);
      return reply({ avatar: choices.get(account.id) ?? null });
    }
    return reply({}, 404);
  }
  return { serve, choices, accounts };
}

export async function withTestAccount(run) {
  const account = accountFixture();
  const registry = createServer((req, res) => {
    if (req.url.startsWith("/v2/avatars")) {
      res.setHeader("Content-Type", "application/json");
      return res.end(JSON.stringify({ schema: "ekza.avatar.catalog.v2", count: 0, items: [] }));
    }
    return account.serve(req, res, "http://127.0.0.1:" + registry.address().port);
  });
  registry.listen(0, "127.0.0.1");
  await once(registry, "listening");
  try {
    await run(registry.address().port);
  } finally {
    registry.close();
    registry.closeAllConnections();
  }
}
