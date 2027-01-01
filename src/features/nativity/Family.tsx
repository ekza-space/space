import { useEffect, useMemo } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import * as T from "three";
import { Kit, dispose, halo, seed, type XYZ } from "../academy/kit";
import type { Motion, Speaker, StageLight } from "./model";

const snow = "#f4faff", gold = "#ffc254", cream = "#fff3d4", timber = "#763e2f";
const sides = [-1, 1];
const halfTurn = Math.PI / 2;

function stable(k: Kit, mobile: boolean) {
  const rand = seed(1225);
  k.box([0, .08, 0], [4.64, .16, 2.5], timber);
  for (let i = -5; i <= 5; i++) {
    k.box([i * .414, .17, 0], [.4, .08, 2.49], i % 2 ? "#c0834a" : "#b6763b");
    const h = 3.19 - .17 * Math.abs(i);
    k.box([i * .385, .18 + h / 2, -1.03], [.373, h, .09], i % 2 ? "#81442f" : "#905133");
  }
  k.box([0, 2.4, .91], [4.54, .17, .19], timber);
  k.box([0, 2.4, -.92], [4.54, .17, .19], timber);
  for (const s of sides) {
    for (const z of [-.94, .94]) {
      k.box([s * 2.04, 1.31, z], [.2, 2.42, .2], "#905030");
      k.box([s * 1.76, 2.08, z], [.115, .94, .15], timber, [0, 0, -s * .78]);
      for (const y of [.34, 1.84, 2.4]) {
        k.box([s * 2.04, y, z], [.23, .065, .23], "#ac7134", undefined, 1);
      }
    }
    const slope: XYZ = [0, 0, -s * .43];
    k.box([s * 1.21, 2.91, 0], [2.72, .18, 2.52], "#572c2a", slope);
    k.box([s * 1.21, 3.04, 0], [2.72, .15, 2.55], snow, slope);
    k.box([s * 1.21, 2.91, 1.24], [2.72, .18, .092], "#af6035", slope);
    for (let i = 0; i < 10; i++) {
      const x = .12 + i * .246;
      k.ball([s * x, 3.57 - .46 * x, 1.205], [.204, .09 + .078 * rand(), .137], snow, 1, 0, slope);
    }
    for (let i = 0; i < 5; i++) {
      k.ball([2.22 * s, .135, i * .49 - .98], [.305, .12 + .14 * rand(), .43], snow);
    }

    // Burnished lanterns under the eaves.
    const x = s * 1.63;
    k.cyl([x, 2.245, .83], .015, .27, timber, .015, 5);
    k.cyl([x, 2.1, .83], .04, .125, gold, .146, 6, 1);
    k.cyl([x, 1.91, .83], .12, .257, "#fff1a8", .094, 6, 2);
    k.cyl([x, 1.762, .83], .125, .06, gold, .09, 6, 1);
    for (const dx of sides) {
      k.bar([x + dx * .076, 1.75, .9], [x + dx * .087, 2.05, .91], .01, "#6a3326", .01, 5);
    }
    halo(k.group, [x, 1.91, .98], 1.16, 1.16, "#ffaf44", .72);
  }
  // An eight-pointed Bethlehem star carved into the gable.
  const star = new T.Shape();
  for (let n = 0; n < 16; n++) {
    const a = n * Math.PI / 8;
    const r = n % 2 ? .112 : n % 4 ? .23 : .395;
    const x = r * Math.cos(a), y = r * Math.sin(a);
    if (!n) star.moveTo(x, y);
    else star.lineTo(x, y);
  }
  star.closePath();
  k.add(new T.ExtrudeGeometry(star, { depth: .07, bevelEnabled: false }), gold, [0, 2.99, 1.06], undefined, 2);
  k.ball([0, 2.99, 1.128], [.103, .103, .056], "#fffeef", 1, 2);
  halo(k.group, [0, 2.99, 1.2], 1.68, 1.68, "#ffc656", .65);
  for (let i = 0; i < (mobile ? 34 : 76); i++) {
    const x = rand() * 3.56 - 1.78, z = rand() * 1.8 - .74;
    k.box([x, .218, z], [.15 + rand() * .23, .014, .02], i % 2 ? "#e5a84e" : "#ffda85", [0, rand() * 3, 0]);
  }
}

// All features use the same local frame, so the lowered eyes follow the tilt of each head.
function face(k: Kit, center: XYZ, rotation: XYZ, role: "mary" | "joseph" | "child", detail: number) {
  const baby = role === "child", mary = role === "mary";
  const scale = baby ? .59 : 1;
  const skin = baby ? "#ffd0a1" : mary ? "#e9ab7c" : "#ca895c";
  const hair = mary ? "#402030" : "#5c2f27";
  const pose = new T.Euler(...rotation, "YXZ");
  const orientation = new T.Quaternion().setFromEuler(pose);
  const point = (x: number, y: number, z: number): XYZ =>
    new T.Vector3(x, y, z).multiplyScalar(scale).applyEuler(pose).add(new T.Vector3(...center)).toArray();
  function oval(pos: XYZ, size: XYZ, color: string, d = 1, turn = 0) {
    const [x, y, z] = size;
    const shape = new T.IcosahedronGeometry(scale, d).scale(x, y, z).rotateZ(turn);
    k.add(shape.applyQuaternion(orientation), color, point(...pos));
  }
  if (mary || baby) {
    oval([0, .018, -.116], [.388, .41, .361], baby ? cream : "#2869be", detail);
    oval([0, .02, -.027], [.348, .372, .302], cream, detail);
  } else {
    oval([0, 0, -.081], [.351, .364, .322], hair, detail);
    oval([0, -.155, .11], [.305, .271, .211], hair, detail);
  }
  oval([0, 0, .055], [.304, .313, .273], skin, detail);
  for (const s of sides) {
    if (!baby) oval([s * .145, .24, .167], [.173, .074, .089], hair, 1, -s * .43);
    oval([s * .172, -.061, .278], [.05, .023, .016], "#e48a72");
    const x = s * .113;
    for (const dir of sides) {
      k.bar(point(x, .008, .317), point(x + dir * .046, .028, .318 - s * dir * .021),
        .012 * scale, "#301c26", .01 * scale, 6);
    }
  }
  oval([0, -.032, .33], [.034, .034, .027], skin);
  if (!baby && !mary) {
    for (const s of sides) oval([s * .067, -.115, .315], [.089, .04, .041], hair, 1, -s * .26);
    oval([0, .289, -.023], [.374, .158, .353], "#e4a95c", detail);
    oval([0, .242, -.024], [.38, .077, .363], "#8f4731");
  } else {
    for (const s of sides) k.bar(point(0, -.118, .31), point(s * .046, -.099, .31), .009 * scale, "#a75043", .008 * scale, 6);
  }
}

// Keep the bind pose in stable coordinates for the lantern shader. Only
// the pivots move, without rebuilding the batches while the story plays.
function hinge(k: Kit, pivot: XYZ) {
  const group = new T.Group();
  group.position.set(...pivot);
  const object = k.finish();
  object.position.copy(group.position).negate();
  group.add(object);
  return group;
}

function parent(still: Kit, detail: number, role: "mary" | "joseph") {
  const mary = role === "mary", s = mary ? -1 : 1;
  const x = s * .94, shoulder = mary ? 1.13 : 1.39;
  const mantle = mary ? "#2368bb" : "#24746a";
  const robe = mary ? "#9e3042" : "#b05b34";
  const body = new Kit(), arms = new Kit(), head = new Kit();
  body.cyl([x, (.21 + shoulder) / 2, -.084], .264, shoulder - .21, robe, .49, 16);
  still.cyl([x, .256, -.084], .49, .063, gold, .498, 16, 1);
  body.ball([x + s * .082, shoulder - .172, -.174], [.407, .435, .332], mantle, detail);
  body.bar([x + s * .12, .225, -.241], [x, shoulder, -.235], .32, mantle, .475, 14);
  body.ball([x, shoulder + .048, -.026], [.334, .154, .325], mary ? cream : "#e4a95c", detail);
  for (const dir of sides) {
    const hand: XYZ = mary
      ? [-.68 + dir * .075, 1.023 + dir * .035, .334]
      : dir < 0 ? [.512, 1.092, .352] : [1.435, 1.193, .262];
    const elbow: XYZ = [x + dir * .324, shoulder - .254, .119];
    body.bar([x + dir * .175, shoulder, -.067], elbow, .136, mantle, .159);
    body.ball(elbow, [.136, .136, .136], mantle);
    // Mary folds her hands together. Joseph keeps one hand on the staff.
    const arm = mary || dir < 0 ? arms : body;
    arm.bar(elbow, hand, .116, mantle, .13);
    arm.ball(hand, [.09, mary ? .14 : .102, .093], mary ? "#e9ab7c" : "#ca895c", 1, 0, [0, 0, mary ? -.24 : .13]);
  }
  if (mary) {
    body.ball([-1.02, 1.259, -.194], [.407, .554, .329], mantle, detail);
    face(head, [-.796, 1.47, .027], [.38, .45, -.18], "mary", detail);
  } else {
    face(head, [.84, 1.754, -.02], [.359, -.39, .142], "joseph", detail);
    still.bar([1.37, .231, .346], [1.44, 1.81, .282], .034, "#75412c", .044);
    still.add(new T.TorusGeometry(.119, .034, 7, 14, Math.PI * 1.28), "#75412c", [1.321, 1.81, .282]);
    still.cyl([1.439, 1.421, .301], .043, .081, gold, .043, 8, 1);
  }
  const actor = body.finish();
  const neck = hinge(head, [x, shoulder + .1, -.026]);
  const hands = hinge(arms, [mary ? x : x - .324, shoulder - .254, .119]);
  actor.add(neck, hands);
  actor.userData.speaker = role;
  return { actor, neck, hands };
}

function manger(k: Kit) {
  for (const x of [-.404, .404]) {
    for (const sign of sides) k.bar([x, .212, .55 + sign * .27], [x, .618, .55 - sign * .266], .045, timber, .045, 6);
  }
  k.box([0, .516, .55], [1.04, .146, .48], "#91452a");
  for (const sign of sides) {
    k.box([0, .56, .55 + sign * .238], [1.101, .19, .052], "#ba6c36", [sign * .37, 0, 0]);
  }
  const rand = seed(1212);
  for (let i = 0; i < 43; i++) {
    const x = rand() - .5;
    k.box([x, .64, .54], [.029, .028, .56 + rand() * .145], i % 2 ? "#ffdf80" : "#e9a23c",
      [rand() * .24, rand() * .55 - .275, .22]);
  }
}

function infant(detail: number) {
  const k = new Kit();
  k.ball([.074, .769, .55], [.352, .157, .163], cream, detail, 0, [0, 0, -.172]);
  for (const x of [-.035, .074, .183]) {
    k.ball([x, .782 - x * .17, .569], [.074, .164, .164], "#fff9e8", 1, 0, [0, 0, -.535]);
  }
  k.ring([-.26, .972, .383], .285, .019, "#ffdd72", [0, 0, 0], 2);
  face(k, [-.26, .961, .56], [-.36, .12, .337], "child", detail);
  const child = hinge(k, [0, .68, .55]);
  child.userData.speaker = "child";
  return child;
}

function lamb(k: Kit) {
  k.ball([-1.549, .528, .66], [.351, .248, .224], snow);
  for (const s of sides) {
    for (const d of sides) {
      k.cyl([-1.548 + s * .177, .329, .655 + d * .086], .055, .212, "#ab7761", .048, 6);
    }
    k.ball([-1.365 + s * .147, .711, .889], [.128, .047, .064], "#d6a37b", 1, 0, [0, 0, -.28 * s]);
    k.ball([-1.577 + s * .102, .669, .7], [.154, .137, .183], cream);
  }
  k.ball([-1.366, .648, .901], [.165, .16, .168], "#f6d5aa");
  k.ball([-1.368, .77, .898], [.157, .088, .157], snow);
  for (const s of sides) k.ball([-1.366 + s * .067, .651, 1.046], [.018, .025, .02], "#241827");
  k.ball([-1.366, .586, 1.056], [.036, .021, .021], "#6d412e");
}

// Local lantern fill shared by all batches. Birth light reaches the walls
// and the parents without adding another point light to the entire hall.
function paint(scene: T.Group, cycle: StageLight, light: T.Uniform<number>) {
  scene.traverse(part => {
    if (part instanceof T.Sprite) part.raycast = () => {};
    if (!(part instanceof T.Mesh) || !(part.material instanceof T.MeshStandardMaterial)) return;
    part.material.onBeforeCompile = shader => {
      shader.uniforms.daylight = cycle.daylight;
      shader.uniforms.mangerLight = light;
      shader.vertexShader = "varying float warmth; uniform float mangerLight;\n" + shader.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vec3 lamp = vec3(abs(position.x),position.yz) - vec3(1.63,1.91,.83);
        vec3 child = position - vec3(-.26,.98,.56);
        warmth = .095 + mangerLight/(.85 + dot(child,child)) + .39/(.48 + dot(lamp,lamp));`,
      );
      shader.fragmentShader = "varying float warmth; uniform float daylight;\n" + shader.fragmentShader.replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * vec3(1.,.72,.42) * warmth * mix(1.5,.58,daylight);`,
      );
    };
  });
}

function makeFamily(cycle: StageLight, mobile: boolean) {
  const k = new Kit();
  const detail = mobile ? 2 : 3;
  stable(k, mobile);
  const mary = parent(k, detail, "mary");
  const joseph = parent(k, detail, "joseph");
  const child = infant(detail);
  manger(k);
  lamb(k);
  const scene = k.finish();
  scene.add(mary.actor, joseph.actor, child);
  const light = new T.Uniform(0);
  const lamps = scene.children.filter(part => part instanceof T.Sprite);
  halo(scene, [-.26, .98, .451], 1.76, 1.63, "#ffc052", .77);
  const aureole = scene.children[scene.children.length - 1] as T.Sprite;
  halo(scene, [0, .93, 1.12], 3.75, 2.8, "#fff3c1", 0);
  const dawn = scene.children[scene.children.length - 1] as T.Sprite;
  paint(scene, cycle, light);
  let speakingMary = 0, speakingJoseph = 0;

  function pose(motion: Motion, dt: number) {
    const { birth, active, reduced } = motion;
    const t = reduced ? 0 : motion.time;
    const rise = T.MathUtils.smoothstep(birth, .05, .5);
    const radiance = reduced ? 0 : rise * (1 - T.MathUtils.smoothstep(birth, .51, .97));
    const born = birth >= .5;
    child.visible = born;
    child.position.y = .68 + .009 * Math.sin(2.41 * t);
    child.rotation.z = .017 * Math.sin(1.64 * t);
    dawn.visible = radiance > 0;
    dawn.material.opacity = 1.6 * radiance;
    aureole.visible = born;
    aureole.material.opacity = .77 + .065 * Math.sin(1.37 * t);
    light.value = .18 + .54 * rise + 1.32 * radiance + (active === "child" && born ? .22 : 0);
    for (const lamp of lamps) {
      lamp.material.opacity = .66 + .057 * Math.sin(t * 3.7 + lamp.position.x) + .21 * radiance;
    }

    // Raise their faces toward a visitor during a reply and bow as the light settles.
    const blend = reduced ? 1 : 1 - Math.exp(-5 * dt);
    speakingMary += (Number(active === "mary") - speakingMary) * blend;
    speakingJoseph += (Number(active === "joseph") - speakingJoseph) * blend;
    mary.neck.rotation.set(
      .022 * Math.sin(t * 1.42) + .126 * radiance - speakingMary * (.297 + .038 * Math.sin(t * 4)),
      -.305 * speakingMary,
      .043 * Math.sin(t * .81)
    );
    mary.hands.rotation.x = -.07 * Math.sin(t * 1.42) - .32 * speakingMary - .25 * radiance;
    joseph.neck.rotation.set(
      .019 * Math.sin(t * 1.61) + .169 * radiance - speakingJoseph * (.255 + .055 * Math.sin(t * 3.2)),
      .36 * speakingJoseph,
      -.08 * speakingJoseph
    );
    joseph.hands.rotation.x = -.034 * Math.sin(t * 1.61) - speakingJoseph * (.52 + .18 * Math.sin(t * 2.5));
    joseph.hands.rotation.y = -.33 * speakingJoseph;
  }
  return { scene, pose };
}

type Props = {
  cycle: StageLight;
  mobile: boolean;
  motion: Motion;
  onSelect?: (who: Speaker) => void;
};

export function Family({ cycle, mobile, motion, onSelect }: Props) {
  const model = useMemo(() => makeFamily(cycle, mobile), [cycle, mobile]);
  useEffect(() => () => dispose(model.scene), [model]);
  useFrame((_, dt) => model.pose(motion, dt));
  function select(e: ThreeEvent<MouseEvent>) {
    if (!onSelect || e.delta > 5) return;
    for (let part: T.Object3D | null = e.object; part && part !== model.scene; part = part.parent) {
      if (!part.visible) return;
      const who = part.userData.speaker;
      if (who) {
        e.stopPropagation();
        onSelect(who);
        return;
      }
    }
  }
  return <primitive object={model.scene} dispose={null} onClick={onSelect ? select : undefined} />;
}
