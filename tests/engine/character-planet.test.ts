import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { test, type TestContext } from "node:test";
import { PlanetSession } from "../../src/features/planets/session";
import { LIMIT, type Placement } from "../../src/features/props/catalog";
import type { RealtimeSocket } from "../../src/realtime/protocol";

function furnishing(t: TestContext, layout: Placement[] = []) {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "document");
  Object.defineProperty(globalThis, "document", { configurable: true, value: new EventTarget() });
  const session = new PlanetSession(1);
  const socket = Object.assign(new EventEmitter(), { connected: true, timeout() { return this; } });
  let revision = 0;
  const saves: Placement[][] = [];
  socket.on("planet request", ({ action }, ack) => {
    if (action.op === "furnish") saves.push(action.layout);
    ack(null, {
      now: 1000, room: { id: 1, mine: true, revision: ++revision, until: 3601000 },
      strokes: [], layout: action.layout ?? layout,
    });
  });
  const detach = session.bind(socket as unknown as RealtimeSocket);
  t.after(() => {
    detach();
    if (descriptor) Object.defineProperty(globalThis, "document", descriptor);
    else Reflect.deleteProperty(globalThis, "document");
  });
  session.furnish();
  return { session, saves };
}

const jazz = ["tidal-piano", "banana-palm", "sunset-lamp", "apricot-chair", "solstice-rug"];
const sofa = { prop: "cloud-sofa", x: -10, z: -8, turn: 0 };

test("designs append to the current draft with one undo and require an explicit save", t => {
  const { session, saves } = furnishing(t, [sofa]);
  assert.equal(session.addDesign(jazz), undefined);
  const draft = session.snapshot().draft!;
  assert.equal(session.snapshot().panel, "furnish");
  assert.equal(draft.history.length, 1);
  assert.deepEqual(draft.objects.map(item => item.prop), [sofa.prop, ...jazz]);
  assert.deepEqual(saves, []);
  session.change("undo");
  assert.deepEqual(session.snapshot().draft!.objects, [sofa]);
  assert.equal(session.addDesign(jazz), undefined);
  session.saveLayout();
  assert.deepEqual(saves, [draft.objects]);
});

test("incomplete or stale designs never apply a partial layout", t => {
  const { session, saves } = furnishing(t, [sofa]);
  const initial = session.snapshot().draft;
  for (const invalid of [[], ["cloud-sofa", "missing"], Array(LIMIT).fill("banana-palm"), Array(8).fill("solstice-rug")]) {
    assert.ok(session.addDesign(invalid));
    assert.equal(session.snapshot().draft, initial);
  }
  session.refresh();
  assert.ok(session.addDesign(jazz));
  assert.equal(session.snapshot().draft, initial);
  assert.deepEqual(saves, []);
});

test("a second copy avoids the occupied position", t => {
  const { session } = furnishing(t, [sofa]);
  assert.equal(session.addDesign([sofa.prop]), undefined);
  const [, next] = session.snapshot().draft!.objects;
  assert.ok(Math.abs(next.x - sofa.x) >= 3.85 * 4 || Math.abs(next.z - sofa.z) >= 1.476 * 4);
});
