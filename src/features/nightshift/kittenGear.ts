import * as T from "three";
import { flash, rifle } from "./arsenal";
import { Kit, patina } from "./kit";

const nylon = 0x303238,
  edge = 0x181c23,
  strap = 0x474748,
  brass = 0xffc271;

function badge(k: Kit, x: number, y: number, z: number, side: number) {
  k.box(x, y, z, 0.078, 0.06, 0.009, edge, 0, 0, 0, 0.004);
  k.box(x, y, z + side * 0.005, 0.071, 0.052, 0.004, strap, 0, 0, 0, 0.002);
  const front = z + side * 0.008;
  k.sphere(x, y - 0.007, front, 0.014, 0.011, 0.003, brass);
  for (const d of [-1, 1]) {
    k.sphere(x + d * 0.006, y - 0.011, front, 0.01, 0.008, 0.003, brass);
    k.sphere(x + d * 0.007, y + 0.013, front, 0.005, 0.008, 0.003, brass);
    k.sphere(x + d * 0.019, y + 0.006, front, 0.005, 0.007, 0.003, brass);
  }
}

// Local to the chest bone of the original Orbit rig. The harness follows
// the knitted collar and leaves both ears, cuffs and the sweater hem free.
function carrier() {
  const k = new Kit();
  k.cylinder(0, -0.07, 0, 0.212, 0.166, nylon, 0, 32, 0.188);
  for (const [y, r] of [
    [-0.151, 0.214],
    [-0.109, 0.211],
    [-0.04, 0.202],
    [0.009, 0.193],
  ]) {
    k.cylinder(0, y, 0, r, 0.015, edge, 0, 32);
  }
  for (const d of [-1, 1]) {
    k.box(0.122 * d, 0.032, 0.101, 0.054, 0.042, 0.153, nylon, 0.25, 0, -0.14 * d, 0.01);
    k.box(0.128 * d, 0.052, 0.117, 0.046, 0.017, 0.071, edge, 0.25, 0, -0.14 * d, 0.004);
    k.box(0.127 * d, 0.057, 0.122, 0.033, 0.012, 0.046, strap, 0.25, 0, -0.14 * d, 0.004);
    k.box(0.116 * d, 0.02, 0.174, 0.045, 0.039, 0.023, edge, 0.24, 0.25 * d, 0, 0.006);
    k.box(0.116 * d, 0.026, 0.187, 0.028, 0.009, 0.006, brass, 0.2, 0.25 * d);
    k.box(0.191 * d, -0.1, 0.013, 0.058, 0.1, 0.084, nylon, 0, 0, 0, 0.01);
  }
  k.box(0, -0.067, 0.181, 0.237, 0.153, 0.061, nylon, 0, 0, 0, 0.013);
  for (const i of [-1, 1]) {
    const x = i * 0.089,
      z = 0.211;
    k.box(x, -0.113, z, 0.071, 0.09, 0.04, edge, 0, 0.18 * i, 0, 0.007);
    k.box(x, -0.112, z + 0.005, 0.064, 0.08, 0.043, nylon, 0, 0.18 * i, 0, 0.007);
    k.box(x, -0.095, z + 0.024, 0.065, 0.041, 0.013, strap, 0, 0.18 * i, 0, 0.005);
    k.box(x, -0.109, z + 0.03, 0.012, 0.032, 0.007, edge, 0, 0.18 * i, 0, 0.002);
  }
  k.box(0, -0.113, 0.223, 0.097, 0.081, 0.044, edge, 0, 0, 0, 0.007);
  badge(k, 0, -0.11, 0.247, 1);
  // Second patch stays legible when the player follows the kitten.
  k.box(0, -0.065, -0.196, 0.237, 0.159, 0.056, edge, 0, 0, 0, 0.019);
  k.box(0, -0.064, -0.216, 0.218, 0.14, 0.032, nylon, 0, 0, 0, 0.014);
  for (let i = 0; i < 3; i++) k.box(0, -0.082 - i * 0.019, -0.232, 0.192, 0.01, 0.009, strap);
  badge(k, 0, -0.036, -0.234, -1);
  return k;
}

export function kittenGear() {
  const rig = new T.Group();
  const material = new T.MeshPhongMaterial({
    vertexColors: true,
    map: patina(),
    shininess: 15,
    specular: 0x343436,
  });
  const vest = carrier().mesh(material);
  const k = new Kit();
  rifle(k);
  const weapon = k.mesh(material);
  vest.castShadow = weapon.castShadow = false;
  // Keep the bolt on the far side of the visible paw.
  weapon.scale.set(-0.538, 0.538, 0.538);
  const muzzle = flash();
  muzzle.position.set(0, 0.04, -1.04);
  weapon.add(muzzle);
  rig.add(vest, weapon);
  return { rig, weapon, muzzle };
}
