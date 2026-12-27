import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { useFrame } from "@react-three/fiber";
import { RigidBody, CylinderCollider, CuboidCollider } from "@react-three/rapier";
import { Group, MathUtils } from "three";
import { Walker, type WalkerProps } from "../scenes/Walker";
import { OrbitFinish } from "../avatar/OrbitFinish";
import { dispose, type XYZ } from "../academy/kit";
import { landscape, plots } from "./landscape";
import { conversationTree } from "./botany";
import type { Garden } from "./session";
import type { Plant } from "./forest";

function Tree({
  garden,
  plant,
  slot,
  selected,
}: {
  garden: Garden;
  plant?: Plant;
  slot: number;
  selected?: string;
}) {
  const tree = useMemo(() => conversationTree(plant?.doc, slot !== 0), [plant?.doc, slot]);
  const body = useRef<Group>(null),
    bud = useRef<Group>(null);
  const active = slot === 0,
    show = !!plant || active;
  const position = plots[slot];
  const last = tree.markers.find((m) => m.id === selected) ?? tree.markers.slice(-1)[0];
  const age = useRef(0);
  const reduced = useMemo(() => matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  useEffect(() => {
    age.current = 0;
    return () => dispose(tree.model);
  }, [tree]);
  useFrame(({ clock }, dt) => {
    age.current = reduced ? 1 : Math.min(1, age.current + dt * 0.84);
    const t = MathUtils.smoothstep(age.current, 0, 1);
    if (body.current) {
      body.current.scale.setScalar(show ? (active ? 1 : 0.73) * (0.8 + 0.2 * t) : 0.32);
      body.current.rotation.z = reduced ? 0 : Math.sin(clock.elapsedTime * 0.75 + slot) * 0.009;
    }
    if (bud.current) bud.current.scale.setScalar(reduced ? 1 : 1 + 0.16 * Math.sin(clock.elapsedTime * 2));
  });
  return (
    <group
      position={position}
      onClick={(e) => {
        if (e.delta >= 6) return;
        e.stopPropagation();
        const marker = e.intersections.find((hit) => hit.object.userData.exchange);
        if (active && marker) garden.inspect(marker.object.userData.exchange);
        else if (active) garden.open();
        else garden.select(plant?.key ?? "");
      }}
    >
      <group ref={body} position-y={0.18} rotation-y={active ? 0 : slot * 1.35}>
        <primitive object={tree.model} />
        {active &&
          tree.markers.map((m) => (
            <mesh
              key={m.id}
              position={m.pos}
              userData={{ exchange: m.id }}
              onClick={(e) => {
                if (e.delta < 6) {
                  e.stopPropagation();
                  garden.inspect(m.id);
                }
              }}
            >
              <sphereGeometry args={[0.185, 8, 6]} />
              <meshBasicMaterial transparent opacity={0} depthWrite={false} />
            </mesh>
          ))}
        {active && last && (
          <group ref={bud} position={last.pos}>
            <mesh>
              <sphereGeometry args={[0.171, 14, 10]} />
              <meshBasicMaterial color="#fff4ba" transparent opacity={0.45} depthWrite={false} />
            </mesh>
          </group>
        )}
      </group>
      <mesh position-y={0.69}>
        <cylinderGeometry args={[0.95, 1.53, 1.35, 12]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </group>
  );
}

export default function GardenWorld({ garden, ...walker }: WalkerProps & { garden: Garden }) {
  const { active, plants, thirdPerson, typing, open, selected } = useSyncExternalStore(
    garden.subscribe,
    garden.snapshot,
  );
  // Spread arrivals along the path. Keep the same spot when a profile resolves.
  const spawn = useMemo<XYZ>(() => {
    const index = Array.from(walker.nickname).reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 15, 0);
    return [((index % 5) - 2) * 1.12, 2, 7.15 + Math.floor(index / 5) * 0.84];
  }, []);
  const scene = useMemo(landscape, []);
  useEffect(() => () => dispose(scene), [scene]);
  const others = plants.filter((p) => p.key !== active);
  const motes = useRef<Group>(null);
  const reduced = useMemo(() => matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  const lights = useMemo(
    () =>
      new Float32Array(
        Array.from({ length: 60 }, (_, i) => [
          Math.sin(i * 37) * 10,
          1 + Math.sin(i * 4.7) * 0.8 + Math.cos(i) * 0.45,
          Math.sin(i * 3.2) * 9,
        ]).flat(),
      ),
    [],
  );
  useFrame(({ clock }) => {
    if (motes.current && !reduced) {
      motes.current.rotation.y = clock.elapsedTime * 0.032;
      motes.current.position.y = 0.26 * Math.sin(clock.elapsedTime * 0.48);
    }
  });
  return (
    <>
      <color attach="background" args={["#efe5c2"]} />
      <fog attach="fog" args={["#eee1bc", 10, 43]} />
      <hemisphereLight args={["#fffbe6", "#bcc5a0", 1.17]} />
      <directionalLight position={[-6, 7, -4]} intensity={2.2} color="#ffe1a3" />
      <directionalLight position={[3, 5, 7]} intensity={1.31} color="#fff1d2" />
      <primitive object={scene} />
      <group ref={motes}>
        <points>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[lights, 3]} />
          </bufferGeometry>
          <pointsMaterial color="#fff4ba" size={0.042} transparent depthWrite={false} opacity={0.88} />
        </points>
      </group>
      {plots.map((_, i) => (
        <Tree
          key={i}
          slot={i}
          plant={i ? others[i - 1] : garden.current}
          garden={garden}
          selected={selected}
        />
      ))}
      <RigidBody type="fixed" colliders={false}>
        <CylinderCollider position={[0, -0.44, 0]} args={[0.44, 13.43]} />
        {plots.map(([x, , z], i) => (
          <CylinderCollider key={i} position={[x, 1.6, z]} args={[1.6, 1.4]} />
        ))}
        {[-4, 4].map((x) => (
          <CuboidCollider key={x} position={[x, 0.25, 5.375]} args={[0.32, 0.25, 1.2]} />
        ))}
        {Array.from({ length: 36 }, (_, i) => {
          const a = (i * Math.PI) / 18;
          return (
            <CuboidCollider
              key={i}
              args={[1.24, 2.8, 0.15]}
              position={[13.27 * Math.sin(a), 2.8, 13.27 * Math.cos(a)]}
              rotation={[0, a, 0]}
            />
          );
        })}
      </RigidBody>
      <OrbitFinish.Provider value="#947a53">
        <Walker
          {...walker}
          spawn={spawn}
          heading={Math.atan2(spawn[0], spawn[2] + 1.7)}
          open={open}
          thirdPerson={thirdPerson}
          typing={typing}
          aim={3.24}
        />
      </OrbitFinish.Provider>
    </>
  );
}
