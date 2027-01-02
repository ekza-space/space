import { useLayoutEffect, useMemo, useRef, type MutableRefObject } from "react";
import { useFrame } from "@react-three/fiber";
import { Shadow } from "@react-three/drei/core/Shadow.js";
import { Group, MathUtils } from "three";
import { animationStateForInput, normalizeAngle } from "../../engine/player/movement";
import { EMPTY_INPUT_FRAME } from "../../engine/types";
import { useHallAvatar } from "../portal-hall/useHallAvatar";
import { ids } from "./content";
import { SPAN } from "./Observatory";
import type { View } from "./World";
import { choreography, type Pose } from "./guideMotion";
import { GuideEffects, scanHeight, useReveal } from "./GuideEffects";

export function TourGuide({
  index,
  paused,
  walk: walking,
  progress,
  reduced,
  talking,
  onTalk,
  onKitten,
  ready,
  position,
}: Pick<
  View,
  "index" | "paused" | "walk" | "progress" | "reduced" | "talking" | "onTalk" | "onKitten" | "ready"
> & {
  position: MutableRefObject<number>;
}) {
  const { model, action, mixer, idle, head, light } = useHallAvatar("/avatars/defaults/orbit-kitten.glb");
  const orbit = useHallAvatar("/avatars/defaults/orbit.glb");
  const height = useReveal(model, orbit.model);
  const stop = ids[index];
  const pose = useRef<Pose | null>(null);
  const elapsed = useRef(0);
  const alreadyKitten = useRef(false);
  const portrait = useRef<boolean | null>(null);
  const cue = useRef(index);
  const rig = useMemo(() => {
    const bones = ["leftUpperArm", "rightUpperArm", "chest", "head"] as const;
    return bones.map((name) => {
      const bone = model.getObjectByName(name)!;
      return { bone, base: bone.quaternion.clone() };
    });
  }, [model]);
  const hand = useMemo(() => model.getObjectByName("leftHand")!, [model]);
  const walk = action("walk"),
    run = action("run"),
    orbitWalk = orbit.action("walk"),
    orbitRun = orbit.action("run");
  const body = useRef<Group>(null!);
  const last = useRef(position.current);
  const companion = useRef(position.current);
  const clock = useRef(0);
  const signaled = useRef(false);
  useLayoutEffect(() => {
    walk.setEffectiveWeight(0).play();
    run.setEffectiveWeight(0).play();
    orbitWalk.setEffectiveWeight(0).play();
    orbitRun.setEffectiveWeight(0).play();
    light(0.89);
  }, [orbitWalk, orbitRun, run, walk, light]);
  useFrame(({ camera }, d) => {
    const dt = progress < 0.78 || reduced ? 0 : Math.min(0.09, d);
    const t = (clock.current += dt);
    // Pace the visitor along the bridge, keeping the route clear on their right.
    const dest = walking
      ? MathUtils.clamp(camera.position.x + 2.74, 0.9, (ids.length - 1) * SPAN + 0.9)
      : position.current;
    const px = (companion.current =
      walking && !reduced ? MathUtils.damp(companion.current, dest, 8, dt) : dest);
    const dx = px - last.current;
    last.current = px;
    const speed = Math.abs(dx) / Math.max(dt, 0.00001);
    const state = animationStateForInput({
      ...EMPTY_INPUT_FRAME,
      right: dx > 0.001,
      left: dx < -0.001,
      sprint: speed > 2.2,
    });
    const arrived = !walking && Math.abs(px - index * SPAN) < 0.1;
    const moving = !arrived && state !== "idle" && !reduced;
    if (index !== cue.current || !arrived || progress < 1) {
      cue.current = index;
      elapsed.current = 0;
    }
    // Only Welcome resets the story. Walking back from Studio or opening
    // a dialog should never replay the change or swap rigs mid-scan.
    if (stop === "welcome") alreadyKitten.current = false;
    else if (stop !== "identity" || reduced || walking) alreadyKitten.current = true;
    const play = arrived && !paused && !reduced && progress === 1;
    if (play) elapsed.current += dt;
    const p = (pose.current =
      play || stop === "identity" ? choreography(stop, elapsed.current, alreadyKitten.current) : null);
    const scan = p?.scan ?? (stop === "welcome" ? 0 : 1);
    height.value = scan === 1 ? 10 : scanHeight(scan);
    model.visible = scan > 0;
    orbit.model.visible = scan < 1;
    if (portrait.current !== model.visible && (scan === 0 || scan === 1)) {
      portrait.current = model.visible;
      onKitten(model.visible);
    }
    const actor = body.current;
    actor.scale.setScalar(walking ? 0.56 : 1);
    const fromPad = Math.abs(px - Math.round(px / SPAN) * SPAN);
    const side = walking ? MathUtils.lerp(-1.05, -0.56, MathUtils.smoothstep(fromPad, 1, 1.96)) : 0;
    actor.position.set(px, p?.lift ?? 0, side);
    const yaw = moving
      ? (Math.sign(dx) * Math.PI) / 2
      : walking
        ? Math.atan2(camera.position.x - actor.position.x, camera.position.z - actor.position.z)
        : -0.18 + (p?.turn ?? 0);
    actor.rotation.y += normalizeAngle(yaw - actor.rotation.y) * (reduced ? 1 : 1 - Math.exp(-dt * 12));
    const fast = MathUtils.damp(run.weight, moving && state === "run" ? 1 : 0, 14, dt);
    const slow = MathUtils.damp(walk.weight, moving && state === "walk" ? 1 : 0, 14, dt);
    const runRate = MathUtils.clamp(speed / 4.5, 0.7, 1.9);
    const walkRate = MathUtils.clamp(speed / 1.55, 0.6, 1.35);
    walk.setEffectiveWeight(slow).setEffectiveTimeScale(walkRate);
    run.setEffectiveWeight(fast).setEffectiveTimeScale(runRate);
    idle.setEffectiveWeight(Math.max(0, 1 - slow - fast));
    if (orbit.model.visible) {
      orbitWalk.setEffectiveWeight(slow).setEffectiveTimeScale(walkRate);
      orbitRun.setEffectiveWeight(fast).setEffectiveTimeScale(runRate);
      orbit.idle.setEffectiveWeight(idle.weight);
      orbit.mixer.update(dt);
      orbit.model.rotation.x = p?.lean ?? 0;
    }
    if (!signaled.current) {
      signaled.current = true;
      ready();
    }
    if (!model.visible) return;
    // Restore the mixer's last output before applying new offsets. Three may
    // skip unchanged tracks, so simply adding euler angles would drift.
    for (const { bone, base } of rig) bone.quaternion.copy(base);
    mixer.update(dt);
    for (const joint of rig) joint.base.copy(joint.bone.quaternion);
    if (!moving && head && !reduced) {
      head.rotation.set(
        -0.07 + (talking ? 0.052 * Math.sin(7 * t) : (p?.nod ?? 0)),
        Math.sin(t * 0.88) * 0.07 + (p?.gaze ?? 0),
        Math.sin(t * 1.1) * 0.09 + (p?.tilt ?? 0),
        "YXZ"
      );
      if (p) {
        const [left, right, chest] = rig;
        left.bone.rotation.set(0, -p.reach, left.bone.rotation.z + p.left, "YXZ");
        right.bone.rotation.set(0, p.reach, right.bone.rotation.z - p.right, "YXZ");
        chest.bone.rotateX(p.lean);
      }
    }
  }, -1);
  return (
    <group ref={body}>
      <primitive object={orbit.model} scale={0.334} position-y={1.266} dispose={null} />
      {!reduced && stop !== "welcome" && stop !== "space" && (
        <GuideEffects key={stop} stop={stop} pose={pose} hand={hand} />
      )}
      <primitive object={model} scale={2.72} dispose={null} />
      <Shadow position-y={0.035} opacity={0.7} scale={[2.02, 1.47, 1]} colorStop={0.16} />
      <mesh
        position-y={1.3}
        visible={false}
        onClick={(event) => {
          if (event.delta < 6) {
            event.stopPropagation();
            onTalk();
          }
        }}
      >
        <capsuleGeometry args={[0.68, 1.18, 5, 8]} />
      </mesh>
    </group>
  );
}
