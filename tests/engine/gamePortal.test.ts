import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { connectGame, omoba, portalEvent } from "../../src/features/game-portals/portal";
import { worldFor } from "../../src/analytics/first-party/session";

test("the portal only accepts lifecycle events and ignores navigation data", () => {
  for (const bad of [
    null,
    1,
    "exit",
    {},
    { type: "redirect", url: "https://other.invalid" },
    { type: "ready" },
    { type: "ready", avatar: "yes" },
  ])
    assert.equal(portalEvent(bad), undefined);
  assert.deepEqual(portalEvent({ type: "exit", url: "https://other.invalid" }), { type: "exit" });
  assert.deepEqual(portalEvent({ type: "ready", avatar: false }), { type: "ready", avatar: false });
  assert.equal(worldFor("/space/1", "#omoba"), "omoba");
  assert.equal(worldFor("/space/2", "#omoba"), "room");
  assert.equal(worldFor("/space/1", "#omoba?url=https://other.invalid"), "hall");
});

test("each visit transfers only a model and a dedicated channel to the pinned origin", async () => {
  const avatar = new Uint8Array([5, 12, 16]).buffer;
  let port!: MessagePort;
  const target = {
    postMessage(message: unknown, origin: string, transfer: Transferable[]) {
      assert.equal(origin, "https://space.ekza.io");
      assert.deepEqual(message, { type: "ekza.game.start", game: "omoba", version: 1, avatar });
      assert.equal(transfer.length, 2);
      assert.equal(transfer[1], avatar);
      port = transfer[0] as MessagePort;
    },
  };
  const location = Object.getOwnPropertyDescriptor(globalThis, "location");
  Object.defineProperty(globalThis, "location", {
    value: { href: "https://space.ekza.io/space/1?private=42#omoba" },
    configurable: true,
  });
  try {
    const events: unknown[] = [];
    const off = connectGame(omoba, target as unknown as Window, avatar, (event) => {
      events.push(event);
      port.close();
    });
    try {
      const closed = once(port, "close");
      port.postMessage({ type: "message", text: "anything" });
      port.postMessage({ type: "ready", avatar: true });
      await closed;
      assert.deepEqual(events, [{ type: "ready", avatar: true }]);
    } finally {
      off();
      port.close();
    }
  } finally {
    if (location) Object.defineProperty(globalThis, "location", location);
    else Reflect.deleteProperty(globalThis, "location");
  }
});
