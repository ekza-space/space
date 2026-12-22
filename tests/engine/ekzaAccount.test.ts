import assert from "node:assert/strict";
import { test } from "node:test";
import { createHash, webcrypto } from "node:crypto";
import type { Socket } from "socket.io-client";
import {
  attachEkzaSocket,
  ekza,
  getEkzaSnapshot,
} from "../../src/features/ekza/store";
import {
  selectDefaultAvatar,
  DEFAULT_AVATARS,
} from "../../src/features/avatar/defaultAvatars";

const bytes = new Uint8Array(20);
const view = new DataView(bytes.buffer);
view.setUint32(0, 0x46546c67, true);
view.setUint32(4, 2, true);
view.setUint32(8, 20, true);
const rendition = {
  platform: "universal",
  profile: "vrm-humanoid-v1",
  format: "vrm1",
  sha256: createHash("sha256").update(bytes).digest("hex"),
  sizeBytes: 20,
  downloadUrl: "https://registry.test/model.vrm",
};
const avatar = {
  id: "ekza:avatar:11111111-1111-4111-8111-111111111111",
  revisionId: "22222222-2222-4222-8222-222222222222",
  name: "Test",
  license: { text: "CC0", attribution: "" },
  rendition,
};
const session = {
  projectId: "ekza-space",
  account: { id: "33333333-3333-4333-8333-333333333333", username: "Player" },
  expiresAt: "2099-01-01T00:00:00Z",
};
const selection = {
  avatar,
  networkAvatar: "ekza-v2:" + JSON.stringify(rendition),
};
class MemoryStorage {
  values = new Map<string, string>();
  getItem(k: string) {
    return this.values.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.values.set(k, v);
  }
  removeItem(k: string) {
    this.values.delete(k);
  }
}
class FakeSocket {
  connected = true;
  events = new Map<string, Set<(v?: any) => void>>();
  calls: any[] = [];
  outage = false;
  revoked = false;
  clearBusy = false;
  grant = selection;
  on(n: string, f: (v?: any) => void) {
    if (!this.events.has(n)) this.events.set(n, new Set());
    this.events.get(n)!.add(f);
    return this;
  }
  off(n: string, f: (v?: any) => void) {
    this.events.get(n)?.delete(f);
    return this;
  }
  fire(n: string, v?: any) {
    for (const f of this.events.get(n) ?? []) f(v);
  }
  timeout() {
    return this;
  }
  emit(_n: string, p: any, ack: (e: null, v: any) => void) {
    this.calls.push(p);
    queueMicrotask(() => {
      if (this.clearBusy && p.op === "clear") {
        this.clearBusy = false;
        ack(null, { ok: false, status: 429, error: "Busy" });
        return;
      }
      if (this.outage && ["catalogue", "session"].includes(p.op)) {
        ack(null, { ok: false, status: 503, error: "Outage" });
        return;
      }
      if (this.revoked && ["session", "library"].includes(p.op)) {
        ack(null, { ok: false, status: 401, error: "Revoked" });
        return;
      }
      const data =
        p.op === "session"
          ? session
          : p.op === "equip"
            ? this.grant
            : { items: [avatar] };
      ack(null, { ok: true, data });
    });
    return this;
  }
  disconnect() {
    this.connected = false;
    this.fire("disconnect");
    return this;
  }
  connect() {
    this.connected = true;
    this.fire("connect");
    return this;
  }
}
async function until(f: () => boolean) {
  for (let i = 0; i < 200; i++) {
    if (f()) return;
    await new Promise((r) => setTimeout(r, 5));
  }
  assert.fail("Timed out waiting for store");
}

test("Space restores account and approved avatar, survives outage, and fences stale downloads after logout", async () => {
  const localStorage = new MemoryStorage();
  const sessionStorage = new MemoryStorage();
  Object.defineProperty(globalThis, "window", {
    value: Object.assign(new EventTarget(), {
      localStorage,
      sessionStorage,
      location: { search: "", origin: "https://space.test", href: "https://space.test/space/1" },
    }),
    configurable: true,
  });
  Object.defineProperty(globalThis, "crypto", {
    value: webcrypto,
    configurable: true,
  });
  const original = globalThis.fetch;
  globalThis.fetch = async () => new Response(bytes);
  localStorage.setItem("ekza.space.account.session.v2:https://space.test/", "s".repeat(64));
  localStorage.setItem(`ekza.space.avatar.v2:${session.account.id}`, avatar.id);
  const socket = new FakeSocket();
  const detach = attachEkzaSocket(socket as unknown as Socket);
  try {
    await until(() => !getEkzaSnapshot().busy && !!getEkzaSnapshot().selected);
    assert.equal(getEkzaSnapshot().account?.account.username, "Player");
    assert.equal(
      getEkzaSnapshot().selected?.networkAvatar,
      selection.networkAvatar,
    );
    assert.deepEqual(
      socket.calls.slice(0, 5).map((c) => c.op),
      ["session", "catalogue", "library", "spaceWardrobe", "equip"],
    );
    // A network descriptor must identify the same approved bytes and URL.
    const equipped = getEkzaSnapshot().selected;
    socket.grant = {
      avatar,
      networkAvatar: "ekza-v2:" + JSON.stringify({ ...rendition, downloadUrl: "https://other.test/model" }),
    };
    await ekza.equip(avatar);
    assert.match(getEkzaSnapshot().error, /different version/);
    assert.equal(getEkzaSnapshot().selected, equipped);
    socket.grant = selection;
    // Saving a world or updating a different account in another tab is
    // unrelated to this account's equipped model.
    for (const key of ["ekza.roomProgram.v1.2", "ekza.space.account.session.v2:https://elsewhere.test/"]) {
      window.dispatchEvent(Object.assign(new Event("storage"), { key }));
      assert.equal(getEkzaSnapshot().selected?.avatar.id, avatar.id, key);
    }
    window.dispatchEvent(Object.assign(new Event("storage"), { key: null, storageArea: sessionStorage }));
    assert.equal(getEkzaSnapshot().selected?.avatar.id, avatar.id);
    assert.equal(socket.calls.filter(call => call.op === "clear").length, 0);
    socket.outage = true;
    await ekza.refresh();
    assert.ok(getEkzaSnapshot().selected);
    assert.equal(getEkzaSnapshot().catalogue.length, 1);
    socket.outage = false;
    socket.disconnect().connect();
    await until(() => !getEkzaSnapshot().busy && !!getEkzaSnapshot().selected);
    assert.equal(socket.calls.filter((c) => c.op === "session").length, 2);
    window.dispatchEvent(Object.assign(new Event("storage"), {
      key: "ekza.avatar.default:" + session.account.id, storageArea: localStorage,
    }));
    await until(() => socket.calls.some((c) => c.op === "clear"));
    assert.equal(getEkzaSnapshot().selected, null);
    await ekza.equip(avatar);
    socket.clearBusy = true;
    selectDefaultAvatar(DEFAULT_AVATARS[0].id);
    await until(() => socket.calls.filter((c) => c.op === "session").length === 3 && !getEkzaSnapshot().busy);
    assert.equal(getEkzaSnapshot().selected, null, "failed clear must drop the old server equip by reconnecting");
    // An already-started download cannot re-equip or repopulate a signed-out account.
    let resolveDownload!: (v: Response) => void;
    globalThis.fetch = () =>
      new Promise<Response>((resolve) => {
        resolveDownload = resolve;
      });
    const count = socket.calls.filter((c) => c.op === "equip").length;
    const pending = ekza.equip(avatar);
    await until(() => Boolean(resolveDownload));
    await ekza.logout();
    resolveDownload(new Response(bytes));
    await pending;
    assert.equal(getEkzaSnapshot().selected, null);
    assert.equal(getEkzaSnapshot().account, null);
    assert.equal(localStorage.getItem("ekza.space.account.session.v2:https://space.test/"), null);
    assert.equal(socket.calls.filter((c) => c.op === "equip").length, count);
    globalThis.fetch = async () => new Response(bytes);
    await ekza.equip(avatar);
    assert.equal(getEkzaSnapshot().selected, null);
    assert.match(getEkzaSnapshot().error, /Sign in/);
    assert.equal(socket.calls.filter((c) => c.op === "equip").length, count);
    localStorage.setItem("ekza.space.account.session.v2:https://space.test/", "s".repeat(64));
    await ekza.refresh();
    await ekza.equip(avatar);
    assert.ok(getEkzaSnapshot().selected);
    socket.fire("ekza revoked", { kind: "avatar" });
    assert.equal(getEkzaSnapshot().selected, null);
    assert.deepEqual(getEkzaSnapshot().catalogue, []);
    const requests = socket.calls.length;
    await ekza.equip(avatar);
    assert.match(getEkzaSnapshot().error, /approved catalogue/);
    assert.equal(socket.calls.length, requests);
  } finally {
    detach();
    globalThis.fetch = original;
    delete (globalThis as any).window;
  }
});

test("persistent account is server-scoped, recovers after startup outage and follows cross-tab logout", async () => {
  const localStorage = new MemoryStorage();
  const key = "ekza.space.account.session.v2:https://server-a.test/";
  localStorage.setItem(key, "s".repeat(64));
  const browser = Object.assign(new EventTarget(), {
    localStorage, sessionStorage: new MemoryStorage(),
    location: { search: "", origin: "https://space.test", href: "https://space.test/space/1" },
  });
  Object.defineProperty(globalThis, "window", { value: browser, configurable: true });
  const socket = new FakeSocket();
  socket.outage = true;
  let detach = attachEkzaSocket(socket as unknown as Socket, "https://server-a.test");
  try {
    await until(() => !getEkzaSnapshot().busy);
    assert.equal(getEkzaSnapshot().account, null);
    assert.ok(localStorage.getItem(key), "temporary outage must retain the credential");
    socket.outage = false;
    await ekza.refresh();
    assert.equal(getEkzaSnapshot().account?.account.username, "Player");
    localStorage.removeItem(key);
    browser.dispatchEvent(Object.assign(new Event("storage"), { key }));
    await until(() => !getEkzaSnapshot().busy);
    assert.equal(getEkzaSnapshot().account, null);
    localStorage.setItem(key, "s".repeat(64));
    browser.dispatchEvent(Object.assign(new Event("storage"), { key }));
    await until(() => !getEkzaSnapshot().busy);
    assert.equal(getEkzaSnapshot().account?.account.username, "Player");
    localStorage.removeItem(key);
    browser.dispatchEvent(Object.assign(new Event("storage"), { key: null }));
    await until(() => !getEkzaSnapshot().busy);
    assert.equal(getEkzaSnapshot().account, null, "storage.clear() also signs this tab out");
    detach();
    localStorage.setItem(key, "s".repeat(64));
    const other = new FakeSocket();
    detach = attachEkzaSocket(other as unknown as Socket, "https://server-b.test");
    await until(() => !getEkzaSnapshot().busy);
    assert.equal(getEkzaSnapshot().account, null);
    assert.ok(!other.calls.some(call => call.op === "session"));
  } finally {
    detach();
    delete (globalThis as any).window;
  }
});
