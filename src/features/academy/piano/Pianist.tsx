import { useFrame, useLoader } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { useOrbitFinish } from "../../avatar/OrbitFinish";
import { DEFAULT_AVATARS, KITTEN_AVATAR, ORBIT_AVATAR } from "../../avatar/defaultAvatars";
import { KEY_BACK_Z, KEY_TOP_Y, PIANO_KEYS } from "./keyboard";
import type { KeyboardSource } from "./practice";

const V = T.Vector3;
const at = (x: number, y: number, z: number) => new V(x, y, z);
const lerp = T.MathUtils.lerp;
function bone(model: T.Object3D, name: string) {
  let node: T.Object3D | undefined;
  model.traverse((o) => {
    if (o instanceof T.Bone && o.name.endsWith(name)) node = o;
  });
  if (!node) throw Error("Missing joint " + name);
  return node;
}

// Orbit's limbs are independent deformation joints in Blender Z-up coordinates.
// Fit each one to a smooth path from shoulder to key, preserving the bind offset.
function orbit(model: T.Object3D) {
  const scale = 0.41;
  model.scale.setScalar(scale);
  const hips = bone(model, "Hips"),
    chest = bone(model, "Chest"),
    head = bone(model, "Head");
  const groups = ["Arm", "Leg"].flatMap((limb) =>
    [-1, 1].map((s) => {
      const nodes = model
        .getObjectByName("Root")!
        .children.filter((n) => n.name.includes(limb) && n.name.endsWith(s > 0 ? "L" : "R"));
      const rest = nodes.map((n) => n.position.clone());
      const tangents = rest.map((_, i) =>
        rest[Math.min(rest.length - 1, i + 1)]
          .clone()
          .sub(rest[Math.max(0, i - 1)])
          .normalize(),
      );
      return { nodes, rest, tangents, s, arm: limb === "Arm" };
    }),
  );
  return (seated: number, hands: T.Vector3[], t: number) => {
    const y = lerp(1.55, 1.14, seated),
      z = lerp(2.62, 3.04, seated);
    const lean = (hands[0].x + hands[1].x) * 0.125;
    model.position.set(lean, y + 0.5635 * scale, z);
    head.position.y = 0.12 + seated * 0.27 + 0.058 * Math.sin(t * 2.7);
    head.position.x = lean * 0.93;
    chest.position.y = 0.11 * seated;
    hips.position.y = 0;
    for (const { nodes, rest, tangents, s, arm } of groups) {
      const target = hands[s > 0 ? 1 : 0];
      const start = rest[0].clone();
      const path = arm
        ? [
            start,
            at(s * 1.04, 0.26, 0.81),
            at(s * 1.36, 0.98, 0.79),
            at(
              (target.x - lean) / scale,
              (z - target.z - 0.13) / scale,
              (target.y - y + 0.122) / scale - 0.5635,
            ),
          ]
        : [
            start,
            at(s * 0.79, 0.58, -1.16),
            at(s * 0.79, 1.45, -1.18),
            at(s * 0.78, 1.65, -2.62),
            at(s * 0.78, 1.87, -2.71),
          ];
      const curve = new T.CatmullRomCurve3(path);
      nodes.forEach((node, i) => {
        const u = i / (nodes.length - 1);
        node.position.copy(rest[i]).lerp(curve.getPoint(u), seated);
        node.quaternion
          .identity()
          .slerp(new T.Quaternion().setFromUnitVectors(tangents[i], curve.getTangent(u)), seated);
      });
    }
  };
}

// The kitten faces +Z, with short limbs and an X-out bind pose. Centre its
// hips on the same seat as Orbit and reach toward the keys with both paws.
function kitten(model: T.Object3D, atPiano: boolean) {
  const scale = 2.45;
  model.scale.setScalar(scale);
  model.rotation.y = Math.PI;
  const head = bone(model, "head");
  const spine = bone(model, "spine");
  const up = at(0, 1, 0);
  const across = at(1, 0, 0);
  const arms = ["left", "right"].map((side, i) => {
    const sign = i ? -1 : 1;
    return {
      thigh: bone(model, side + "UpperLeg"),
      shin: bone(model, side + "LowerLeg"),
      upper: bone(model, side + "UpperArm"),
      shoulder: bone(model, side + "Shoulder"),
      lower: bone(model, side + "LowerArm"),
      axis: at(sign, 0, 0),
      direction: new V(),
    };
  });
  return (seated: number, hands: T.Vector3[], t: number) => {
    const lean = T.MathUtils.clamp((hands[0].x + hands[1].x) * 0.18, -0.3, 0.3);
    const reach = atPiano ? seated : 0;
    model.position.set(lean, seated * (1.3 - 0.269 * scale), lerp(2.59, 3.04, seated));
    spine.rotation.x = reach * 0.28;
    head.rotation.set(0.1 - reach * 0.24 + 0.036 * Math.sin(t * 2.5), -lean, 0.044 * Math.sin(t * 1.6));
    arms.forEach(({ thigh, shin, shoulder, upper, lower, axis, direction }, i) => {
      thigh.rotation.x = -1.42 * seated;
      shin.rotation.x = 1.32 * seated;
      const key = hands[i];
      shoulder.rotation.y = -axis.x * reach * 0.77;
      direction.set(
        (lean - key.x - axis.x * 0.14 * scale) * seated,
        lerp(-0.65, key.y + 0.12 * reach - model.position.y - 0.472 * scale, seated),
        lerp(0.21, model.position.z - key.z, seated),
      );
      // Aim in the shoulder's local frame, undoing the forward lean first.
      direction.applyAxisAngle(across, -spine.rotation.x).applyAxisAngle(up, -shoulder.rotation.y);
      upper.quaternion.setFromUnitVectors(axis, direction.normalize());
      upper.scale.x = 1 + reach * 0.26;
      lower.rotation.y = -axis.x * 0.19;
    });
  };
}

function humanoid(model: T.Object3D) {
  const hips = bone(model, "Hips"),
    head = bone(model, "Head");
  const scale = 1.04 / Math.max(0.36, bone(model, "LeftArm").getWorldPosition(new V()).y - hips.position.y);
  model.scale.setScalar(scale);
  const arms = ["Left", "Right"].map((side, i) => {
    const thigh = bone(model, side + "UpLeg"),
      shin = bone(model, side + "Leg"),
      arm = bone(model, side + "Arm"),
      forearm = bone(model, side + "ForeArm"),
      hand = bone(model, side + "Hand");
    return { thigh, shin, arm, forearm, hand, s: i === 0 ? -1 : 1 };
  });
  return (seated: number, hands: T.Vector3[]) => {
    model.position.set(
      (hands[0].x + hands[1].x) * 0.15,
      lerp(0, 1.11 - hips.position.y * scale, seated),
      lerp(2.59, 3.06, seated),
    );
    head.rotation.x = -seated * 0.19;
    model.updateMatrixWorld(true);
    arms.forEach(({ thigh, shin, arm, forearm, hand, s }, i) => {
      thigh.rotation.x = seated * 1.43;
      shin.rotation.x = -seated * 1.36;
      const shoulder = model.worldToLocal(arm.getWorldPosition(new V())).multiplyScalar(scale);
      const target = hands[i]
        .clone()
        .sub(model.position)
        .add(at(0, 0.095, 0.34));
      const wrist = shoulder
        .clone()
        .add(at(s * 0.17, -0.87, -0.25))
        .lerp(target, seated);
      const aim = wrist.clone().sub(shoulder);
      const upper = forearm.position.length() * scale,
        lower = hand.position.length() * scale;
      const distance = T.MathUtils.clamp(aim.length(), Math.abs(upper - lower) + 0.01, upper + lower - 0.01);
      const along = (upper * upper - lower * lower + distance * distance) / (2 * distance);
      const dir = aim.normalize(),
        normal = at(s * 0.47, -1, 0.3);
      normal
        .addScaledVector(dir, -normal.dot(dir))
        .setLength(Math.sqrt(Math.max(0, upper * upper - along * along)));
      const elbow = dir.clone().multiplyScalar(along).add(normal);
      arm.quaternion.setFromUnitVectors(forearm.position.clone().normalize(), elbow.clone().normalize());
      const fore = new T.Quaternion().setFromUnitVectors(
        hand.position.clone().normalize(),
        dir.multiplyScalar(distance).sub(elbow).normalize(),
      );
      forearm.quaternion.copy(arm.quaternion).invert().multiply(fore);
      hand.quaternion
        .copy(fore)
        .invert()
        .multiply(new T.Quaternion().setFromUnitVectors(at(s, 0, 0), at(0, -0.18, -1).normalize()));
    });
  };
}
export function Pianist({
  avatar,
  piano,
  concert,
}: {
  avatar: string;
  piano?: KeyboardSource;
  concert?: boolean;
}) {
  // Never apply a rig-specific pose to an unrecognised skeleton or change a cached scene.
  const source = DEFAULT_AVATARS.find((a) => a.url === avatar) ?? ORBIT_AVATAR;
  const gltf = useLoader(GLTFLoader, source.url);
  const atPiano = !!piano;
  const actor = useMemo(() => {
    const model = clone(gltf.scene);
    model.traverse((o) => {
      if (o instanceof T.Mesh) {
        o.castShadow = true;
        o.frustumCulled = false;
      }
    });
    return {
      model,
      pose:
        source === ORBIT_AVATAR
          ? orbit(model)
          : source === KITTEN_AVATAR
            ? kitten(model, atPiano)
            : humanoid(model),
      start: -1,
      hands: [at(-0.46, 1.88, 1.97), at(0.37, 1.88, 1.97)],
    };
  }, [gltf, source, atPiano]);
  useOrbitFinish(actor.model, source.url, concert ? "#89765e" : undefined);
  useEffect(
    () => () =>
      actor.model.traverse((o) => {
        if (o instanceof T.SkinnedMesh) o.skeleton.dispose();
      }),
    [actor],
  );
  useFrame(({ clock }, dt) => {
    const active = piano?.snapshot().active ?? [],
      t = clock.elapsedTime;
    if (actor.start < 0) actor.start = t;
    const u =
      !piano || matchMedia("(prefers-reduced-motion: reduce)").matches
        ? 1
        : T.MathUtils.smoothstep(t - actor.start, 0, 1.24);
    actor.hands.forEach((hand, i) => {
      const notes = active.filter((n) => n.side === (i ? "right" : "left"));
      const last = notes[notes.length - 1],
        key = last && PIANO_KEYS[last.midi - 21];
      const dest = key
        ? at(key.x, KEY_TOP_Y + (key.white ? 0 : 0.048), KEY_BACK_Z + key.length * 0.77)
        : at(lerp(hand.x, i ? 0.39 : -0.46, Math.min(1, dt * 1.3)), 1.793, 2.025);
      hand.lerp(dest, 1 - Math.exp(-dt * (key ? 35 : 13)));
    });
    actor.pose(u, actor.hands, t);
  });
  return <primitive object={actor.model} dispose={null} />;
}
