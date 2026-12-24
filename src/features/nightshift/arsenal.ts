import * as T from "three";
import { Kit, half, patina } from "./kit";
import type { Nightshift } from "./session";

const black = 0x12161c,
  steel = 0x333942,
  trim = 0x646767,
  rubber = 0x24272a,
  wood = 0x984325,
  walnut = 0x602613,
  olive = 0x535a41;

function sleeve(k: Kit) {
  // Gloved support hand and the near cuff.
  k.bar([-0.36, -0.44, 0.45], [-0.067, -0.153, -0.27], 0.123, 0x323836, 0.084, 10);
  k.bar([-0.19, -0.27, 0.036], [-0.045, -0.13, -0.3], 0.1, 0x414741, 0.08, 11);
  for (let i = 0; i < 5; i++) {
    const a = i * 0.035;
    k.bar(
      [-0.14 + a * 0.4, -0.206 + a * 0.4, -0.07 - a],
      [-0.13 + a * 0.4, -0.195 + a * 0.4, -0.086 - a],
      0.101 - i * 0.003,
      i % 2 ? 0x303535 : 0x464940,
    );
  }
  k.bar([-0.096, -0.167, -0.22], [-0.053, -0.113, -0.293], 0.088, black, 0.075);
  k.sphere(-0.035, -0.1, -0.32, 0.087, 0.066, 0.103, rubber);
  k.bar([-0.104, -0.081, -0.31], [-0.071, 0.012, -0.397], 0.033, rubber, 0.025);
  for (let i = 0; i < 4; i++) {
    const z = -0.38 + i * 0.041;
    k.box(0.04, -0.069, z, 0.054, 0.11, 0.038, black, -0.1, 0, -0.15, 0.014);
    k.box(0.061, -0.042, z, 0.021, 0.05, 0.031, steel, 0, 0, 0.1, 0.008);
  }
  k.sphere(0.012, -0.174, 0.126, 0.09, 0.099, 0.113, rubber);
  k.bar([0.044, -0.19, 0.14], [0.17, -0.42, 0.43], 0.084, 0x2c3234, 0.13);
}
function automatic(k: Kit) {
  k.box(0, -0.017, 0, 0.104, 0.128, 0.449, steel, 0, 0, 0, 0.013);
  k.cylinder(0, 0.037, -0.006, 0.052, 0.398, steel, half, 16);
  k.box(0, -0.084, 0.264, 0.11, 0.165, 0.36, walnut, 0.19, 0, 0, 0.026);
  k.box(0, 0.009, 0.185, 0.118, 0.124, 0.089, black, 0, 0, 0, 0.01);
  for (const z of [-0.199, -0.147, 0.121, 0.155]) k.cylinder(0, 0.035, z, 0.054, 0.007, black, half, 16);
  for (const i of [-1, 1]) {
    k.box(i * 0.053, -0.004, -0.062, 0.009, 0.044, 0.219, black);
    k.box(i * 0.053, -0.026, 0.056, 0.009, 0.012, 0.214, trim, 0.16);
    for (const z of [-0.181, -0.041, 0.019, 0.13])
      k.bar([i * 0.049, -0.035, z], [i * 0.059, -0.035, z], 0.011, trim);
    k.box(i * 0.027, 0.099, 0.081, 0.018, 0.043, 0.034, black);
  }
  k.box(-0.095, 0.006, -0.074, 0.105, 0.026, 0.031, steel, 0, 0.14, 0, 0.008);
  k.box(0, 0.081, 0.029, 0.077, 0.019, 0.145, black);
  for (let j = 0; j < 7; j++) k.box(0, 0.09, 0.015 - j * 0.013, 0.041, 0.003, 0.004, trim);
  for (let i = 0; i < 7; i++) {
    const a = i / 6;
    k.box(0, -0.087 - a * 0.247, -0.104 - 0.098 * a * a, 0.078, 0.057, 0.128, black, -a * 0.61, 0, 0, 0.008);
    for (let j = -1; j < 2; j++)
      k.box(
        -0.04,
        -0.087 - a * 0.247,
        -0.104 - 0.098 * a * a + j * 0.035,
        0.007,
        0.054,
        0.011,
        steel,
        -a * 0.61,
      );
  }
  k.cylinder(0, 0.005, -0.479, 0.023, 0.61, black, half);
  k.cylinder(0, 0.055, -0.38, 0.022, 0.37, steel, half);
  k.bar([0, 0.055, -0.55], [0, 0.01, -0.64], 0.023, steel);
  k.box(0, -0.034, -0.361, 0.114, 0.098, 0.279, wood, 0, 0, 0, 0.023);
  k.box(0, 0.042, -0.354, 0.098, 0.063, 0.238, wood, 0, 0, 0, 0.023);
  for (const i of [-1, 1]) {
    for (let j = 0; j < 5; j++)
      k.box(i * 0.049, 0.017, -0.267 - j * 0.043, 0.012, 0.025, 0.023, walnut, 0, 0, 0, 0.005);
    for (let j = 0; j < 3; j++)
      k.box(i * 0.057, -0.032 - j * 0.009, -0.353, 0.002, 0.002, 0.186, walnut, -0.04);
  }
  for (const z of [-0.51, -0.222]) {
    k.box(0, -0.009, z, 0.117, 0.145, 0.029, steel, 0, 0, 0, 0.012);
    k.box(0, 0.05, z, 0.076, 0.082, 0.031, black, 0, 0, 0, 0.009);
  }
  k.cylinder(0, 0.004, -0.798, 0.033, 0.105, steel, half);
  k.box(0, 0.046, -0.71, 0.032, 0.102, 0.042, black);
  k.ring(0, 0.115, -0.71, 0.034, 0.007, black);
  k.box(0, 0.096, -0.71, 0.007, 0.044, 0.015, black);
  k.box(0, 0.115, -0.7, 0.004, 0.006, 0.006, 0xffae33);
}

export function rifle(k: Kit) {
  k.box(0, -0.064, -0.097, 0.139, 0.159, 0.794, olive, 0, 0, 0, 0.024);
  k.box(0, -0.042, 0.273, 0.135, 0.136, 0.289, 0x353e37, 0, 0, 0, 0.024);
  k.box(0, -0.14, -0.117, 0.09, 0.211, 0.132, black, 0, 0, 0, 0.008);
  k.cylinder(0, 0.039, -0.319, 0.036, 1.27, steel, half);
  k.cylinder(0, 0.048, 0.018, 0.056, 0.435, black, half);
  k.cylinder(0, 0.049, 0.224, 0.047, 0.074, trim, half);
  k.cylinder(0, 0.04, -0.968, 0.05, 0.136, black, half);
  for (let j = 0; j < 3; j++) k.cylinder(0, 0.04, -0.928 - j * 0.034, 0.052, 0.012, trim, half);
  for (let j = 0; j < 7; j++) k.box(0, -0.033, -0.241 - j * 0.034, 0.142, 0.024, 0.018, black);
  k.bar([0.029, 0.056, 0.162], [0.166, 0.024, 0.193], 0.016, trim);
  k.sphere(0.168, 0.023, 0.195, 0.032, 0.032, 0.034, rubber);
  // Scope housing, rings and sapphire ocular.
  k.cylinder(0, 0.164, -0.07, 0.055, 0.483, steel, half, 24);
  k.cylinder(0, 0.164, -0.283, 0.09, 0.179, black, half, 24, 0.052);
  k.cylinder(0, 0.164, 0.146, 0.088, 0.17, black, half, 32);
  for (const z of [-0.38, -0.33, 0.108, 0.153, 0.189, 0.218, 0.241]) {
    k.cylinder(0, 0.164, z, 0.091, 0.014, rubber, half, 32);
    k.ring(0, 0.164, z, 0.087, 0.003, trim);
  }
  k.cylinder(0, 0.164, 0.248, 0.078, 0.003, 0x143a50, half, 32);
  k.ring(0, 0.164, 0.251, 0.067, 0.004, 0x24647b);
  k.sphere(-0.029, 0.199, 0.25, 0.026, 0.009, 0.002, 0x91abb5);
  for (const z of [-0.142, 0.026]) {
    k.box(0, 0.122, z, 0.109, 0.12, 0.042, steel, 0, 0, 0, 0.011);
    k.cylinder(0, 0.164, z, 0.068, 0.048, black, half, 20);
  }
  k.cylinder(0, 0.238, -0.062, 0.046, 0.073, steel, 0, 20);
  k.cylinder(0, 0.25, -0.062, 0.05, 0.024, rubber, 0, 24);
  k.bar([-0.052, 0.164, -0.062], [-0.105, 0.164, -0.062], 0.04, black, 0.04, 18);
  for (let j = 0; j < 21; j++)
    k.box(Math.cos(j * 0.3) * 0.05, 0.251, Math.sin(j * 0.3) * 0.05 - 0.062, 0.004, 0.018, 0.005, trim);
}

export function grenade(k: Kit) {
  k.sphere(0, 0, 0, 0.076, 0.09, 0.076, olive);
  for (let j = -2; j <= 2; j++) k.cylinder(0, j * 0.027, 0, 0.081 - j * j * 0.003, 0.021, 0x495443, 0, 12);
  k.cylinder(0, 0.059, 0, 0.066, 0.014, 0xefb620);
  k.box(0, 0.095, 0, 0.076, 0.044, 0.071, black);
  k.box(-0.045, 0.119, 0, 0.15, 0.018, 0.042, trim);
  k.box(-0.093, 0.036, 0, 0.023, 0.187, 0.04, trim, 0, 0, 0.18);
  k.ring(0.05, 0.094, 0.016, 0.042, 0.005, trim);
}
export function flash() {
  const g = new T.Group(),
    k = new Kit();
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4;
    k.bar([0, 0, 0], [Math.cos(a) * 0.13, Math.sin(a) * 0.13, -0.13 - i * 0.02], 0.043, 0xffbc3c, 0.001, 4);
  }
  const m = k.mesh(
    new T.MeshBasicMaterial({
      vertexColors: true,
      toneMapped: false,
      transparent: true,
      opacity: 0.9,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  );
  m.castShadow = false;
  g.add(m);
  return g;
}

// A depth-independent view model keeps the stock out of walls and the scope
// at a stable distance on portrait screens.
export function viewModel() {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(55, 1, 0.012, 6);
  const sun = new T.DirectionalLight(0xffc790, 4.1);
  sun.position.set(1, 1, -2);
  const fill = new T.DirectionalLight(0xafc9f8, 1.98);
  fill.position.set(-2, 1, 0.6);
  scene.add(fill, sun, new T.HemisphereLight(0xe2edff, 0xaf8971, 2.43));
  const material = new T.MeshPhongMaterial({
    vertexColors: true,
    map: patina(),
    specular: 0x35373a,
    shininess: 23,
  });
  const models = [automatic, rifle, grenade].map((build) => {
    const k = new Kit();
    build(k);
    if (build === grenade) {
      k.bar([0.21, -0.36, 0.2], [0.052, -0.072, 0.024], 0.085, 0x373d3a, 0.062);
      k.sphere(0.04, -0.052, 0.037, 0.076, 0.074, 0.052, rubber);
      for (let i = 0; i < 3; i++)
        k.box(-0.009, -0.011 - i * 0.026, 0.075, 0.102, 0.024, 0.032, rubber, 0, 0.18, 0, 0.011);
    } else sleeve(k);
    const model = k.mesh(material);
    scene.add(model);
    return model;
  });
  const flare = flash();
  scene.add(flare);
  const tip = new T.Vector3();
  const update = (s: Nightshift, aspect: number) => {
    if (camera.aspect !== aspect) {
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
    }
    const toss = s.throwing > 0.39;
    const active = toss ? 2 : s.active;
    const gun = models[active];
    for (const model of models) model.visible = gun === model;
    const cycle = Math.sin((Math.PI * s.reload) / s.weapon.reload),
      low = cycle + Math.sin((s.swap / 0.26) * Math.PI) + (!toss ? s.throwing * 2 : 0);
    const aim = s.aiming && !low;
    const bob = Math.sin(s.stride) * s.moving;
    const ratio = Math.min(1, aspect);
    gun.position.set(
      (aim ? 0 : 0.223 * ratio) + bob * 0.014 + cycle * 0.037,
      (aim ? -0.132 : toss ? -0.18 : active === 1 ? -0.274 : -0.217) -
        low * 0.139 +
        Math.abs(bob) * 0.009 +
        s.kick * 0.023,
      (active === 1 ? -0.735 : -0.66) + s.kick * 0.067 + (toss ? s.throwing - 0.66 : 0),
    );
    gun.rotation.set(
      0.026 + s.kick * 0.082 + low * 0.18 + (toss ? s.throwing : 0),
      aim ? 0 : 0.148 * ratio + cycle * 0.32,
      (aim ? 0 : -0.048) + cycle * 0.69 + bob * 0.024,
    );
    gun.scale.setScalar(Math.min(1, 0.75 + aspect * 0.28));
    flare.visible = s.flash > 0 && !toss;
    if (flare.visible) {
      flare.position.copy(gun.localToWorld(tip.set(0, s.active ? 0.04 : 0.005, s.active ? -1.05 : -0.85)));
      flare.rotation.z = s.flash * 120;
      flare.scale.setScalar(0.58 + s.flash * 8);
    }
  };
  return { scene, camera, update };
}
