import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { useFrame } from "@react-three/fiber";
import { RigidBody, CylinderCollider, CuboidCollider } from "@react-three/rapier";
import { Group, MathUtils, Vector3, Line } from "three";
import { Walker, type WalkerProps } from "../scenes/Walker";
import { OrbitFinish } from "../avatar/OrbitFinish";
import { dispose, type XYZ } from "../academy/kit";
import { nearestPlot, visibleGarden, type Plot } from "./layout";
import { styles } from "./styles";
import type { GardenStyle } from "./themes";
import type { Garden } from "./session";
import { treeHeight } from "./structure";
import { readingCursor, type Plant } from "./forest";

function Tree({
  garden,
  plant,
  slot,
  plot,
  style,
  active,
  selected,
}: {
  garden: Garden;
  plant?: Plant;
  slot: number;
  plot: Plot;
  style: GardenStyle;
  active: boolean;
  selected?: string;
}) {
  const count = plot.entry?.questions ?? plant?.doc.turns.length ?? 0;
  const doc = active || count < 24 ? plant?.doc : undefined;
  const tree = useMemo(() => styles[style].tree(doc, !active, count), [doc, active, style, count]);
  const body = useRef<Group>(null),
    bud = useRef<Group>(null);
  const show = !!plant || !!plot.entry || active;
  const position = plot.position;
  const last = tree.markers.find((m) => m.id === selected) ?? tree.markers[0];
  const age = useRef(0);
  const reduced = useMemo(() => matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  useEffect(() => {
    age.current = 0;
    return () => release(tree.model);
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
        else garden.enter(plot.key);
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
  const state = useSyncExternalStore(garden.subscribe, garden.snapshot);
  const { active, plants, thirdPerson, typing, open, selected, entries, publication, guestTree, style } =
    state;
  const theme = styles[style];
  const current = garden.current;
  const marker = useMemo(
    () => (current ? readingCursor(current, selected).turn.id : undefined),
    [current, selected],
  );
  const layout = useMemo(() => visibleGarden(state), [active, plants, entries, publication, guestTree]);
  // Never move the boundary inwards around someone already walking.
  const extent = useRef(layout.radius);
  const radius = (extent.current = Math.max(extent.current, layout.radius));
  const plots = layout.plots;
  const shape = plots.map((p) => p.position.join(",")).join(";");
  const scene = useMemo(
    () =>
      theme.ground(
        plots.map((p) => p.position),
        radius,
      ),
    [theme, shape, radius],
  );
  useEffect(() => () => release(scene), [scene]);
  // Spread arrivals along the path. Keep the same spot when a profile resolves.
  const spawn = useMemo<XYZ>(() => {
    const index = Array.from(walker.nickname).reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 15, 0);
    return [((index % 5) - 2) * 1.12, 2, 7.15 + Math.floor(index / 5) * 0.84];
  }, []);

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
      <color attach="background" args={[theme.sky]} />
      <fog attach="fog" args={[theme.fog, 14, radius + 28]} />
      <hemisphereLight args={["#fffbe6", "#bcc5a0", 1.17]} />
      <directionalLight position={[-6, 7, -4]} intensity={2.2} color="#ffe1a3" />
      <directionalLight position={[3, 5, 7]} intensity={1.31} color="#fff1d2" />
      <primitive object={scene} />
      <group ref={motes} visible={theme.motes}>
        <points>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[lights, 3]} />
          </bufferGeometry>
          <pointsMaterial color="#fff4ba" size={0.042} transparent depthWrite={false} opacity={0.88} />
        </points>
      </group>
      <Labels garden={garden} plots={plots} publication={publication} />
      {plots.map((plot, i) => {
        const chosen = plot.key === (publication ?? "home");
        return (
          <Tree
            key={plot.key}
            slot={i}
            plot={plot}
            style={style}
            active={chosen}
            plant={chosen && publication ? guestTree : plot.local}
            garden={garden}
            selected={chosen ? marker : undefined}
          />
        );
      })}
      <RigidBody type="fixed" colliders={false}>
        <CylinderCollider position={[0, -0.44, 0]} args={[0.44, radius + 0.3]} />
        {plots.map(({ position: [x, , z] }, i) => (
          <CylinderCollider key={i} position={[x, 1.6, z]} args={[1.6, 1.4]} />
        ))}
        {theme.benches.map((x) => (
          <CuboidCollider key={x} position={[x, 0.25, 5.375]} args={[0.32, 0.25, 1.2]} />
        ))}
        {Array.from({ length: 36 }, (_, i) => {
          const a = (i * Math.PI) / 18;
          return (
            <CuboidCollider
              key={i}
              args={[radius * 0.09 + 0.06, 2.8, 0.15]}
              position={[radius * Math.sin(a), 2.8, radius * Math.cos(a)]}
              rotation={[0, a, 0]}
            />
          );
        })}
      </RigidBody>
      <OrbitFinish.Provider value={theme.accent}>
        <Walker
          key={state.arrival?.revision ?? 0}
          {...walker}
          onMovement={(pose) => {
            garden.approach(nearestPlot(plots, pose.position)?.key);
            walker.onMovement(pose);
          }}
          panelWidth={560}
          spawn={state.arrival?.position ?? spawn}
          heading={state.arrival ? 0 : Math.atan2(spawn[0], spawn[2] + 1.7)}
          open={open}
          thirdPerson={thirdPerson}
          typing={typing}
          aim={3.24}
        />
      </OrbitFinish.Provider>
    </>
  );
}

function release(group: Group) {
  group.traverse((o) => {
    if (o instanceof Line) {
      o.geometry.dispose();
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) m.dispose();
    }
  });
  dispose(group);
}

// Project labels into the HUD, keeping nearer labels readable when trees overlap.
function Labels({ garden, plots, publication }: { garden: Garden; plots: Plot[]; publication?: string }) {
  const anchors = useMemo(
    () =>
      plots.map((plot) => {
        const active = plot.key === (publication ?? "home");
        const count = plot.entry?.questions ?? plot.local?.doc.turns.length ?? 0;
        const h = treeHeight(count) * (active ? 1 : 0.73);
        const [x, , z] = plot.position;
        return {
          key: plot.key,
          active,
          point: new Vector3(x, h + 1.15, z),
          screen: new Vector3(),
          distance: 0,
        };
      }),
    [plots, publication],
  );
  useFrame(({ camera, size }) => {
    const used: { x: number; y: number }[] = [];
    for (const a of anchors) a.distance = camera.position.distanceToSquared(a.point);
    anchors.sort((a, b) => Number(b.active) - Number(a.active) || a.distance - b.distance);
    for (const a of anchors) {
      const label = garden.labels.get(a.key);
      if (!label) continue;
      const p = a.screen.copy(a.point).project(camera);
      const cx = Math.round(((p.x + 1) * size.width) / 2);
      const projectedY = Math.round(((1 - p.y) * size.height) / 2);
      const phone = size.width <= 700;
      const half = phone ? 54 : 90;
      const x = Math.max(half + 4, Math.min(cx, size.width - half - 4));
      const { open, wide } = garden.snapshot();
      const top = open ? 66 : phone ? 184 : x < 412 || x > size.width - 300 ? 150 : 87;
      const y = a.active && projectedY > 30 ? Math.max(projectedY, top) : projectedY;
      const clipped =
        open &&
        (phone
          ? y > size.height * (wide ? 0 : 0.26) - 28
          : x + half > size.width - (wide ? Math.min(880, size.width) : Math.min(560, size.width * 0.48)));
      const hidden =
        a.distance > 34 ** 2 ||
        p.z < 0 ||
        p.z > 1 ||
        clipped ||
        cx < 0 ||
        cx > size.width ||
        y < top ||
        y > size.height - 45 ||
        used.some((b) => Math.abs(x - b.x) < 2 * half + 8 && Math.abs(y - b.y) < 60);
      label.hidden = hidden;
      if (hidden) continue;
      used.push({ x, y });
      label.style.transform = "translate3d(" + x + "px," + y + "px,0) translate(-50%,-50%)";
    }
  });
  return null;
}
