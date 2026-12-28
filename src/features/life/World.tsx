import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Color, DataTexture, InstancedMesh, LinearFilter, Matrix4, Vector2 } from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { Lens } from "./camera";
import { depth, index, width } from "./model";
import type { Life } from "./session";
import { backdrop, crystal, crystalVertex, deck } from "./shaders";

export function Sky({ life }: { life: Life }) {
  const uniforms = useMemo(() => ({ time: { value: 0 }, aspect: { value: 1 }, azimuth: { value: 0 } }), []);
  useFrame(({ size }, delta) => {
    uniforms.time.value += delta;
    uniforms.aspect.value = size.width / size.height;
    uniforms.azimuth.value = life.view.angle;
  });
  return (
    <mesh frustumCulled={false} renderOrder={-100}>
      <planeGeometry args={[2, 2]} />
      <shaderMaterial
        depthTest={false}
        depthWrite={false}
        uniforms={uniforms}
        vertexShader="varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,1.,1.);}"
        fragmentShader={backdrop}
      />
    </mesh>
  );
}

export function Frame() {
  const layers = [
    [1.32, -1.16, 0.52, "#071016"],
    [1.37, -0.86, 0.09, "#4a918e"],
    [1.58, -0.54, 0.56, "#14282e"],
    [1.6, -0.23, 0.085, "#aa8561"],
    [1.48, -0.12, 0.18, "#213a41"],
  ] as const;
  return (
    <>
      {layers.map(([pad, y, h, color]) => (
        <mesh key={y} position={[0, y, 0]}>
          <boxGeometry args={[width + pad, h, depth + pad]} />
          <meshBasicMaterial fog={false} color={color} toneMapped={false} />
        </mesh>
      ))}
      {[0, 1, 2, 3].map((i) => {
        const side = i % 2 ? width : depth,
          span = i % 2 ? depth : width;
        return (
          <group key={i} rotation-y={(i * Math.PI) / 2}>
            <mesh position={[0, -0.076, side / 2 + 0.34]}>
              <boxGeometry args={[span + 1.3, 0.105, 0.15]} />
              <meshBasicMaterial fog={false} color="#73908d" toneMapped={false} />
            </mesh>
            {[-1, 1].map((dir) => (
              <group key={dir}>
                <mesh position={[dir * (span / 2 - 1.6), -0.018, side / 2 + 0.37]}>
                  <boxGeometry args={[3.8, 0.07, 0.5]} />
                  <meshBasicMaterial fog={false} color="#dab587" toneMapped={false} />
                </mesh>
                <mesh position={[dir * (span / 2 - 3), -0.55, side / 2 + 0.81]}>
                  <boxGeometry args={[5.8, 0.12, 0.04]} />
                  <meshBasicMaterial fog={false} color="#86ffe9" toneMapped={false} />
                </mesh>
              </group>
            ))}
          </group>
        );
      })}
    </>
  );
}

const total = width * depth;
export function Colony({ life, enabled }: { life: Life; enabled: boolean }) {
  const mesh = useRef<InstancedMesh>(null!);
  const state = useMemo(() => {
    const pixels = new Uint8Array(4 * total);
    const map = new DataTexture(pixels, width, depth);
    map.minFilter = map.magFilter = LinearFilter;
    const geometry = new RoundedBoxGeometry(0.9, 1, 0.9, 1, 0.075);
    return {
      pixels,
      map,
      geometry,
      drops: life.drops,
      uniforms: {
        age: { value: 1 },
        points: { value: Array.from({ length: 6 }, () => new Vector2(-100, -100)) },
        size: { value: new Vector2(width, depth) },
        map: { value: map },
      },
      matrix: new Matrix4(),
      color: new Color(),
      heights: new Float32Array(total),
      version: -1,
      cursor: life.cursor,
      animating: true,
    };
  }, [life]);
  useEffect(
    () => () => {
      state.map.dispose();
      state.geometry.dispose();
    },
    [state],
  );
  useFrame((_, dt) => {
    if (enabled) life.tick(dt);
    if (state.drops !== life.drops) {
      state.drops = life.drops;
      state.uniforms.age.value = life.drops.length ? 0 : 1;
      state.uniforms.points.value.forEach((v, i) => {
        const point = life.drops[i];
        if (point) v.set(point[0] + 0.5, point[1] + 0.5);
        else v.set(-100, -100);
      });
    } else state.uniforms.age.value = Math.min(1, state.uniforms.age.value + dt * 1.65);
    const { cells } = life.field;
    const { matrix, color, heights, pixels } = state;
    const changed = life.revision !== state.version;
    const hover = state.cursor !== life.cursor;
    if (changed || hover) {
      state.version = life.revision;
      state.cursor = life.cursor;
      for (let i = 0; i < total; i++) {
        const a = cells[i];
        pixels[4 * i] = Math.max(0, -a) * 31;
        pixels[4 * i + 1] = a > 1 ? 255 : 0;
        pixels[4 * i + 2] = a === 1 ? 255 : 0;
        pixels[4 * i + 3] = 0;
      }
      if (life.cursor) {
        const [cx, cz] = life.cursor;
        for (const [dx, dz] of life.stamp)
          pixels[4 * index(cx + dx, cz + dz) + 3] = life.tool === "erase" ? 255 : 128;
      }
      state.map.needsUpdate = true;
    }
    if (!changed && !state.animating && !hover) return;
    state.animating = false;
    const blend = 1 - Math.exp(-22 * Math.min(dt, 0.1));
    let count = 0;
    for (let i = 0; i < total; i++) {
      const age = cells[i];
      if (age <= 0 && !heights[i]) continue;
      const goal = age < 1 ? 0 : age === 1 ? 1.32 : 0.72 + Math.min(1.48, (age - 2) * 0.095);
      const h = Math.abs(heights[i] - goal) < 0.018 ? goal : heights[i] + (goal - heights[i]) * blend;
      heights[i] = h;
      if (goal !== h) state.animating = true;
      if (!h) continue;
      const x = i % width,
        z = Math.floor(i / width);
      const hot = age === 1,
        old = Math.min(1, Math.max(0, age - 3) / 12);
      if (hot) color.setRGB(1, 0.565, 0.16);
      else if (age <= 0) color.setRGB(0.055, 0.38, 0.37);
      else color.setRGB(0.07 + old * 0.28, 0.69 - old * 0.31, 0.59 + old * 0.22);
      if (pixels[4 * i + 3]) color.setRGB(1, life.tool === "erase" ? 0.11 : 0.75, 0.23);
      matrix.makeScale(1, h, 1).setPosition(x - width / 2 + 0.5, h / 2, z - depth / 2 + 0.5);
      mesh.current.setMatrixAt(count, matrix);
      mesh.current.setColorAt(count++, color);
    }
    mesh.current.count = count;
    mesh.current.instanceMatrix.needsUpdate = true;
    if (mesh.current.instanceColor) mesh.current.instanceColor.needsUpdate = true;
  });
  return (
    <>
      <mesh rotation-x={-Math.PI / 2}>
        <planeGeometry args={[width, depth]} />
        <shaderMaterial
          uniforms={state.uniforms}
          vertexShader={`
        varying vec2 v;
        void main(){v=vec2(uv.x,1.-uv.y);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
      `}
          fragmentShader={deck}
        />
      </mesh>
      <instancedMesh ref={mesh} args={[state.geometry, undefined, total]} frustumCulled={false}>
        <shaderMaterial vertexShader={crystalVertex} fragmentShader={crystal} />
      </instancedMesh>
    </>
  );
}

export default function World(props: { life: Life; enabled: boolean }) {
  return (
    <>
      <Lens {...props} />
      <Sky life={props.life} />
      <Frame />
      <Colony {...props} />
    </>
  );
}
