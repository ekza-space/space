import { useLayoutEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { CuboidCollider, RigidBody } from "@react-three/rapier";
import { Group, Plane, Raycaster, Vector2, Vector3 } from "three";
import { Walker, type WalkerProps } from "../scenes/Walker";
import { OrbitFinish } from "../avatar/OrbitFinish";
import { Sky, Colony, Frame } from "./World";
import { cellAt, cellSize, type Terrace } from "./shared";
import { width, depth } from "./model";

const halfX = (width * cellSize) / 2,
  halfZ = (depth * cellSize) / 2;
const rimX = halfX + 4.4,
  rimZ = halfZ + 4.4;

// The field is flush with the promenade. Crystals are light sculptures, not
// physics bodies: a birth beneath a visitor must never kick them off the pier.
function Platform() {
  return (
    <>
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[rimX, 0.2, rimZ]} position={[0, -0.2, 0]} />
        {[-1, 1].map((n) => (
          <group key={n}>
            <CuboidCollider args={[rimX, 3, 0.18]} position={[0, 3, n * rimZ]} />
            <CuboidCollider args={[0.18, 3, rimZ]} position={[n * rimX, 3, 0]} />
          </group>
        ))}
      </RigidBody>
      <mesh position={[0, -0.55, 0]}>
        <boxGeometry args={[rimX * 2, 1.08, rimZ * 2]} />
        <meshStandardMaterial color="#34444a" metalness={0.24} roughness={0.64} fog={false} />
      </mesh>
      {[0, 1, 2, 3].map((i) => {
        const side = i % 2 ? rimX : rimZ,
          span = i % 2 ? rimZ : rimX;
        return (
          <group key={i} rotation-y={(Math.PI / 2) * i}>
            <mesh position={[0, 0, side - 3.58]}>
              <boxGeometry args={[2 * (span - 3.55), 0.015, 0.043]} />
              <meshBasicMaterial color="#ba965c" fog={false} />
            </mesh>
            <mesh position={[0, 0.11, side]}>
              <boxGeometry args={[span * 2, 0.24, 0.48]} />
              <meshStandardMaterial color="#22303a" fog={false} />
            </mesh>
            <mesh position={[0, 0.24, side - 0.16]}>
              <boxGeometry args={[span * 2, 0.027, 0.05]} />
              <meshBasicMaterial color="#f0c283" fog={false} />
            </mesh>
            {[-0.88, -0.57, -0.25, 0.25, 0.57, 0.88].map((f) => (
              <group key={f} position={[f * span, 0, side]}>
                <mesh position={[0, 0.48, 0]}>
                  <boxGeometry args={[0.34, 0.96, 0.35]} />
                  <meshStandardMaterial color="#172832" fog={false} />
                </mesh>
                <mesh position={[0, 1.02, 0]}>
                  <boxGeometry args={[0.23, 0.25, 0.24]} />
                  <meshBasicMaterial color="#ffe7ad" fog={false} toneMapped={false} />
                </mesh>
                <mesh position={[0, 1.16, 0]}>
                  <boxGeometry args={[0.32, 0.055, 0.32]} />
                  <meshStandardMaterial color="#d19c62" fog={false} />
                </mesh>
              </group>
            ))}
          </group>
        );
      })}
    </>
  );
}

function Observatory() {
  const dial = useRef<Group>(null!);
  useFrame((_, dt) => {
    dial.current.rotation.y += dt * 0.1;
  });
  return (
    <group position={[0, 4.76, -rimZ - 1.6]}>
      <mesh>
        <torusGeometry args={[4.45, 0.115, 8, 96]} />
        <meshStandardMaterial color="#835c36" metalness={0.63} roughness={0.4} fog={false} />
      </mesh>
      <mesh>
        <torusGeometry args={[4.21, 0.029, 6, 96]} />
        <meshBasicMaterial color="#ffca7e" fog={false} />
      </mesh>
      <group ref={dial}>
        <mesh rotation-x={0.72}>
          <torusGeometry args={[3.97, 0.048, 8, 80]} />
          <meshBasicMaterial color="#b59468" fog={false} />
        </mesh>
        <mesh rotation-x={-0.86}>
          <torusGeometry args={[3.87, 0.05, 8, 80]} />
          <meshBasicMaterial color="#dbb57c" fog={false} />
        </mesh>
        <mesh position={[3.96, 0, 0]}>
          <sphereGeometry args={[0.23, 24, 16]} />
          <meshBasicMaterial color="#90fdeb" toneMapped={false} fog={false} />
        </mesh>
        <mesh rotation-z={0.4}>
          <icosahedronGeometry args={[1.47, 1]} />
          <meshBasicMaterial wireframe color="#ffdc99" fog={false} />
        </mesh>
        <mesh>
          <octahedronGeometry args={[0.64]} />
          <meshBasicMaterial color="#fff4cc" fog={false} toneMapped={false} />
        </mesh>
      </group>
      {[-1, 1].map((n) => (
        <group key={n} position={[n * 4.43, -2.59, 0]}>
          <mesh>
            <boxGeometry args={[0.6, 5.34, 0.75]} />
            <meshStandardMaterial color="#212e35" fog={false} />
          </mesh>
          <mesh position={[0, 0.09, 0.38]}>
            <boxGeometry args={[0.055, 4.4, 0.02]} />
            <meshBasicMaterial color="#ffd997" fog={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function TouchField({ life, enabled }: { life: Terrace; enabled: boolean }) {
  const gl = useThree((s) => s.gl);
  const get = useThree((s) => s.get);
  useLayoutEffect(() => {
    if (!enabled) return;
    const canvas = gl.domElement,
      ray = new Raycaster(),
      point = new Vector3(),
      plane = new Plane(new Vector3(0, 1, 0), -0.01);
    const pick = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      ray.setFromCamera(
        new Vector2(
          ((event.clientX - rect.left) * 2) / rect.width - 1,
          1 - ((event.clientY - rect.top) * 2) / rect.height,
        ),
        get().camera,
      );
      return ray.ray.intersectPlane(plane, point) ? cellAt(point.x, point.z) : null;
    };
    let start: Vector2 | null = null;
    const down = (e: PointerEvent) => {
      start = e.isPrimary && e.button === 0 ? new Vector2(e.clientX, e.clientY) : null;
    };
    const move = (e: PointerEvent) => {
      if (start && start.distanceTo(new Vector2(e.clientX, e.clientY)) > 6) start = null;
      life.cursor = e.buttons || e.pointerType === "touch" ? null : pick(e);
    };
    const up = (e: PointerEvent) => {
      const hit = start && e.isPrimary && start.distanceTo(new Vector2(e.clientX, e.clientY)) <= 6 && pick(e);
      if (hit) life.place(hit);
      start = null;
      life.cursor = null;
    };
    const clear = () => {
      start = null;
      life.cursor = null;
    };
    const controller = new AbortController();
    const opts = { signal: controller.signal };
    canvas.addEventListener("pointerdown", down, opts);
    canvas.addEventListener("pointermove", move, opts);
    canvas.addEventListener("pointerup", up, opts);
    canvas.addEventListener("pointerleave", clear, opts);
    canvas.addEventListener("pointercancel", clear, opts);
    return () => {
      controller.abort();
      clear();
    };
  }, [enabled, get, gl, life]);
  return null;
}

export default function TerraceWorld({ life, ...player }: WalkerProps & { life: Terrace }) {
  const spawn = useSyncExternalStore(life.subscribe, () => life.spawn);
  const typing = useSyncExternalStore(life.subscribe, () => life.typing);
  const position = useRef(spawn);
  const direction = useMemo(() => new Vector3(), []);
  const marker = useRef<Group>(null!);
  useFrame(({ camera }) => {
    camera.getWorldDirection(direction);
    const heading = Math.atan2(direction.x, -direction.z);
    // Offset the target to the right of the player so the avatar does not cover it.
    const x = Math.max(
      -halfX + 0.3,
      Math.min(halfX - 0.3, position.current[0] + Math.sin(heading) * 4.7 + Math.cos(heading) * 1.78),
    );
    const z = Math.max(
      -halfZ + 0.3,
      Math.min(halfZ - 0.3, position.current[2] - Math.cos(heading) * 4.7 + Math.sin(heading) * 1.78),
    );
    const target = cellAt(x, z)!;
    life.target = target;
    life.view.angle = heading + 0.39;
    marker.current.visible = life.ready && !life.cursor;
    marker.current.position.set(
      (target[0] + 0.5 - width / 2) * cellSize,
      0.037,
      (target[1] + 0.5 - depth / 2) * cellSize,
    );
  });
  return (
    <>
      <Sky life={life} />
      <hemisphereLight args={["#fff3df", "#a4d9ea", 1.58]} />
      <directionalLight color="#ffdfaa" intensity={2.25} position={[-6, 9, -12]} />
      <directionalLight color="#a6eaff" intensity={1.3} position={[6, 5, 8]} />
      <Platform />
      <Observatory />
      <group scale={cellSize} position={[0, 0.012, 0]}>
        <Frame />
        <Colony life={life} enabled={false} />
      </group>
      <group ref={marker}>
        <mesh rotation-x={-Math.PI / 2}>
          <ringGeometry args={[0.61, 0.69, 48]} />
          <meshBasicMaterial
            color="#ffdf98"
            toneMapped={false}
            fog={false}
            transparent
            opacity={0.88}
            depthWrite={false}
            depthTest={false}
          />
        </mesh>
      </group>
      <TouchField life={life} enabled={player.enabled && !typing} />
      <OrbitFinish.Provider value="#8ae6d5">
        <Walker
          key={spawn.join(",")}
          {...player}
          typing={typing}
          thirdPerson
          open={false}
          aim={1.62}
          cameraLift={2.42}
          cameraDistance={7.8}
          maxDistance={25}
          spawn={spawn}
          heading={Math.atan2(spawn[0], spawn[2])}
          onMovement={(pose) => {
            position.current = pose.position;
            player.onMovement(pose);
          }}
        />
      </OrbitFinish.Provider>
    </>
  );
}
