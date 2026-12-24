import assert from "node:assert/strict";
import { test } from "node:test";
import { connectLanding } from "../../src/landingEmbed";

function frame(search = "?embed=landing", standalone = false) {
  const sent: string[][] = [];
  const parent = { postMessage: (...args: string[]) => sent.push(args) };
  const doc = Object.assign(new EventTarget(), {
    pointerLockElement: null as object | null,
    exitPointerLock() { this.pointerLockElement = null; },
  });
  const win = Object.assign(new EventTarget(), { location: { search }, document: doc, parent });
  if (standalone) Object.assign(win, { parent: win });
  const dispose = connectLanding(win as unknown as Window);
  const connect = (origin = "https://www.ekza.io", source: object = parent) =>
    win.dispatchEvent(Object.assign(new Event("message"), { origin, source, data: "ekza:landing:connect" }));
  const key = (key: string) => win.dispatchEvent(Object.assign(new Event("keydown"), { key }));
  return { connect, key, sent, dispose, doc };
}

test("only opt-in frames listen, and only the actual EKZA parent can connect", () => {
  for (const f of [frame(""), frame("?embed=landing", true)]) {
    f.connect();
    f.key("Escape");
    assert.deepEqual(f.sent, []);
  }
  const f = frame();
  f.connect("https://www.ekza.io.example.org");
  f.connect("https://www.ekza.io", {});
  f.key("Escape");
  assert.deepEqual(f.sent, []);
});

test("Escape and native pointer unlock release controls to the exact parent origin", () => {
  for (const origin of ["https://ekza.io", "https://www.ekza.io"]) {
    const f = frame();
    f.connect(origin);
    f.key("Enter");
    assert.deepEqual(f.sent, [["ekza:space:ready", origin]]);
    f.key("Escape");
    f.doc.pointerLockElement = {};
    f.doc.dispatchEvent(new Event("pointerlockchange"));
    f.doc.pointerLockElement = null;
    f.doc.dispatchEvent(new Event("pointerlockchange"));
    assert.deepEqual(f.sent.slice(1), Array(2).fill(["ekza:space:release", origin]));
    f.dispose?.();
    f.key("Escape");
    assert.equal(f.sent.length, 3);
  }
});
