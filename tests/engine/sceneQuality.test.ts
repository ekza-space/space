import assert from "node:assert/strict";
import { test } from "node:test";
import { InstancedBufferAttribute, InstancedBufferGeometry, Vector3 } from "three";
import { setGrassBounds, setGrassCount } from "../../src/features/scenes/grassDraw";
import {
  AdaptiveQuality,
  FrameSampler,
  readQualityOptions,
  renderBudget,
} from "../../src/features/scenes/sceneQuality";

test("frame stats use nearest rank, count stalls once and ignore background time", () => {
  const frames = new FrameSampler();
  frames.sample(0);
  frames.sample(500);
  frames.reset();
  let time = 90_000;
  frames.sample(time);
  for (let i = 0; i < 94; i++) assert.equal(frames.sample(time += 16), undefined);
  for (let i = 0; i < 5; i++) assert.equal(frames.sample(time += 50), undefined);
  assert.deepEqual(frames.sample(time += 250), { p50: 16, p95: 50, pauses: 2 });
  for (let i = 0; i < 19; i++) frames.sample(time += 100);
  assert.deepEqual(frames.sample(time + 100), { p50: 100, p95: 100, pauses: 2 });
});

test("quality ignores one bad window and fluctuating intervals, recovers only with headroom", () => {
  const quality = new AdaptiveQuality("high");
  for (let i = 0; i < 100; i++) {
    assert.equal(quality.observe(60), "high");
    assert.equal(quality.observe(32), "high");
  }
  quality.observe(50);
  quality.resetWindow();
  assert.equal(quality.observe(40), "high");
  assert.equal(quality.observe(50), "balanced");
  for (let i = 0; i < 5; i++) assert.equal(quality.observe(16), "balanced");
  assert.equal(quality.observe(16), "high");
  for (let i = 0; i < 200; i++) assert.equal(quality.observe(15), "high");
});

test("a failed promotion stops profile oscillation during repeated slow and fast periods", () => {
  const quality = new AdaptiveQuality("balanced");
  for (let i = 0; i < 6; i++) quality.observe(16);
  assert.equal(quality.tier, "high");
  quality.observe(50);
  assert.equal(quality.observe(50), "balanced");
  for (let i = 0; i < 200; i++) assert.equal(quality.observe(16), "balanced");
  quality.observe(48);
  assert.equal(quality.observe(45), "low");
  assert.equal(quality.observe(80), "low");
  for (let i = 0; i < 6; i++) quality.observe(16);
  assert.equal(quality.tier, "balanced");
});

test("visual overrides require local stats and each changes just one budget", () => {
  const normal = readQualityOptions("?quality=low&dpr=1&stars=0&grass=0");
  assert.equal(normal.locked, undefined);
  const original = renderBudget("high", 12000, normal);
  assert.deepEqual(original, { grass: 12000, stars: 100000, dpr: 2 });
  for (const option of ["grass", "stars", "dpr"] as const) {
    const value = option === "dpr" ? 1 : 0;
    const checks = readQualityOptions(`?stats=1&quality=high&${option}=${value}`);
    assert.equal(checks.locked, "high");
    assert.deepEqual(renderBudget("high", 12000, checks), { ...original, [option]: value });
  }
  const medium = renderBudget("balanced", 12000, normal);
  const low = renderBudget("low", 12000, normal);
  for (const key of ["grass", "stars", "dpr"] as const) {
    assert.ok(original[key] > medium[key] && medium[key] > low[key]);
  }
});

test("grass draw count changes without rebuilding the field or culling edge blades", () => {
  const field = new InstancedBufferGeometry();
  const offsets = new InstancedBufferAttribute(new Float32Array([0, 0, -40, 40, 2, 0, -40, -2, 0]), 3);
  field.setAttribute("offset", offsets);
  setGrassBounds(field, 1, 0.12);
  const bounds = field.boundingSphere;
  assert.ok(bounds?.containsPoint(new Vector3(40, 4.8, 0)));
  assert.ok(bounds?.containsPoint(new Vector3(-42.8, -2, 0)));
  for (const [count, expected] of [[3, 3], [1, 1], [0, 0], [-2, 0], [9, 3], [1.5, 1]]) {
    setGrassCount(field, count);
    assert.equal(field.instanceCount, expected);
    assert.equal(field.getAttribute("offset"), offsets);
    assert.equal(field.boundingSphere, bounds);
    assert.equal(offsets.version, 0);
  }
  field.dispose();
});
