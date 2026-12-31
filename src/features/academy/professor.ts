import * as T from "three";
import { halo, Kit, up } from "./kit";
import { portrait } from "./lecturer/portrait";
import { jacket, stance } from "./lecturer/costume";
import { fabric, gold, ivory, skin, ink } from "./lecturer/sculpt";

const V = T.Vector3;
function sleeve(top: number, bottom: number) {
  const k = new Kit();
  k.cyl([0, 0.5, 0], bottom, 1, fabric, top, 12);
  return k.finish();
}

function aim(obj: T.Object3D, a: T.Vector3, b: T.Vector3, delta: T.Vector3) {
  delta.subVectors(b, a);
  obj.position.copy(a);
  obj.scale.y = delta.length();
  obj.quaternion.setFromUnitVectors(up, delta.normalize());
}

function pointer() {
  const k = new Kit();
  k.cyl([0, 23, 0], 0.45, 62, ink, 0.94, 12);
  for (const y of [-7.8, 6, 7.4, 53]) k.cyl([0, y, 0], y > 10 ? 0.61 : 1.04, 0.96, gold);
  k.ball([0, 54, 0], [0.73, 1.4, 0.73], ivory);
  k.ball([0, 0, -1.7], [3.58, 4.51, 2.73], skin, 2);
  for (let i = 0; i < 4; i++) {
    k.ball([0.05, 3 - i * 1.92, 0.31], [2.26 - i * 0.11, 1.07, 1.35], skin, 2, 0, [0, 0.09, -0.13]);
  }
  k.ball([-1.87, 2.27, 0.64], [1.35, 2.54, 1.28], skin, 2, 0, [0.4, 0, -0.32]);
  return k.finish();
}

// Mira faces +Z. All body parts use centimetres. Only the root converts to room units.
export function professor() {
  const root = new T.Group();
  root.position.set(-3.06, 0.001, -1.04);
  root.scale.setScalar(0.01065);
  const legs = stance(),
    torso = new T.Group();
  legs.rotation.y = 0.64;
  root.add(legs, torso);
  halo(legs, [0, 0.5, 0], 85, 54, "#120e0b", 0.73, true);
  for (const s of [-1, 1]) halo(legs, [s * 11, 0.65, 4 + s * 5], 24, 41, "#100906", 0.97, true);
  const { head, eyes, lips } = portrait();
  const upper = sleeve(5.81, 4.83),
    lower = sleeve(5.05, 3.75),
    grip = pointer();
  const joint = new Kit(),
    wrist = new Kit();
  joint.ball([0, 0, 0], [4.92, 4.98, 4.92], fabric, 2);
  wrist.cyl([0, -4, 0], 3.44, 2.2, ivory, 3.68);
  wrist.cyl([0, -1.9, 0], 2.96, 3.1, skin, 3.1);
  const elbow = joint.finish(),
    cuff = wrist.finish();
  // Mark the current sample without drawing a line through the formulas.
  const cursor = new Kit();
  cursor.ball([0, 0, 0], [3.3, 3.3, 1], "#ffdb85", 1, 2);
  halo(cursor.group, [0, 0, 1.3], 18, 18, "#ffc25a", 0.78);
  const marker = cursor.finish();
  torso.add(jacket(), head, upper, lower, elbow, cuff, grip, marker);
  const shoulder = new V(18.45, 139.5, 0.2),
    hand = new V(),
    tip = new V(),
    target = new V(),
    dir = new V(),
    delta = new V(),
    bend = new V();
  let turn = 0,
    gesture = 0,
    last = -1;
  function update(time: number, world: T.Vector3, drawing: boolean, speaking: boolean) {
    const t = time * 0.84,
      dt = last < 0 ? 1 : Math.max(0, time - last);
    last = time;
    turn = T.MathUtils.damp(turn, drawing ? 1 : 0, 8, dt);
    gesture = T.MathUtils.damp(gesture, speaking ? Math.sin(t * 3) * 0.5 + 0.5 : 0, 10, dt);
    torso.rotation.y = 0.35 + turn * 0.69 + 0.026 * Math.sin(t);
    target.copy(world);
    torso.worldToLocal(target);
    head.rotation.y = -0.19 + 0.16 * Math.sin(0.82 * t) + 0.89 * turn;
    head.rotation.x =
      0.021 * Math.sin(t * 1.5) +
      gesture * 0.049 -
      turn * Math.atan2(target.y - 163, Math.hypot(target.x, target.z));
    head.rotation.z = 0.034 + 0.024 * Math.cos(t);
    eyes.scale.y = 1 - 0.96 * Math.pow(Math.max(0, Math.cos(1.87 * time)), 230);
    lips.scale.y = speaking ? 0.87 + 0.73 * Math.sin(time * 14) : 0.67;

    // Solve the elbow from the shoulder and wrist. Both sleeves keep their
    // length as the pointer rises, including when a new curve starts.
    hand.set(39, 96 + gesture * 13 + Math.sin(1.4 * t), 26 + gesture * 6);
    dir.subVectors(target, shoulder).normalize();
    tip.copy(shoulder).addScaledVector(dir, 55);
    tip.y -= 5;
    hand.lerp(tip, turn);
    dir.subVectors(hand, shoulder);
    const distance = dir.length(),
      arm = 31,
      forearm = 29;
    dir.normalize();
    const along = (arm * arm - forearm * forearm + distance * distance) / (2 * distance);
    bend.set(0.44, -0.8, -0.81);
    bend.addScaledVector(dir, -bend.dot(dir)).normalize();
    elbow.position
      .copy(shoulder)
      .addScaledVector(dir, along)
      .addScaledVector(bend, Math.sqrt(Math.max(0, arm * arm - along * along)));
    aim(upper, shoulder, elbow.position, delta);
    dir.subVectors(hand, elbow.position).normalize();
    cuff.position.copy(hand).addScaledVector(dir, -2);
    cuff.quaternion.setFromUnitVectors(up, dir);
    tip.copy(hand).addScaledVector(dir, -6.5);
    aim(lower, elbow.position, tip, delta);
    grip.position.copy(hand);
    dir.set(0.58 + gesture * 0.27, -0.8 + gesture * 0.43, -0.23).normalize();
    dir.lerp(delta.subVectors(target, hand).normalize(), turn).normalize();
    grip.quaternion.setFromUnitVectors(up, dir);
    marker.visible = drawing;
    marker.position.copy(target);
  }
  return { root, update };
}
