import { useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from "react";
import { useFrame } from "@react-three/fiber";
import { CuboidCollider, CylinderCollider, RigidBody } from "@react-three/rapier";
import { BackSide, CanvasTexture, Color, Object3D, SRGBColorSpace, type InstancedMesh, type Mesh, type Vector3 } from "three";
import { deckCanvas, gardenRandom } from "./homeArt";

type Part = [color: string, x: number, y: number, z: number, width: number, height: number, depth: number, yaw?: number, tilt?: number];

function Batch({ parts, children }: { parts: Part[]; children: ReactNode }) {
  const mesh = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const batch = mesh.current!;
    const object = new Object3D(), tint = new Color();
    parts.forEach(([color, x, y, z, width, height, depth, yaw = 0, tilt = 0], i) => {
      object.position.set(x, y, z);
      object.scale.set(width, height, depth);
      object.rotation.set(0, yaw, tilt);
      object.updateMatrix();
      batch.setMatrixAt(i, object.matrix);
      batch.setColorAt(i, tint.set(color));
    });
    batch.instanceMatrix.needsUpdate = true;
    batch.instanceColor!.needsUpdate = true;
    batch.computeBoundingSphere();
  }, [parts]);
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, parts.length]}>
      {children}
      <meshLambertMaterial toneMapped={false} />
    </instancedMesh>
  );
}

function garden() {
  const random = gardenRandom();
  const timber: Part[] = [], foliage: Part[] = [], cones: Part[] = [], stone: Part[] = [];
  const ivory = "#ffefd2", oak = "#a96342", cedar = "#7c493b";
  const leaves = ["#287460", "#56a756", "#98c754", "#3b9762", "#acd85a"];
  const flowers = ["#ff674e", "#fff4b1", "#ff8fc6", "#fff8ec"];
  const pick = (palette: string[]) => palette[Math.floor(random() * palette.length)];

  // The wall and the terrace share the planet editor's footprint. Keep the centre
  // free, including the entire rectangle where users can put their furniture.
  timber.push(
    [ivory, 0, 3.9, -6.36, 11, 7.8, 0.42],
    [cedar, 0, 7.8, -6.27, 12.35, 0.32, 1.24],
    ["#e8a65d", 0, 7.99, -6.27, 12.52, 0.1, 1.3],
    [cedar, 0, 1.07, -6.2, 11.6, 0.15, 0.86],
    [oak, 0, 0.51, -6.25, 10.6, 0.98, 0.47],
  );
  for (let i = -21; i <= 21; i++) timber.push(["#da935e", i * 0.24, 0.5, -5.99, 0.16, 1, 0.08]);
  for (const sign of [-1, 1]) {
    const x = 5.45 * sign;
    timber.push([oak, x, 3.95, -6.19, 0.36, 7.9, 0.7], [ivory, x, 0.69, -6.19, 0.58, 1.38, 0.92]);
    for (let j = 1; j <= 5; j++) {
      const height = 7.57 - j * 0.32;
      timber.push([oak, x + sign * j * 0.38, height / 2, -6.5, 0.17, height, 0.32]);
    }
    // A pergola with trailing vines.
    for (let j = 0; j < 5; j++) {
      const px = x + (j - 2) * 0.52;
      timber.push([oak, px, 8.19, -6.34, 0.23, 0.32, 2.8]);
      for (let k = 0; k < 5; k++) {
        foliage.push([pick(leaves), px, 8.55 - random() * 0.23, -5.2 - random() * 1.8, 0.58, 0.42, 0.49]);
      }
    }
    for (let j = 0; j < 4; j++) {
      const count = 4 + Math.floor(random() * 7);
      for (let k = 0; k < count; k++) {
        foliage.push([pick(leaves), x + sign * j * 0.3 + random() * 0.16, 8.36 - k * 0.19, -4.96, 0.17, 0.24, 0.15]);
      }
    }
    const lantern = x + sign * 0.94;
    timber.push(
      [cedar, lantern, 6.37, -5.08, 0.04, 3.76, 0.04],
      [cedar, lantern, 4.65, -5.08, 0.49, 0.12, 0.49],
      ["#ffe792", lantern, 4.29, -5.08, 0.43, 0.65, 0.43],
      [cedar, lantern, 3.92, -5.08, 0.54, 0.1, 0.54],
      [ivory, 7.41 * sign, 0.47, -6.35, 3.46, 0.94, 1.75],
      ["#c1714f", 7.41 * sign, 0.92, -6.35, 3.54, 0.17, 1.82],
    );
    for (let j = 0; j < 22; j++) {
      const px = (6 + random() * 3) * sign, pz = -5.75 - random() * 1.1;
      const py = 1.1 + random() * 0.34;
      foliage.push([pick(leaves), px, py, pz, 0.64, 0.53, 0.62]);
      foliage.push([pick(flowers), px, py + 0.45, pz + 0.28, 0.15, 0.13, 0.16]);
    }
    const tx = 9.65 * sign;
    timber.push([cedar, tx, 2.75, -5.49, 0.66, 6, 0.68, 0, -0.07 * sign]);
    for (let j = -1; j <= 1; j++) {
      timber.push([cedar, tx + j * 0.84, 4.5, -5.49, 0.36, 3.3, 0.38, 0, -0.67 * j]);
      for (let k = 0; k < 6; k++) {
        const height = random() * 2.05;
        foliage.push([leaves[Math.floor(height * 2)], tx + j * 1.8 + random() - 0.5,
          5.69 + height - j * j * 0.5, -6.35 + random() * 2.1, 1.98, 1.56, 1.93, random() * Math.PI]);
      }
    }
  }

  for (let i = 0; i < 80; i++) {
    const a = i * Math.PI / 40;
    const x = Math.sin(a), z = Math.cos(a);
    timber.push([oak, 11.83 * x, 0.16, 11.83 * z, 0.95, 0.32, 0.27, a]);
    if (i % 4 === 0) {
      timber.push([ivory, 11.83 * x, 0.33, 11.83 * z, 0.45, 0.66, 0.46, a]);
      timber.push(["#ffd57d", 11.83 * x, 0.73, 11.83 * z, 0.36, 0.16, 0.38, a]);
    }
    const h = random() * 0.47;
    foliage.push([pick(leaves), x * 12.21, h - 0.2, z * 12.21, 0.93, 0.55, 0.83, a]);
    foliage.push([pick(flowers), x * 12.21, h + 0.28, z * 12.21, 0.13, 0.13, 0.13]);
  }
  // Fragmented grassy islands, each with a small white villa among cypresses.
  for (let i = 0; i < 10; i++) {
    const angle = (i + 0.5) * Math.PI / 5;
    const d = 41 + random() * 23, r = 4.3 + random() * 3.8;
    const x = Math.sin(angle) * d, y = 1.6 - random() * 8, z = -Math.cos(angle) * d;
    stone.push(["#9da9b7", x, y - 2.9, z, r, 4.7, r], ["#9cc868", x, y, z, r * 1.04, 1.62, r]);
    cones.push(["#778fa8", x, y - 5, z, r * 0.75, 12, r * 0.74, 0, Math.PI]);
    const yaw = Math.PI - angle;
    timber.push([ivory, x, y + 2.71, z, 3.6, 3.2, 3.6, yaw]);
    for (const offset of [-1.12, 0, 1.12]) {
      const px = x + Math.sin(yaw) * 1.82 + offset * Math.cos(yaw);
      const pz = z + Math.cos(yaw) * 1.82 - offset * Math.sin(yaw);
      timber.push(["#4a697e", px, y + (offset ? 3.04 : 2.35), pz, offset ? 0.57 : 0.78, offset ? 0.87 : 2.12, 0.16, yaw]);
    }
    cones.push(["#ee8461", x, y + 5.29, z, 3.2, 2.48, 3.2]);
    for (let n = 0; n < 8; n++) {
      const b = n * Math.PI / 4, h = 2.5 + 2 * random();
      const px = x + r * Math.cos(b) * 0.71, pz = z + r * Math.sin(b) * 0.71;
      foliage.push([pick(leaves), px, y + h * 0.6, pz, 0.86, h * 0.65, 0.83]);
      stone.push(["#acb8bb", px, y - 2.7, pz, 2.16, h, 2.16]);
    }
  }
  const clouds: Part[] = [];
  for (let i = 0; i < 25; i++) {
    const angle = i * Math.PI * 2 / 25, y = i % 2 ? -14 - random() * 8 : 12 + random() * 7;
    for (let j = -2; j <= 2; j++) {
      clouds.push(["#fffbf6", Math.sin(angle) * 70 + j * 5, y, Math.cos(angle) * 70,
        9, 2 + random() * 5, 6, random()]);
    }
  }
  return { timber, foliage, stone, cones, clouds };
}

function Footprint({ follow }: { follow: Vector3 }) {
  const shadow = useRef<Mesh>(null);
  useFrame(() => {
    const { x, z } = follow;
    shadow.current!.position.set(x, 0.03, z);
    shadow.current!.visible = x * x + z * z < 11.86 ** 2;
  });
  return (
    <mesh ref={shadow} rotation-x={-Math.PI / 2}>
      <planeGeometry args={[1.96, 1.52]} />
      <shaderMaterial
        transparent
        depthWrite={false}
        vertexShader="varying vec2 p;void main(){p=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}"
        fragmentShader="varying vec2 p;void main(){gl_FragColor=vec4(.13,.06,.13,.48*(1.-smoothstep(.06,.5,length(p))));}"
      />
    </mesh>
  );
}

export default function HomeIsland({ follow, editing }: { follow: Vector3; editing: boolean }) {
  const parts = useMemo(garden, []);
  const deck = useMemo(() => {
    const map = new CanvasTexture(deckCanvas());
    map.colorSpace = SRGBColorSpace;
    map.anisotropy = 4;
    return map;
  }, []);
  useEffect(() => () => deck.dispose(), [deck]);
  return (
    <>
      <mesh renderOrder={-1}>
        <sphereGeometry args={[103, 32, 24]} />
        <shaderMaterial
          side={BackSide}
          depthWrite={false}
          vertexShader="varying vec3 dir;void main(){dir=position-cameraPosition;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}"
          fragmentShader="varying vec3 dir;void main(){
            vec3 p=normalize(dir);
            vec3 sky=mix(vec3(.96,.98,.98),vec3(.21,.65,.96),smoothstep(-.3,.33,p.y));
            sky=mix(sky,vec3(.58,.8,.96),smoothstep(.2,.82,-p.y));
            float sun=distance(p,normalize(vec3(-.69,.16,-1.)));
            sky+=vec3(.48,.27,.12)*exp(-sun*4.)+.36*(1.-smoothstep(.064,.068,sun));
            gl_FragColor=vec4(sky,1.);
          }"
        />
      </mesh>
      <hemisphereLight args={["#fffef3", "#ccd9ff", 1.87]} />
      <directionalLight position={[-7, 11, 6]} intensity={1.96} color="#fff4dd" />
      <RigidBody type="fixed" colliders={false}>
        <CylinderCollider args={[0.35, 12]} position={[0, -0.35, 0]} />
        <CuboidCollider args={[5.45, 4, 0.25]} position={[0, 4, -6.2]} />
      </RigidBody>
      <mesh rotation-x={-Math.PI / 2}>
        <circleGeometry args={[12, 96]} />
        <meshBasicMaterial map={deck} toneMapped={false} />
      </mesh>
      <mesh position-y={-0.42}>
        <cylinderGeometry args={[12, 11.7, 0.83, 96]} />
        <meshLambertMaterial color="#ba7b51" />
      </mesh>
      <mesh position-y={-6.75}>
        <cylinderGeometry args={[11.7, 2, 12, 13]} />
        <meshLambertMaterial color="#878992" />
      </mesh>
      <Batch parts={parts.timber}><boxGeometry /></Batch>
      <Batch parts={parts.foliage}><dodecahedronGeometry /></Batch>
      <Batch parts={parts.stone}><icosahedronGeometry /></Batch>
      <Batch parts={parts.cones}><coneGeometry args={[1, 1, 8]} /></Batch>
      <Batch parts={parts.clouds}><icosahedronGeometry args={[1, 1]} /></Batch>
      {!editing && <Footprint follow={follow} />}
    </>
  );
}
