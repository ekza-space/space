// Loaded with --import only by the standalone CLI test. Never use a real
// home directory, contact the local model, or send an installation key.
import assert from "node:assert/strict";
import { realpathSync } from "node:fs";
import { homedir } from "node:os";
import { MODEL } from "../teachers/model.mjs";

assert.equal(realpathSync(homedir()), realpathSync(process.cwd()));
const digest = "d".repeat(64);
const id = "a".repeat(32);
const expiresAt = Math.floor(Date.now() / 1000) + 580;
globalThis.fetch = async (target, init) => {
  const { origin, pathname } = new URL(target);
  if (origin === "http://127.0.0.1:11434") {
    if (pathname === "/api/tags") return Response.json({ models: [{ name: MODEL, digest, size: 12 }] });
    assert.equal(pathname, "/api/show");
    return Response.json({ capabilities: ["completion"] });
  }
  assert.equal(origin, "https://wss.ekza.io");
  assert.equal(pathname, "/api/v1/compute/device");
  const { action } = JSON.parse(init.body);
  if (action === "pair") return Response.json({ id, code: "ABCDEF123456", expiresAt });
  assert.ok(["status", "revoke"].includes(action));
  return Response.json({
    device: {
      id, digest, name: "Desktop", expiresAt, testMs: null, approved: false,
      state: action === "status" ? "paired" : "revoked",
    },
  });
};
