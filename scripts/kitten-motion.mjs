import assert from "node:assert/strict";
import { Euler, Quaternion } from "three";

const { sin, cos, PI } = Math;
const turn = (x, y, z) => new Quaternion().setFromEuler(new Euler(x, y, z)).toArray();

// Author directly on the kitten's short limbs and +Z-forward, X-out shoulder chains.
// Compiled once, so the wardrobe, player and peers all use ordinary glTF clips.
function pose(phase, gait) {
  const run = gait === "run";
  const moving = gait !== "idle";
  const sway = sin(phase);
  const bounce = moving ? cos(phase * 2) : sway;
  const joints = {
    spine: turn(moving ? (run ? 0.19 : 0.07) : 0.016 * sway, 0, 0.023 * sway),
    chest: turn(0.018 * bounce, moving ? sway * 0.15 : 0, 0),
    head: turn((run ? -0.22 : -0.085) + 0.037 * bounce, -0.11 * sway, 0.061 * cos(phase)),
    tongue: turn(-0.15 * bounce, 0, 0),
  };
  let ground = 0;
  for (const [prefix, side] of [
    ["left", 1],
    ["right", -1],
  ]) {
    const stride = moving ? sway * side : 0;
    const lift = moving ? Math.max(0, cos(phase) * side) : 0;
    const knee = 0.08 + lift * (run ? 1.53 : 1.21);
    const thigh = -(run ? 0.89 : 0.57) * stride - knee * 0.59;
    // The ankle stays level during stance. Account for the 7 mm knee offset
    // and use the lower paw to anchor the whole clip to the bind-pose floor.
    const shin = thigh + knee;
    ground = Math.max(ground, 0.107 * cos(thigh) + 0.084 * cos(shin) + 0.007 * (sin(thigh) - sin(shin)));
    joints[prefix + "UpperLeg"] = turn(thigh, 0, 0);
    joints[prefix + "LowerLeg"] = turn(knee, 0, 0);
    joints[prefix + "Foot"] = turn(-shin, 0, 0);
    joints[prefix + "Shoulder"] = turn(0, 0, -side * 0.11);
    joints[prefix + "UpperArm"] = turn(stride * (run ? 1.02 : 0.68), 0, -side * (1.09 + 0.05 * bounce));
    joints[prefix + "LowerArm"] = turn(0, -side * (run ? 0.78 : 0.32), 0);
    joints[prefix + "Ear"] = turn(-0.09 * bounce, 0, side * 0.09 * sin(phase + side));
    joints[prefix + "Cord"] = turn(-0.12 - 0.11 * bounce, 0, -0.1 * sway);
    joints[prefix + "Lid"] = [1, moving ? 1 : 1 - 0.87 * Math.max(0, -sway) ** 110, 1];
  }
  joints.hips = [0, 0.078 + ground + (run ? 0.043 * sway ** 6 : 0), 0];
  return joints;
}

export function addKittenClips(asset, chunks) {
  function floats(values, type) {
    const bufferView = asset.bufferViews.length;
    const bytes = Buffer.from(new Float32Array(values).buffer);
    chunks.push(bytes);
    asset.bufferViews.push({ buffer: 0, byteLength: bytes.length });
    return (
      asset.accessors.push({
        bufferView,
        componentType: 5126,
        type,
        count: values.length / { SCALAR: 1, VEC3: 3, VEC4: 4 }[type],
        ...(type === "SCALAR" ? { min: [0], max: [Math.fround(values.at(-1))] } : {}),
      }) - 1
    );
  }
  const clips = [
    ["idle", 3.6, 72],
    ["walk", 0.79, 32],
    ["run", 0.51, 24],
  ].map(([name, duration, frames]) => {
    const times = Array.from({ length: frames + 1 }, (_, i) => i / frames);
    const samples = times.map((t) => pose(2 * PI * t, name));
    const input = floats(
      times.map((t) => t * duration),
      "SCALAR",
    );
    const channels = [],
      samplers = [];
    for (const joint of Object.keys(samples[0])) {
      const node = asset.nodes.findIndex((n) => n.name === joint);
      assert.ok(node >= 0, joint);
      const path = joint === "hips" ? "translation" : joint.endsWith("Lid") ? "scale" : "rotation";
      const output = floats(
        samples.flatMap((s) => s[joint]),
        path === "rotation" ? "VEC4" : "VEC3",
      );
      channels.push({ sampler: samplers.length, target: { node, path } });
      samplers.push({ input, output, interpolation: "LINEAR" });
    }
    return { name, channels, samplers };
  });
  asset.animations.unshift(...clips);
}
