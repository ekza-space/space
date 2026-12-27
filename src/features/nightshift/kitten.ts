import * as T from "three";
import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { canvas, disposeTree, half } from "./kit";
import { kittenGear } from "./kittenGear";
import { dist } from "./layout";
import type { Nightshift } from "./session";

function contact() {
  const map = canvas(128, 128, (c) => {
    const gradient = c.createRadialGradient(64, 64, 2, 64, 64, 64);
    gradient.addColorStop(0, "#09070ae6");
    gradient.addColorStop(0.54, "#0f0b13a3");
    gradient.addColorStop(1, "#08091100");
    c.fillStyle = gradient;
    c.fillRect(0, 0, 128, 128);
  });
  const mesh = new T.Mesh(
    new T.PlaneGeometry(0.98, 0.72),
    new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false }),
  );
  mesh.rotation.x = -half;
  mesh.position.y = 0.013;
  return mesh;
}

// Each shoulder chain starts horizontally. Bend the elbow in chest space,
// then express the forearm relative to that rotation to close the grip.
function arm(body: T.Object3D, side: "left" | "right", d: number) {
  const shoulder = body.getObjectByName(side + "Shoulder")!;
  const upper = body.getObjectByName(side + "UpperArm")!;
  const lower = body.getObjectByName(side + "LowerArm")!;
  const axis = new T.Vector3(d, 0, 0);
  const hand = body.getObjectByName(side + "Hand")!;
  // The cuffs end at the wrist. Bring the rounded paws around the stock.
  hand.position.x = d * 0.102;
  hand.scale.set(1.28, 1.06, 1.06);
  const upperQ = new T.Quaternion(),
    lowerQ = new T.Quaternion(),
    dir = new T.Vector3();
  return (aim: number) => {
    shoulder.rotation.set(0, -d * 0.61, -d * 0.26);
    const rise = d < 0 ? 0.17 : 0;
    upperQ.setFromUnitVectors(axis, dir.set(d * 0.58, -0.4 + rise, 0.84).normalize());
    upper.quaternion.copy(shoulder.quaternion).invert().multiply(upperQ);
    lowerQ.setFromUnitVectors(axis, dir.set(-d * 0.28, -0.225 + rise * 0.43, 1).normalize());
    lower.quaternion.copy(upperQ).invert().multiply(lowerQ);
    shoulder.rotation.y -= aim * 0.25;
  };
}

function portrait() {
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.05, 10);
  const key = new T.DirectionalLight(0xffe4bf, 2.26);
  key.position.set(3, 4, 4);

  const rim = new T.DirectionalLight(0xffcd8c, 4.0);
  rim.position.set(0.3, 1, -2);
  const fill = new T.DirectionalLight(0xe3e7ff, 1.05);
  fill.position.set(-3, 1, 2);
  scene.add(key, rim, fill, new T.HemisphereLight(0xfff6ec, 0xbfa9ce, 1.46));
  camera.position.set(0, 0.57, 4);
  camera.lookAt(0, 0, 0);
  function fit(aspect: number) {
    const tall = aspect <= 1;
    const span = tall ? Math.max(2.88, 1.31 / aspect) : Math.max(1.52, 1.87 / aspect);
    camera.left = -(tall ? 0.478 : 0.717) * span * aspect;
    camera.right = camera.left + span * aspect;
    camera.top = (tall ? 0.47 : 0.811) * span;
    camera.bottom = camera.top - span;
    camera.updateProjectionMatrix();
  }
  return { scene, camera, fit };
}

export function orbitKitten(asset: GLTF) {
  const stage = portrait(),
    field = new T.Group(),
    avatar = new T.Group();
  const body = clone(asset.scene);
  const gear = kittenGear(),
    shadow = contact();
  avatar.add(body, shadow);
  const chest = body.getObjectByName("chest")!,
    head = body.getObjectByName("head")!,
    hips = body.getObjectByName("hips")!;
  chest.add(gear.rig);
  const arms = [arm(body, "left", 1), arm(body, "right", -1)];
  const legs = ["left", "right"].map((part) => ({
    thigh: body.getObjectByName(part + "UpperLeg")!,
    shin: body.getObjectByName(part + "LowerLeg")!,
  }));
  // The original motion drives ears, eyelids, head, tongue and the greeting jump.
  // Keep the rifle gripped even at the apex.
  const mixer = new T.AnimationMixer(body);
  mixer.clipAction(asset.animations.find((clip) => clip.name.startsWith("Hop and Hello"))!).play();
  let time = 0,
    lastGreeting = 0,
    jumpStart = -4,
    celebrating = false;
  function update(s: Nightshift, dt: number, aspect: number) {
    const show = s.mode === "briefing" || s.mode === "won";
    if (s.mode !== "paused" && s.mode !== "lost") time += Math.min(0.1, dt);
    if (s.greetings !== lastGreeting || (!celebrating && s.mode === "won")) {
      jumpStart = time;
      lastGreeting = s.greetings;
    }
    celebrating = s.mode === "won";
    const k = s.kitten;
    const jumping = show && time - jumpStart < 1.47;
    const aim = show ? 0 : k.aiming;
    const greeting = show || s.elapsed < 0.85;
    const idle = 0.5 + 0.48 * Math.sin(time * 1.56);
    mixer.setTime(jumping ? 1.12 + time - jumpStart : idle);
    const anchor = show ? stage.scene : field;
    if (avatar.parent !== anchor) anchor.add(avatar);
    if (show) {
      stage.fit(aspect);
      avatar.position.set(0, 0, 0);
      avatar.rotation.y = -0.08 + Math.sin(time * 0.84) * 0.04;
      avatar.scale.setScalar(1);
    } else {
      avatar.position.set(k.x, 0, k.z);
      avatar.rotation.y = k.yaw - aim * 1.27;
      avatar.scale.setScalar(1.47);
    }
    avatar.visible = show || (!s.zoom && dist(s.p, k) > 0.82);
    const pace = show ? 0 : k.pace;
    if (!jumping) {
      hips.position.y = 0.259 + Math.abs(Math.sin(k.stride)) * 0.022 * pace;
      legs.forEach(({ thigh, shin }, i) => {
        const d = i ? -1 : 1;
        const step = pace * Math.sin(k.stride) * d;
        thigh.rotation.set(step * 0.71, 0, d * (0.314 - pace * 0.22));
        shin.rotation.set(-Math.max(0, step) * 0.56, 0, 0);
      });
      head.rotation.set(
        -0.09 - 0.045 * Math.sin(time * 2),
        aim * 1.16 + 0.1,
        (greeting ? 0.21 : 0.02) + 0.048 * Math.sin(time * 1.52),
        "YXZ",
      );
    }
    for (const pose of arms) pose(aim);
    const recoil = show ? 0 : k.flash / 0.14;
    gear.weapon.rotation.set(0, -half - aim * 0.3, -0.121 + aim * 0.121 + recoil * 0.11, "ZYX");
    gear.weapon.position.set(-0.071 - recoil * 0.023, 0.031, 0.214);
    gear.muzzle.visible = recoil > 0;
    shadow.material.opacity = jumping ? 0.53 : 0.93;
    return show;
  }
  function dispose() {
    mixer.stopAllAction();
    mixer.uncacheRoot(body);
    // GLTFLoader shares geometry and materials. Only the cloned skeleton and our props are private.
    const skeletons = new Set<T.Skeleton>();
    body.traverse((o) => {
      if (o instanceof T.SkinnedMesh) skeletons.add(o.skeleton);
    });
    skeletons.forEach((skeleton) => skeleton.dispose());
    disposeTree(shadow);
    disposeTree(gear.rig);
  }
  return { stage, field, update, dispose };
}
