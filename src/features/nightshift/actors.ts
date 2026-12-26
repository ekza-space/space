import * as T from "three";
import { Kit, half, haze, type V } from "./kit";
import { grenade, flash } from "./arsenal";
import type { Bot, Nightshift } from "./session";
import { nests } from "./layout";

const fabric = 0x3b454c,
  black = 0x171b20,
  pad = 0x555748,
  stripe = 0xe96421;
function uniform() {
  const k = new Kit();
  k.box(0, 1.174, 0, 0.52, 0.631, 0.316, fabric, 0, 0, 0, 0.083);
  k.box(0, 1.235, -0.1, 0.45, 0.412, 0.23, pad, 0, 0, 0, 0.04);
  k.box(0, 1.25, 0.15, 0.413, 0.417, 0.19, black, 0, 0, 0, 0.045);
  k.box(0, 1.336, 0.249, 0.39, 0.079, 0.014, stripe);
  k.box(0, 0.972, 0, 0.552, 0.127, 0.36, black, 0, 0, 0, 0.021);
  k.cylinder(0, 1.503, 0, 0.122, 0.18, black);
  k.sphere(0, 1.65, -0.079, 0.172, 0.198, 0.167, black);
  k.sphere(0, 1.747, -0.066, 0.208, 0.158, 0.192, fabric);
  k.box(0, 1.751, -0.112, 0.41, 0.079, 0.378, pad, 0, 0, 0, 0.024);
  k.box(0, 1.68, -0.205, 0.36, 0.102, 0.096, 0x211f1d, 0, 0, 0, 0.03);
  k.box(0, 1.687, -0.255, 0.286, 0.052, 0.022, 0xf28531);
  for (const i of [-1, 1]) {
    k.box(i * 0.189, 1.393, 0, 0.057, 0.21, 0.42, black, 0, 0, 0, 0.022);
    k.box(i * 0.192, 1.663, -0.043, 0.061, 0.156, 0.117, pad);
    k.sphere(i * 0.284, 1.373, 0, 0.127, 0.148, 0.152, fabric);
    const elbow: V = [i * 0.374, i > 0 ? 1.228 : 1.136, -0.175],
      wrist: V = [0.077, 1.344, i > 0 ? -0.31 : -0.54];
    k.bar([i * 0.28, 1.4, 0], elbow, 0.114, fabric, 0.092);
    k.bar([i * 0.31, 1.377, -0.058], [i * 0.34, 1.298, -0.098], 0.123, stripe);
    k.bar(elbow, wrist, 0.094, fabric, 0.071);
    k.sphere(...wrist, 0.077, 0.075, 0.088, black);
    for (let j = 0; j <= 1; j++)
      k.box(i * (0.051 + j * 0.106), 1.138, -0.23, 0.097, 0.179, 0.086, 0x36382e, 0, 0, 0, 0.012);
  }
  k.box(0.09, 1.424, -0.36, 0.117, 0.123, 0.635, black, 0, 0, 0, 0.015);
  k.cylinder(0.09, 1.427, -0.72, 0.033, 0.3, black, half);
  k.box(0.09, 1.317, -0.423, 0.079, 0.216, 0.099, black, -0.2);
  k.cylinder(0.09, 1.521, -0.336, 0.046, 0.19, black, half);
  return k.mesh();
}

function leg() {
  const k = new Kit();
  k.bar([0, 0, 0], [0, -0.43, -0.09], 0.142, fabric, 0.119);
  k.bar([0, -0.43, -0.09], [0, -0.82, 0.026], 0.108, fabric, 0.081);
  k.box(0, -0.45, -0.15, 0.205, 0.211, 0.124, pad, 0, 0, 0, 0.057);
  k.box(0, -0.829, -0.049, 0.21, 0.18, 0.353, black, 0, 0, 0, 0.038);
  k.cylinder(0, -0.709, 0, 0.105, 0.194, black);
  return k.mesh();
}

function guards() {
  const torso = uniform(),
    boot = leg(),
    light = flash();
  const shade = new T.Mesh(
    new T.CircleGeometry(0.48, 16),
    new T.MeshBasicMaterial({ transparent: true, opacity: 0.54, color: 0x11111a, depthWrite: false }),
  );
  shade.rotation.x = -half;
  shade.position.y = 0.012;
  const group = new T.Group();
  const units = nests.map(() => {
    const root = new T.Group(),
      person = new T.Group(),
      body = torso.clone(),
      legs = [boot.clone(), boot.clone()],
      flare = light.clone();
    body.material = torso.material.clone();
    for (const [i, l] of legs.entries()) l.position.set(i ? 0.156 : -0.156, 0.91, i ? 0.102 : -0.091);
    flare.position.set(0.09, 1.42, -0.87);
    person.add(body, ...legs, flare);
    person.traverse((o) => {
      o.castShadow = false;
    });
    root.add(person, shade.clone());
    group.add(root);
    return (bot?: Bot) => {
      if (!bot) {
        root.visible = false;
        return;
      }
      root.position.set(bot.x, bot.y - 1.64, bot.z);
      (body.material as T.MeshPhongMaterial).color.setHex(bot.friend ? 0x50ecff : 0xffffff);
      root.rotation.y = -bot.yaw;
      root.visible = bot.down < 1.35;
      person.rotation.x = Math.min(1, bot.down * 3.5) * half;
      person.position.y = bot.down
        ? 0.19 * Math.sin(person.rotation.x) - Math.max(0, bot.down - 0.77)
        : Math.abs(Math.sin(bot.stride)) * 0.047;
      (body.material as T.MeshPhongMaterial).emissive.setHex(bot.hurt > 0 ? 0x8f320c : bot.friend ? 0x00515a : 0);
      flare.visible = bot.flash > 0 && bot.health > 0;
      legs[0].rotation.x = bot.moving ? Math.sin(bot.stride) * 0.43 : 0;
      legs[1].rotation.x = -legs[0].rotation.x;
    };
  });
  torso.material.dispose();
  return { group, units };
}

export function actors() {
  const { group, units } = guards();
  const kit = new Kit();
  grenade(kit);
  const bomb = kit.mesh();
  bomb.castShadow = false;
  const projectiles = [bomb, ...Array.from({ length: 7 }, () => bomb.clone())];
  group.add(...projectiles);
  const geometry = new T.SphereGeometry(1, 8, 6);
  const glow = haze();
  const explosion = glow(0, 0, 0, 9, 9, 0);
  group.add(explosion);
  const sparks = new Kit();
  for (let i = 0; i < 29; i++) {
    const angle = i * 2.4,
      dx = Math.sin(angle),
      dz = Math.cos(angle),
      y = 0.25 + (i % 7) * 0.29;
    sparks.bar([dx * 0.7, y * 0.7, dz * 0.7], [dx, y, dz], 0.017, 0xffcd7e, 0.01, 4);
  }
  const debris = sparks.mesh(
    new T.MeshBasicMaterial({
      vertexColors: true,
      toneMapped: false,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  );
  debris.castShadow = false;
  group.add(debris);
  const pool = Array.from({ length: 24 }, () => {
    const m = new T.Mesh(
      geometry,
      new T.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false }),
    );
    group.add(m);
    return m;
  });
  const update = (s: Nightshift) => {
    units.forEach((apply, i) => apply(s.bots[i]));
    projectiles.forEach((m, i) => {
      const p = s.bombs[i];
      m.visible = !!p;
      if (p) {
        m.position.set(p.x, p.y, p.z);
        m.rotation.set(p.fuse * 8, p.fuse * 5, 0);
      }
    });
    explosion.visible = debris.visible = false;
    pool.forEach((m, i) => {
      const fx = s.effects[i];
      m.visible = !!fx;
      if (!fx) return;
      const { p, end, kind, life, ttl } = fx,
        t = life / ttl;
      m.position.set(p.x, p.y, p.z);
      m.material.color.setHex(kind === "support" ? 0x66ffdf : kind === "incoming" ? 0xff6832 : 0xffd07e);
      m.material.opacity = t;
      if (end) {
        m.lookAt(end.x, end.y, end.z);
        const length = Math.hypot(end.x - p.x, end.y - p.y, end.z - p.z);
        m.scale.set(0.013, 0.013, length * 0.48);
        m.translateZ(length * 0.5);
      } else if (kind === "blast") {
        debris.visible = explosion.visible = true;
        explosion.material.opacity = t;
        explosion.position.set(p.x, p.y + 0.8, p.z);
        debris.material.opacity = t;
        debris.position.set(p.x, p.y - 2 * (1 - t) ** 2, p.z);
        debris.scale.setScalar(4.6 * (1 - t) ** 0.65);
        m.material.color.setHex(t > 0.79 ? 0xffd19c : t > 0.51 ? 0xff712d : 0x443930);
        m.scale.setScalar(0.46 + 2.66 * (1 - t) ** 0.6);
        m.position.y += 1.37 * (1 - t);
      } else m.scale.setScalar(0.125 * t);
    });
  };
  return { group, update };
}
