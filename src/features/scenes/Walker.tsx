import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import type { PlayerPose } from "../../engine/types";
import { Group, Vector3, PerspectiveCamera } from "three";
import type { OrbitControls as Controls } from "three-stdlib";
import {
  DEFAULT_AVATAR_BODY,
  DEFAULT_FALLBACK_BODY,
  playerBodyGroundDistance,
} from "../../engine/player/PlayerController";
import { Player } from "../../components/player";
import { type XYZ } from "../academy/kit";
export type WalkerProps = {
  avatar: string;
  nickname: string;
  enabled: boolean;
  strictAvatar: boolean;
  avatarHeightScale?: number;
  onMovement: (pose: PlayerPose) => void;
};
const defaultSpawn: XYZ = [0, 2, 7.1];
const target: XYZ = [0, 1.87, 7.1];
export function Walker({
  typing,
  thirdPerson,
  open,
  panelWidth,
  aim = 2.45,
  speed,
  shadowY = .032,
  cameraLift = 1.38,
  cameraDistance = 5.75,
  maxDistance = 9,
  spawn = defaultSpawn,
  heading = 0,
  avatar,
  nickname,
  enabled,
  strictAvatar,
  avatarHeightScale,
  onMovement,
}: WalkerProps & {
  typing: boolean;
  thirdPerson: boolean;
  open: boolean;
  panelWidth?: number;
  aim?: number;
  speed?: number;
  shadowY?: number;
  cameraLift?: number;
  cameraDistance?: number;
  maxDistance?: number;
  spawn?: XYZ;
  heading?: number;
}) {
  const eyeBase = playerBodyGroundDistance(avatar ? DEFAULT_AVATAR_BODY : DEFAULT_FALLBACK_BODY);
  const controls = useRef<Controls>(null),
    shadow = useRef<Group>(null);
  const get = useThree((s) => s.get),
    set = useThree((s) => s.set),
    aspect = useThree((s) => s.size.width / s.size.height);
  const camera = useMemo(() => {
    const view = new PerspectiveCamera(54, 1, 0.05, 185);
    view.position.set(target[0], target[1], target[2] + 1);
    return view;
  }, []);
  const follow = useMemo(() => new Vector3(...spawn), []);
  const reduce = useMemo(() => matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  const initialized = useRef(false);
  useLayoutEffect(() => {
    const old = get().camera;
    set({ camera });
    return () => set({ camera: old });
  }, [get, set, camera]);
  useLayoutEffect(() => {
    camera.aspect = aspect;
    camera.fov = aspect < 0.9 ? Math.max(58, Math.min(83, 34 / aspect)) : 48;
    camera.updateProjectionMatrix();
  }, [aspect, camera]);
  useLayoutEffect(() => {
    const c = controls.current;
    if (!c) return;
    const dir = camera.position.clone().sub(c.target);

    const yaw = initialized.current ? Math.atan2(dir.x, dir.z) : heading;
    initialized.current = true;
    const distance = thirdPerson ? cameraDistance : 0.065;
    camera.position
      .copy(c.target)
      .add(
        new Vector3(distance * Math.sin(yaw), thirdPerson ? cameraLift : -0.065 * 0.081, distance * Math.cos(yaw)),
      );
    c.update();
  }, [thirdPerson, camera, cameraLift, cameraDistance]);
  useFrame(({ size }, dt) => {
    const c = controls.current;
    if (!c) return;
    camera.position.sub(c.target);
    c.target.copy(follow);
    c.target.y = (thirdPerson ? aim : 1.88) + Math.max(0, follow.y - eyeBase);
    camera.position.add(c.target);
    if (shadow.current) shadow.current.position.set(follow.x, shadowY, follow.z);
    // Reframe the view without changing the walking direction when the reader opens.
    const sheet = size.width <= 700 && size.height >= 540;
    const sidebar = panelWidth
      ? Math.min(panelWidth, size.width * 0.48)
      : Math.min(size.width <= 920 ? 380 : 430, size.width);
    const inset = open && !sheet ? sidebar * 0.5 : 0;
    const lift = open && sheet ? Math.min(size.height * 0.34, 335) - size.height * 0.077 : 0;
    const current = camera.view?.offsetX ?? 0;
    const previousLift = camera.view?.offsetY ?? 0;
    if (
      Math.abs(inset - current) > 0.1 ||
      Math.abs(lift - previousLift) > 0.1 ||
      (camera.view?.enabled && (camera.view.width !== size.width || camera.view.height !== size.height))
    ) {
      const approach = (from: number, to: number) =>
        reduce || Math.abs(to - from) < 0.5 ? to : to + (from - to) * Math.exp(-dt * 10);
      camera.setViewOffset(
        size.width,
        size.height,
        approach(current, inset),
        approach(previousLift, lift),
        size.width,
        size.height,
      );
    } else if (camera.view?.enabled && !inset && !lift) camera.clearViewOffset();
  }, -1);
  const walking = enabled && !typing;
  return (
    <>
      <group ref={shadow} visible={thirdPerson}>
        <mesh rotation-x={-Math.PI / 2}>
          <circleGeometry args={[0.63, 28]} />
          <meshBasicMaterial color="#162039" transparent opacity={0.34} depthWrite={false} />
        </mesh>
      </group>
      <OrbitControls
        ref={controls}
        camera={camera}
        target={target}
        enabled={walking}
        enablePan={false}
        minDistance={thirdPerson ? 3.5 : 0.065}
        maxDistance={thirdPerson ? maxDistance : 0.065}
        enableZoom={thirdPerson}
        minPolarAngle={0.32}
        maxPolarAngle={thirdPerson ? 1.62 : 2.86}
      />
      <Player
        charName={nickname}
        nameScale={0.15}
        speed={speed}
        firstPerson={!thirdPerson}
        charPath={avatar}
        avatarHeightScale={avatarHeightScale}
        strictAvatar={strictAvatar}
        spawnPosition={spawn}
        controlsEnabled={walking}
        followTarget={follow}
        onMovement={onMovement}
        fallResetY={-4}
      />
    </>
  );
}
