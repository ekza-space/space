import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { useFrame } from "@react-three/fiber";
import { DoubleSide, Group, type Mesh } from "three";
import { easeOutBack } from "../../utils/sprout";
import { caps, full, need, patches, regrow, type ForestSession } from "./session";
import { mix, Paint, tau } from "./paint";
import { paintFragment, paintVertex } from "./light";
import { smooth } from "./valley";

function cluster(kind: number) {
  const b = new Paint();
  const color = parseInt(caps[kind].color.slice(1), 16);
  const low = [0xb11343, 0xe4510a, 0x5026c5, 0xe8680b][kind];
  const top = mix(color, 0xffffb3, 0.36);
  function fruit(x: number, z: number, s: number) {
    const w = s * (kind === 1 ? 0.67 : 0.8),
      h = s * (kind === 2 ? 1 : 0.76);
    b.shape(
      [
        [x, -0.25 * s, z, 0.29 * s, 0xbb6771],
        [x, 0.27 * s, z, 0.29 * s, 0xffebbc],
        [x + 0.08 * s, 0.58 * s, z, 0.17 * s, 0xfff7dd],
        [x, 0.9 * s, z, 0.25 * s, 0xe38f85],
        [x, 0.91 * s, z, w * 0.86, 0xffedb6],
      ],
      10,
      { light: 0.17 },
    );
    b.shape(
      [
        [x, 0.9 * s, z, w * 0.82, 0xffd699],
        [x, 0.99 * s, z, w, low],
        [x, s + h * 0.31, z, w * 0.94, color],
        [x, s + h * 0.76, z, w * 0.69, color],
        [x, s + h * 0.953, z, w * 0.35, top],
        [x, s + h, z, 0, top],
      ],
      14,
      { light: 0.125 },
    );
    for (let i = 0; i < 12; i++) {
      const a = (i * tau) / 12,
        r = i % 2 === 0 ? 0.88 : 0.52,
        v = i % 2 === 0 ? 0.105 : 0.14;
      b.blob(
        x + Math.cos(a) * w * r,
        s + h * Math.sqrt(1 - r * r),
        z + Math.sin(a) * w * r,
        v * s,
        v * s,
        v * s,
        0xffdebd,
        0xfffee4,
        6,
        0.03,
      );
    }
    if (kind === 3) {
      for (let i = 0; i < 7; i++) {
        const a = (i * tau) / 7;
        b.shape(
          [
            [x + 0.39 * s * Math.cos(a), s + h * 0.8, z + 0.39 * s * Math.sin(a), s * 0.24, 0xf98c10],
            [x + 0.47 * s * Math.cos(a), s + h * 1.54, z + 0.47 * s * Math.sin(a), 0, 0xfffcc4],
          ],
          5,
        );
      }
    }
  }
  fruit(0, 0, 1);
  fruit(-0.8, 0.29, 0.52);
  fruit(0.66, 0.42, 0.39);
  return b.geometry();
}

// The two luminous wings pivot together above a mature patch.
function butterfly() {
  const b = new Paint();
  for (const x of [-1, 1]) {
    const n = b.dot(0, 0, 0, 0xff7419);
    b.dot(0.28 * x, 0.21, 0, 0xfff7b5);
    b.dot(0.22 * x, 0.01, 0, 0xffdf49);
    b.dot(0.11 * x, -0.02, 0, 0xffb533);
    b.dot(0.16 * x, -0.14, 0, 0xffe546);
    b.dot(0.04 * x, -0.1, 0, 0xfff7a3);
    b.quad(n, n + 1, n + 2, n + 3);
    b.quad(n, n + 3, n + 4, n + 5);
  }
  return b.geometry();
}

type Uniforms = { time: { value: number } };

export function Mushrooms({ session, uniforms }: { session: ForestSession; uniforms: Uniforms }) {
  const view = useSyncExternalStore(session.subscribe, session.snapshot);
  const roots = useRef<(Group | null)[]>([]);
  const stars = useRef<(Mesh | null)[]>([]);
  const wings = useMemo(butterfly, []);
  const shapes = useMemo(() => caps.map((_, i) => cluster(i)), []);
  useEffect(
    () => () => {
      wings.dispose();
      for (const shape of shapes) shape.dispose();
    },
    [wings, shapes],
  );
  const burst = useRef<Group>(null);
  const ready = full(view);
  useFrame(({ clock, camera }) => {
    const time = clock.elapsedTime,
      now = Date.now();
    const last = view.last;
    for (const { id, kind } of patches) {
      const group = roots.current[id],
        star = stars.current[id];
      if (!group || !star) continue;
      const t = Math.max(0, now - view.picked[id]);
      const picked = view.picked[id] !== 0;
      const waiting = picked && t < regrow;
      const growth = waiting ? 0.14 + (0.4 * t) / regrow + 0.46 * easeOutBack(smooth(regrow - 900, regrow, t)) : 1;
      const done = kind === 3 ? !ready || view.won : view.basket[kind] === need;
      group.visible = kind !== 3 || !done;
      group.scale.setScalar(Math.max(0.001, growth) * (done ? 0.31 : kind === 3 ? 1.68 : 1));
      group.rotation.z = 0.042 * Math.sin(1.43 * time + id);
      star.visible = !done && !waiting;
      star.position.set(
        0.42 * Math.sin(time * 1.6 + id),
        2.3 + Math.sin(2.8 * time + id) * 0.18,
        0.17 * Math.cos(time + id),
      );
      star.scale.x = 0.6 + 0.38 * Math.sin(19 * time + id);
      star.quaternion.copy(camera.quaternion);
    }
    if (last && burst.current) {
      const age = (now - last.at) / 870;
      const p = patches[last.id];
      burst.current.visible = age >= 0 && age < 1;
      if (!burst.current.visible) return;
      burst.current.position.set(p.x, p.y + 0.46 + 2.55 * age, p.z);
      burst.current.rotation.y = age * 1.9;
      burst.current.children.forEach((spark, i) => {
        const a = (tau * i) / 13;
        spark.position.set(Math.cos(a) * age * 2, Math.sin(i * 73) * age, Math.sin(a) * age * 2);
        spark.scale.setScalar((1 - age) * 0.21);
      });
    }
  });
  return (
    <>
      {patches.map((p) => (
        <group
          key={p.id}
          ref={(el) => {
            roots.current[p.id] = el;
          }}
          position={[p.x, p.y, p.z]}
        >
          <mesh geometry={shapes[p.kind]}>
            <shaderMaterial
              side={DoubleSide}
              uniforms={uniforms}
              vertexShader={paintVertex}
              fragmentShader={paintFragment}
            />
          </mesh>
          <mesh
            ref={(el) => {
              stars.current[p.id] = el;
            }}
            geometry={wings}
          >
            <shaderMaterial
              side={DoubleSide}
              uniforms={uniforms}
              vertexShader={paintVertex}
              fragmentShader={paintFragment}
            />
          </mesh>
        </group>
      ))}
      <group ref={burst} visible={false}>
        {Array.from({ length: 13 }, (_, i) => (
          <mesh key={i}>
            <octahedronGeometry />
            <meshBasicMaterial
              color={i % 2 || !view.last ? "#fffba6" : caps[patches[view.last.id].kind].color}
              toneMapped={false}
            />
          </mesh>
        ))}
      </group>
    </>
  );
}
