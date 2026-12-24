import { canPlace, LIMIT, newPlacement, props, slot } from "../../src/features/props/catalog";
import assert from "node:assert/strict";
import { test } from "node:test";
import { EventEmitter } from "node:events";
import { invitation } from "../../src/features/portal-hall/servers";
import {
  canvasPoint,
  parsePlanet,
  planetHash,
  planets,
  type PlanetResponse,
} from "../../src/features/planets/model";
import { PlanetSession } from "../../src/features/planets/session";
import type { RealtimeSocket } from "../../src/realtime/protocol";

test("only canonical planet invitations in Space 1 route to a demo", () => {
  const origin = "https://space.ekza.io";
  assert.equal(parsePlanet("#planets"), 0);
  assert.equal(planets.length, 12);
  for (let id = 1; id <= planets.length; id++) {
    const hash = planetHash(id);
    assert.equal(parsePlanet(hash), id);
    assert.deepEqual(invitation(origin + "/space/1" + hash, origin), { kind: "room", room: "1", hash });
    assert.equal(invitation(origin + "/space/2" + hash, origin), null);
  }
  for (const invalid of ["0", "01", "13", "-1", "2&key=test", "1/", "1abc", "2.0"]) {
    assert.equal(parsePlanet("#planet=" + invalid), undefined);
    assert.equal(invitation(origin + "/space/1#planet=" + invalid, origin), null);
  }
});

test("pointer coordinates scale to the public canvas and remain bounded during capture", () => {
  const rect = { left: 16, top: 120, width: 320, height: 180 } as DOMRect;
  assert.deepEqual(canvasPoint(176, 210, rect), [480, 270]);
  assert.deepEqual(canvasPoint(5, 500, rect), [0, 540]);
  assert.deepEqual(canvasPoint(510, 2, rect), [960, 0]);
});

test("visitors are separated even when some peers have not sent a pose yet", () => {
  const arrivals = Array.from({ length: 7 }, (_, i) => {
    const session = new PlanetSession(1);
    session.arrive(Array(i).fill(undefined));
    const point = session.snapshot().spawn;
    session.arrive([]);
    assert.equal(session.snapshot().spawn, point);
    return point.join();
  });
  assert.equal(new Set(arrivals).size, arrivals.length);
  const visitor = new PlanetSession(2);
  visitor.arrive([[2.2, 1.5, 4]]);
  assert.deepEqual(visitor.snapshot().spawn, [-2.2, 1.5, 4]);
});

function transport() {
  const socket = Object.assign(new EventEmitter(), {
    connected: true,
    timeout() {
      return this;
    },
  });
  const replies: ((result: PlanetResponse) => void)[] = [];
  socket.on("planet request", (_payload, ack) => replies.push((result) => ack(null, result)));
  return { socket: socket as unknown as RealtimeSocket, replies };
}
const open = (revision: number, mine = true) => ({
  now: 1000,
  room: { id: 1, mine, revision, until: 3601000 },
  strokes: [],
  layout: [],
});

test("late replies from a different tab state or disconnected session cannot restore an old lease", (t) => {
  const doc = Object.getOwnPropertyDescriptor(globalThis, "document");
  Object.defineProperty(globalThis, "document", { configurable: true, value: new EventTarget() });
  t.after(() => {
    if (doc) Object.defineProperty(globalThis, "document", doc);
    else Reflect.deleteProperty(globalThis, "document");
  });
  const session = new PlanetSession(1);
  const first = transport(),
    next = transport();
  const close = session.bind(first.socket);
  const stale = first.replies.shift()!;
  session.refresh();
  first.replies.shift()!(open(2));
  stale(open(1, false));
  assert.equal(session.snapshot().room?.revision, 2);
  session.openWall();
  session.save(2, []);
  const save = first.replies.shift()!;
  close();
  const detach = session.bind(next.socket);
  try {
    next.replies.shift()!(open(4, false));
    save(open(3));
    assert.equal(session.snapshot().busy, false);
    assert.equal(session.snapshot().room?.mine, false);
    assert.equal(session.snapshot().panel, "edit", "a stale draft can still be downloaded");
    session.closeWall();
    session.openWall();
    assert.equal(session.snapshot().panel, undefined);
    session.refresh();
    next.replies.shift()!({ error: "storage" });
    assert.ok(session.snapshot().notice);
    session.refresh();
    next.replies.shift()!(open(4, false));
    assert.equal(session.snapshot().notice, "");
  } finally {
    detach();
  }
});

test("rental furniture respects deck bounds, available slots and licence policy", () => {
  const paid = { ...props[0], priceMinor: 499 };
  assert.ok(props.every((p) => p.license === "CC0-1.0" && canPlace(p, [])));
  assert.equal(canPlace(paid, []), false);
  assert.equal(canPlace(paid, ["another-prop"]), false);
  assert.equal(canPlace(paid, [paid.id]), true);
  assert.equal(canPlace({ ...paid, priceMinor: -1 }, []), false);
  assert.equal(newPlacement("unknown", []), undefined);
  assert.deepEqual(slot(-100, 200), { x: -32, z: 7 });
  assert.deepEqual(slot(100, -200), { x: 32, z: -14 });
  const placed = props.map((p) => newPlacement(p.id, [])!);
  assert.equal(new Set(placed.map((p) => p.x + "," + p.z)).size, props.length);
  assert.equal(newPlacement(placed[0].prop, Array(LIMIT).fill(placed[0])), undefined);
  const room = new PlanetSession(1);
  room.furnish();
  room.place(placed[0].prop);
  assert.equal(room.snapshot().draft, undefined, "a browser without an active rental cannot edit");
});
