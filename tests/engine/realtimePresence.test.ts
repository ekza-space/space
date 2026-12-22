import assert from "node:assert/strict";
import test from "node:test";
import {
  BROWSER_PRESENCE_STORAGE_KEY,
  createPresenceToken,
  isValidPresenceToken,
  resolvePresenceToken,
  withoutOwnSocket,
} from "../../src/features/realtime/presence";

test("Space tabs have distinct valid room identities even with cloned storage", () => {
  const tabs = Array.from({ length: 12 }, () => createPresenceToken());
  assert.ok(tabs.every(isValidPresenceToken));
  assert.equal(new Set(tabs).size, tabs.length);
});

test("the isolated guest build still hands off across tabs sharing storage", () => {
  const values = new Map<string, string>();
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
  };
  let generated = 0;
  const generate = () => {
    generated += 1;
    return "01234567-89ab-cdef-0123-456789abcdef";
  };

  const first = resolvePresenceToken(storage, generate);
  const second = resolvePresenceToken(storage, generate);

  assert.equal(first, "01234567-89ab-cdef-0123-456789abcdef");
  assert.equal(second, first);
  assert.equal(generated, 1);
  assert.equal(values.get(BROWSER_PRESENCE_STORAGE_KEY), first);
});

test("server snapshots cannot re-add the current socket", () => {
  const snapshot = {
    self: { nickname: "Me" },
    remote: { nickname: "Them" },
  };

  const filtered = withoutOwnSocket(snapshot, "self");

  assert.deepEqual(filtered, { remote: { nickname: "Them" } });
  assert.ok("self" in snapshot, "the server payload must not be mutated");
});
