import { test } from "node:test";
import assert from "node:assert/strict";
import { Academy } from "../../src/features/academy/session";
import { row, Feed, gallery, program } from "../../src/features/academy/piano/gallery";
import { practice } from "../../src/features/academy/piano/practice";

test("the virtual row reaches every seat with at most five mounted pianos", () => {
  const s = new Academy();
  const peers = Object.fromEntries(
    Array.from({ length: 1000 }, (_, i) => ["player-" + i, { nickname: String(i) }]),
  );
  s.change({ roster: { id: "me", online: true, peers } });
  const own = row(s.snapshot());
  assert.equal(own.ids.length, 1001);
  for (const id of ["player-0", "player-408", "player-999"]) {
    gallery(s).tune(id);
    const layout = row(s.snapshot());
    assert.equal(layout.ids[layout.index], id);
    assert.equal(layout.visible.length, 5);
    assert.ok(layout.visible.includes(id));
    assert.equal(layout.center, layout.index);
  }
  gallery(s).tune();
  assert.equal(practice(s).spectating, false);
  s.change({ focus: true });
  assert.deepEqual(row(s.snapshot()).visible, ["me"]);
});

test("remote key frames replace chords, ignore stale frames and never drive a lesson", () => {
  const s = new Academy(),
    p = practice(s),
    hall = gallery(s);
  s.change({ roster: { id: "me", online: true, peers: { other: { nickname: "Other" } } } });
  hall.tune("other");
  const channel = hall.feed("other");
  channel.accept({ seq: 2, keys: [[60, -78, 2]] });
  channel.accept({ seq: 1, keys: [] });
  assert.equal(channel.snapshot().active[0].side, "left");
  p.press(60, "q");
  p.demo();
  assert.equal(p.snapshot().index, 0);
  assert.equal(p.snapshot().demo, false);
  assert.equal(p.chord().length, 0);
  channel.accept({ seq: 3, keys: [] });
  assert.deepEqual(channel.snapshot().active, []);
  hall.tune();
  p.press(60, "q");
  assert.equal(p.snapshot().index, 1);
  p.stop();
});

test("the programme carries no answers, account fields or MIDI device identifiers", () => {
  const p = practice(new Academy());
  p.mode();
  assert.equal(program(p).hand, "free");
  assert.deepEqual(Object.keys(program(p)).sort(), ["demo", "hand", "title"]);
  p.message(new Uint8Array([176, 64, 127]), "local keyboard");
  p.message(new Uint8Array([144, 48, 88]), "local keyboard");
  p.message(new Uint8Array([128, 48, 0]), "local keyboard");
  assert.deepEqual(p.chord(), [[48, -88, 1]]);
  p.message(new Uint8Array([176, 64, 0]), "local keyboard");
  assert.deepEqual(p.chord(), []);
});

test("switching piano interiors preserves the lesson and the selected performer", () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const values = new Map<string, string>();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
    },
  });
  try {
    const s = new Academy();
    assert.equal(s.snapshot().pianoRoom, "conservatory");
    s.change({ roster: { id: "me", online: true, peers: { other: { nickname: "Other" } } } });
    const p = practice(s);
    p.hands("right");
    gallery(s).tune("other");
    const before = row(s.snapshot());
    s.setPianoRoom("orbit");
    assert.equal(s.snapshot().listening, "other");
    assert.deepEqual(row(s.snapshot()), before);
    assert.equal(practice(s).snapshot().hand, "right");
    assert.equal(new Academy().snapshot().pianoRoom, "orbit");
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      get() {
        throw Error("Storage unavailable");
      },
    });
    const offline = new Academy();
    offline.setPianoRoom("orbit");
    assert.equal(offline.snapshot().pianoRoom, "orbit");
  } finally {
    if (descriptor) Object.defineProperty(globalThis, "localStorage", descriptor);
    else Reflect.deleteProperty(globalThis, "localStorage");
  }
});
