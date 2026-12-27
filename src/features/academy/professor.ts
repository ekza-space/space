import * as T from "three";
import { Kit, type XYZ, up, halo } from "./kit";

// Professor Mira. Local +Z points into the audience, left arm carries the chalk stylus.
const skin = "#e4946c",
  hair = "#452921",
  copper = "#793f30",
  jacket = "#34594d",
  teal = "#193d37",
  shirt = "#ffebca",
  gold = "#d8a656",
  shoe = "#352037";
function aim(obj: T.Object3D, a: T.Vector3, b: T.Vector3) {
  const delta = b.clone().sub(a);
  obj.position.copy(a).lerp(b, 0.5);
  obj.scale.y = delta.length();
  obj.quaternion.setFromUnitVectors(up, delta.normalize());
}
export function professor() {
  const root = new T.Group();
  root.position.set(-3.03, 0.022, -1.035);
  root.scale.setScalar(1.085);
  halo(root, [0, 0.008, 0], 1.18, 0.54, "#0c0b17", 0.85, true);
  for (const side of [-1, 1]) halo(root, [0.146 * side, 0.011, 0.04], 0.41, 0.51, "#0c0914", 0.98, true);
  const k = new Kit(),
    h = new Kit(),
    eyes = new Kit(),
    mouth = new Kit();
  for (const s of [-1, 1]) {
    k.ball([s * 0.146, 0.065, 0.044], [0.1, 0.079, 0.164], shoe, 1, 0, [0, s * 0.16, 0]);
    k.bar([s * 0.143, 0.08, 0], [s * 0.14, 0.38, 0], 0.084, "#2b2741", 0.068);
    k.cyl([s * 0.141, 0.166, 0], 0.081, 0.025, gold);
    h.ball([s * 0.245, 0.02, 0], [0.057, 0.083, 0.061], skin);
    h.ball([s * 0.267, -0.055, 0.035], [0.029, 0.041, 0.03], gold);
    h.ring([s * 0.113, 0.058, 0.232], 0.09, 0.011, "#632d25");
    h.ring([s * 0.113, 0.058, 0.237], 0.092, 0.007, gold);
    h.bar([s * 0.209, 0.061, 0.233], [s * 0.254, 0.069, 0.018], 0.009, hair);
    h.bar([s * 0.055, 0.159, 0.229], [s * 0.158, 0.177, 0.208], 0.014, hair, 0.012);
    eyes.ball([s * 0.107, 0.058, 0.227], [0.021, 0.034, 0.019], "#201729");
    eyes.ball([s * 0.103, 0.07, 0.244], [0.007, 0.008, 0.005], "#fff3cf");
    h.ball([s * 0.144, -0.02, 0.185], [0.047, 0.023, 0.02], "#d5674d");
  }
  k.cyl([0, 0.579, 0], 0.21, 0.604, "#2a353d", 0.298, 10);
  k.cyl([0, 0.29, 0], 0.296, 0.035, "#424e51", 0.298, 10);
  k.cyl([0, 0.828, 0], 0.199, 0.068, shoe, 0.22, 10);
  k.cyl([0, 1.043, 0], 0.247, 0.403, jacket, 0.2, 9);
  k.cyl([0, 0.765, 0], 0.2, 0.11, teal, 0.252, 10);
  k.cyl([0, 0.875, 0], 0.215, 0.041, "#95452e", 0.214, 10);
  k.box([0, 0.874, 0.213], [0.077, 0.046, 0.021], gold);
  k.cyl([0, 1.294, 0], 0.09, 0.174, skin);
  for (const s of [-1, 1]) k.box([s * 0.07, 1.186, 0.191], [0.127, 0.116, 0.044], shirt, [0.09, 0, s * 0.69]);
  k.cyl([0, 1.267, 0], 0.169, 0.087, "#e26932", 0.18);
  k.ball([0.073, 1.23, 0.206], [0.072, 0.065, 0.05], gold);
  k.bar([0.076, 1.217, 0.206], [0.144, 1.021, 0.213], 0.042, "#ee8930", 0.055);
  for (let i = 0; i < 3; i++) k.ball([0, 0.958 + i * 0.082, 0.22], [0.016, 0.016, 0.012], gold);
  k.ball([-0.259, 1.18, 0], [0.116, 0.13, 0.126], shirt);
  k.bar([-0.271, 1.171, 0.003], [-0.377, 0.884, 0.091], 0.066, shirt, 0.104);
  k.bar([-0.377, 0.9, 0.099], [-0.246, 0.947, 0.247], 0.06, skin, 0.074);
  k.ball([-0.22, 0.952, 0.25], [0.072, 0.077, 0.061], skin);
  k.box([-0.242, 1.003, 0.279], [0.23, 0.316, 0.044], "#47243a", [0.12, 0.25, -0.27]);
  k.box([-0.245, 1.003, 0.309], [0.221, 0.292, 0.018], "#bc683c", [0.12, 0.25, -0.27]);
  k.box([-0.254, 1.04, 0.329], [0.113, 0.026, 0.008], gold, [0.12, 0.25, -0.27]);
  k.ball([0.256, 1.178, 0], [0.119, 0.129, 0.114], shirt);
  root.add(k.finish());
  const head = h.group;
  head.position.set(0, 1.491, 0);
  h.ball([0, 0.049, 0], [0.267, 0.298, 0.241], skin, 2);
  h.ball([0, 0.022, 0.241], [0.031, 0.037, 0.039], "#d78558");
  h.bar([-0.031, 0.055, 0.235], [0.031, 0.055, 0.235], 0.009, gold);
  h.ball([0, 0.12, -0.065], [0.303, 0.314, 0.273], hair, 2);
  h.ball([0.022, 0.389, -0.129], [0.184, 0.18, 0.176], copper, 1);
  h.cyl([0, 0.323, -0.126], 0.169, 0.032, gold, 0.17);
  h.bar([-0.134, 0.273, -0.14], [0.219, 0.559, -0.115], 0.009, "#eeb362", 0.017);
  h.ball([0.212, 0.559, -0.115], [0.022, 0.022, 0.022], gold);
  h.ball([-0.12, 0.239, 0.151], [0.181, 0.097, 0.097], copper, 1, 0, [0, 0.15, 0.54]);
  h.ball([0.159, 0.246, 0.123], [0.145, 0.112, 0.096], "#713031", 1, 0, [0, 0, -0.7]);
  h.ball([-0.245, 0.09, 0.062], [0.059, 0.197, 0.09], "#79303a", 1);
  h.ball([0.249, 0.14, 0.062], [0.059, 0.14, 0.09], hair, 1);
  const eyesGroup = eyes.finish();
  const lips = mouth.group;
  eyesGroup.position.y = 0;
  mouth.ball([0, 0, 0], [0.046, 0.014, 0.01], "#762c30");
  lips.position.set(0, -0.076, 0.22);
  head.add(eyesGroup, mouth.finish());
  root.add(h.finish());
  const segments = [shirt, skin, gold, "#fcffce"].map((color, i) => {
    const mesh = new T.Mesh(
      new T.CylinderGeometry([0.069, 0.05, 0.017, 0.007][i], [0.095, 0.071, 0.022, 0.007][i], 1, 10),
      i === 3
        ? new T.MeshBasicMaterial({ color, toneMapped: false })
        : new T.MeshStandardMaterial({ color, flatShading: true }),
    );
    mesh.castShadow = i < 3;
    root.add(mesh);
    return mesh;
  });
  const hand = new T.Mesh(
    new T.IcosahedronGeometry(0.07, 1),
    new T.MeshStandardMaterial({ color: skin, flatShading: true }),
  );
  root.add(hand);
  const pen = new T.Group();
  halo(pen, [0, 0, 0], 0.174, 0.174, "#ffdd62", 0.86);
  root.add(pen);
  const a = new T.Vector3(0.257, 1.178, 0);
  function update(time: number, world: T.Vector3, drawing: boolean, speaking: boolean) {
    const t = time * 0.82;
    root.rotation.y = drawing ? 0.96 : 0.44 + 0.115 * Math.sin(t);
    const target = root.worldToLocal(world.clone());
    head.rotation.y = drawing ? 0.89 : Math.sin(t * 0.91) * 0.27 + 0.11;
    head.rotation.x = drawing ? -0.15 : 0.04 * Math.sin(t * 2.7);
    head.rotation.z = 0.057 * Math.cos(t);
    const blink = Math.abs(Math.sin(t * 1.17)) < 0.055;
    eyesGroup.scale.y = blink ? 0.117 : 1;
    eyesGroup.position.y = blink ? 0.051 : 0;
    lips.scale.y = speaking ? 1 + 0.64 * Math.sin(time * 10) : 0.53;
    const elbow = new T.Vector3(0.475, 1.025 + 0.027 * Math.sin(t * 2), 0.129);
    const palm = elbow.clone().lerp(target, 0.079);
    palm.sub(elbow);
    palm.y += 0.125;
    palm.setLength(0.289);
    palm.add(elbow);
    if (!drawing) palm.set(0.665, 0.91 + 0.069 * Math.sin(t * 1.32), 0.262);
    const tip = drawing
      ? target.clone().sub(palm).setLength(0.48).add(palm)
      : palm.clone().add(new T.Vector3(0.213, -0.421, 0.032));
    aim(segments[0], a, elbow);
    aim(segments[1], elbow, palm);
    aim(segments[2], palm, tip);
    aim(segments[3], tip, target);
    segments[3].visible = drawing;
    hand.position.copy(palm);
    pen.position.copy(tip);
  }
  return { root, update };
}
