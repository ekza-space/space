import test from "node:test";
import assert from "node:assert/strict";
import { Terrace, cellAt, cellSize, decodeField, type Frame } from "../../src/features/life/shared";
import { depth, width } from "../../src/features/life/model";
import type { RealtimeSocket } from "../../src/realtime/protocol";

const bytes = [1, 247, 248, 255, ...Array(12).fill([0, 255]).flat(), 0, 8];
const encoded = btoa(String.fromCharCode(...bytes));
test("Shared Life validates complete frames and separates cell ages from trails", () => {
  const cells = decodeField(encoded)!;
  assert.equal(cells.length, width * depth);
  assert.deepEqual([...cells.slice(0, 5)], [1, 247, -8, -1, 0]);
  for (const malformed of ["", "AA==", "$$$", encoded.slice(0, -4), encoded + "AAAA", btoa("\0\0")])
    assert.equal(decodeField(malformed), null);
  assert.deepEqual(cellAt(0, 0), [32, 24]);
  assert.equal(cellAt((width * cellSize) / 2, 0), null);
});
test("A visitor never predicts Life steps, sends edits only while joined and replaces state after reconnect", () => {
  const life = new Terrace();
  const sends: unknown[] = [];
  let handler: ((frame: Frame) => void) | undefined;
  const socket = {
    connected: true,
    on: (name: string, fn: typeof handler) => {
      assert.equal(name, "life frame");
      handler = fn;
    },
    off: () => {
      handler = undefined;
    },
    emit: (...payload: unknown[]) => {
      sends.push(payload);
    },
  } as unknown as RealtimeSocket;
  const leave = life.connect(socket);
  try {
    life.place([10, 12]);
    assert.equal(sends.length, 0);
    handler!({ generation: 221, cells: encoded, drops: [] });
    life.tick();
    assert.equal(life.field.generation, 221);
    assert.equal(life.field.population, 2);
    life.choose("pulsar", 1);
    life.place([10, 12]);
    assert.deepEqual(sends, [["life place", { tool: "pulsar", x: 10, z: 12, turns: 1 }]]);
    life.setTyping(true);
    life.place([2, 4]);
    assert.equal(sends.length, 1);
  } finally {
    leave();
  }
  assert.equal(life.ready, false);
  assert.equal(handler, undefined);
  const again = life.connect(socket);
  try {
    handler!({ generation: 4, cells: encoded, drops: [] });
    assert.equal(life.field.generation, 4);
  } finally {
    again();
  }
});

test("Different arrival spots keep visitors apart and remain fixed through reconnects", () => {
  const first = new Terrace(),
    second = new Terrace(),
    third = new Terrace();
  first.arrive([]);
  second.arrive([first.spawn]);
  third.arrive([first.spawn, second.spawn]);
  const positions = [first, second, third].map((p) => p.spawn[0]);
  assert.equal(new Set(positions).size, 3);
  first.arrive([second.spawn]);
  second.arrive([]);
  assert.deepEqual(
    [first, second, third].map((p) => p.spawn[0]),
    positions,
  );
});
