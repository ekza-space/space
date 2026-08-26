import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

const roomObjectsSource = readFileSync(
  join(process.cwd(), "src", "features", "world-builder", "RoomObjects.tsx"),
  "utf8"
);

describe("room editor transform controls", () => {
  it("uses Drei's transform lifecycle events instead of sibling pointer props", () => {
    assert.match(roomObjectsSource, /onMouseDown=\{beginTransform\}/);
    assert.match(roomObjectsSource, /onMouseUp=\{finishTransform\}/);
    assert.doesNotMatch(roomObjectsSource, /onPointer(?:Down|Up|Cancel)=/);
  });
});
