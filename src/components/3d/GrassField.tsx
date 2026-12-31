import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { MeshCollider, RigidBody } from "@react-three/rapier";
import { createNoise2D } from "simplex-noise";
import {
  CircleGeometry,
  DoubleSide,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  PlaneGeometry,
  type RawShaderMaterial,
  Vector3,
  Quaternion,
} from "three";
import { setGrassBounds, setGrassCount } from "../../features/scenes/grassDraw";

const noise2D = createNoise2D(() => Math.random());

const defaultBladeOptions = {
  width: 0.12,
  height: 1,
  joints: 5,
};

type BladeOptions = typeof defaultBladeOptions;

type GrassFieldProps = {
  bladeOptions?: BladeOptions;
  patchWidth?: number;
  instances?: number;
  visibleInstances?: number;
  position?: [number, number, number];
  shape?: "circle" | "square";
  terrainAmplitude?: number;
  terrainOffsetY?: number;
  terrainMinY?: number | null;
  windStrength?: number;
  windFrequency?: number;
  gustAmplitude?: number;
  groundColor?: string;
  enableCollider?: boolean;
  onReady?: () => void;
};


// A caller may plant blades on an existing surface, without creating
// another ground mesh or physics collider. Scale is relative to blade height.
type Planting = (index: number) => [number, number, number, number];
type BladeProps = Omit<GrassFieldProps, "enableCollider" | "position" | "onReady"> & {
  planting?: Planting;
  windClock?: { value: number };
  daylight?: { value: number };
  sunlight?: number;
};

export function GrassBlades({
  bladeOptions = defaultBladeOptions,
  patchWidth = 80,
  instances = 50000,
  visibleInstances = instances,
  shape = "circle",
  terrainAmplitude = 1,
  terrainOffsetY = 0,
  terrainMinY = 0,
  windStrength = 0.12,
  windFrequency = 0.15,
  gustAmplitude = 0.15,
  planting,
  windClock,
  daylight,
  sunlight = 0,
}: BladeProps) {
  const materialRef = useRef<RawShaderMaterial>(null);

  const attributeData = useMemo(
    () =>
      getAttributeData(
        instances,
        patchWidth,
        shape,
        terrainAmplitude,
        terrainOffsetY,
        terrainMinY,
        planting
      ),
    [instances, patchWidth, shape, terrainAmplitude, terrainOffsetY, terrainMinY, planting]
  );

  const baseGeometry = useMemo(
    () => createBladeGeometry(bladeOptions),
    [bladeOptions]
  );

  const instancedGeometry = useMemo(() => {
    const geometry = new InstancedBufferGeometry();
    geometry.index = baseGeometry.index;
    geometry.attributes.position = baseGeometry.attributes.position;
    geometry.attributes.uv = baseGeometry.attributes.uv;

    geometry.setAttribute("offset", new InstancedBufferAttribute(attributeData.offsets, 3));
    geometry.setAttribute("orientation", new InstancedBufferAttribute(attributeData.orientations, 4));
    geometry.setAttribute("stretch", new InstancedBufferAttribute(attributeData.stretches, 1));
    geometry.setAttribute("halfRootAngleSin", new InstancedBufferAttribute(attributeData.halfRootAngleSin, 1));
    geometry.setAttribute("halfRootAngleCos", new InstancedBufferAttribute(attributeData.halfRootAngleCos, 1));

    setGrassBounds(geometry, bladeOptions.height, bladeOptions.width);
    return geometry;
  }, [attributeData, baseGeometry, bladeOptions.height, bladeOptions.width]);

  useLayoutEffect(() => {
    setGrassCount(instancedGeometry, visibleInstances);
  }, [instancedGeometry, visibleInstances]);

  useEffect(
    () => () => {
      instancedGeometry.dispose();
    },
    [instancedGeometry]
  );

  useFrame(({ clock }) => {
    if (materialRef.current) {
      materialRef.current.uniforms.time.value = windClock?.value ?? clock.elapsedTime;
    }
  });

  return (
    <mesh geometry={instancedGeometry} visible={visibleInstances > 0}>
      <rawShaderMaterial
        ref={materialRef}
        uniforms={{
          time: { value: 0 },
          windStrength: { value: windStrength },
          windFrequency: { value: windFrequency },
          gustAmplitude: { value: gustAmplitude },
          daylight: daylight ?? { value: 1 },
          sunlight: { value: sunlight },
        }}
        vertexShader={getVertexSource(bladeOptions.height)}
        fragmentShader={fragmentShader}
        side={DoubleSide}
        transparent={!planting}
      />
    </mesh>
  );
}

export default function GrassField({
  bladeOptions = defaultBladeOptions,
  patchWidth = 80,
  instances = 50000,
  visibleInstances = instances,
  position = [0, -1.7, 0],
  shape = "circle",
  terrainAmplitude = 1,
  terrainOffsetY = 0,
  terrainMinY = 0,
  windStrength = 0.12,
  windFrequency = 0.15,
  gustAmplitude = 0.15,
  groundColor = "#0a0f08",
  enableCollider = true,
  onReady,
}: GrassFieldProps) {
  const readyRef = useRef(false);
  const groundGeometry = useMemo(
    () =>
      createGroundGeometry(
        patchWidth,
        shape,
        terrainAmplitude,
        terrainOffsetY,
        terrainMinY
      ),
    [patchWidth, shape, terrainAmplitude, terrainOffsetY, terrainMinY]
  );

  useEffect(
    () => () => {
      groundGeometry.dispose();
    },
    [groundGeometry]
  );

  useEffect(() => {
    if (readyRef.current) return;
    readyRef.current = true;
    onReady?.();
  }, [onReady]);

  return (
    <>
      {/* visuals can be safely parent-transformed */}
      <group position={position}>
        <GrassBlades
          bladeOptions={bladeOptions}
          instances={instances}
          visibleInstances={visibleInstances}
          patchWidth={patchWidth}
          shape={shape}
          terrainAmplitude={terrainAmplitude}
          terrainOffsetY={terrainOffsetY}
          terrainMinY={terrainMinY}
          windStrength={windStrength}
          windFrequency={windFrequency}
          gustAmplitude={gustAmplitude}
        />
        <mesh geometry={groundGeometry}>
          <meshStandardMaterial color={groundColor} />
        </mesh>
      </group>

      {/* physics should not be nested under transformed parents */}
      {enableCollider && (
        <RigidBody type="fixed" colliders={false} position={position}>
          <MeshCollider type="trimesh">
            <mesh geometry={groundGeometry} visible={false} />
          </MeshCollider>
        </RigidBody>
      )}
    </>
  );
}

function createBladeGeometry(bladeOptions: BladeOptions) {
  const geometry = new PlaneGeometry(
    bladeOptions.width,
    bladeOptions.height,
    1,
    bladeOptions.joints
  );
  geometry.translate(0, bladeOptions.height / 2, 0);
  return geometry;
}

function createGroundGeometry(
  patchWidth: number,
  shape: "circle" | "square",
  terrainAmplitude: number,
  terrainOffsetY: number,
  terrainMinY: number | null
) {
  const segments = 64;
  const geometry =
    shape === "circle"
      ? new CircleGeometry(patchWidth / 2, segments)
      : new PlaneGeometry(patchWidth, patchWidth, 32, 32);

  geometry.rotateX(-Math.PI / 2);

  const positions = geometry.attributes.position;
  const vertex = new Vector3();

  for (let i = 0; i < positions.count; i++) {
    vertex.fromBufferAttribute(positions, i);
    vertex.y = getYPosition(
      vertex.x,
      vertex.z,
      terrainAmplitude,
      terrainOffsetY,
      terrainMinY
    );
    positions.setXYZ(i, vertex.x, vertex.y, vertex.z);
  }

  positions.needsUpdate = true;
  geometry.computeVertexNormals();
  return geometry;
}

function getAttributeData(
  instances: number,
  patchWidth: number,
  shape: "circle" | "square",
  terrainAmplitude: number,
  terrainOffsetY: number,
  terrainMinY: number | null,
  planting?: Planting
) {
  // Fill the final GPU attributes directly and reuse the rotation scratch space.
  const count = Number.isFinite(instances) ? Math.max(0, Math.floor(instances)) : 0;
  const offsets = new Float32Array(count * 3);
  const orientations = new Float32Array(count * 4);
  const stretches = new Float32Array(count);
  const halfRootAngleSin = new Float32Array(count);
  const halfRootAngleCos = new Float32Array(count);

  const root = new Quaternion();
  const tilt = new Quaternion();
  const axisX = new Vector3(1, 0, 0);
  const axisZ = new Vector3(0, 0, 1);
  const min = -0.25;
  const max = 0.25;
  const radius = patchWidth / 2;

  for (let i = 0; i < count; i++) {
    let offsetX: number;
    let offsetZ: number;

    const rootPoint = planting?.(i);
    if (rootPoint) {
      [offsetX, , offsetZ] = rootPoint;
    } else if (shape === "circle") {
      // uniform distribution over disk area
      const r = Math.sqrt(Math.random()) * radius;
      const theta = Math.random() * Math.PI * 2;
      offsetX = r * Math.cos(theta);
      offsetZ = r * Math.sin(theta);
    } else {
      offsetX = Math.random() * patchWidth - patchWidth / 2;
      offsetZ = Math.random() * patchWidth - patchWidth / 2;
    }

    const offsetY = rootPoint?.[1] ?? getYPosition(
      offsetX,
      offsetZ,
      terrainAmplitude,
      terrainOffsetY,
      terrainMinY
    );
    offsets[3 * i] = offsetX;
    offsets[3 * i + 1] = offsetY;
    offsets[3 * i + 2] = offsetZ;

    const halfAngle = Math.PI * (0.5 - Math.random());
    const sin = Math.sin(halfAngle);
    const cos = Math.cos(halfAngle);
    halfRootAngleSin[i] = sin;
    halfRootAngleCos[i] = cos;
    root.set(0, sin, 0, cos);
    root.multiply(tilt.setFromAxisAngle(axisX, Math.random() * (max - min) + min));
    root.multiply(tilt.setFromAxisAngle(axisZ, Math.random() * (max - min) + min));
    root.toArray(orientations, 4 * i);

    // Keep the same mix of tall and short blades at every draw count.
    const stretch = Math.random() * (i % 3 === 0 ? 1.8 : 1);
    stretches[i] = rootPoint ? Math.min(2.8, (1 + stretch) * rootPoint[3]) - 1 : stretch;
  }

  return {
    offsets,
    orientations,
    stretches,
    halfRootAngleCos,
    halfRootAngleSin,
  };
}

function getYPosition(
  x: number,
  z: number,
  terrainAmplitude: number,
  terrainOffsetY: number,
  terrainMinY: number | null
) {
  if (terrainAmplitude === 0) {
    return terrainMinY === null ? terrainOffsetY : Math.max(terrainMinY, terrainOffsetY);
  }
  let y = 2 * noise2D(x / 50, z / 50);
  y += 4 * noise2D(x / 100, z / 100);
  y += 0.2 * noise2D(x / 10, z / 10);
  y = y * terrainAmplitude + terrainOffsetY;
  if (terrainMinY !== null) y = Math.max(terrainMinY, y);
  return y;
}

const fragmentShader = `
precision mediump float;
uniform float daylight;
uniform float sunlight;
varying mediump vec2 vUv;
varying mediump float frc;

void main() {
  float across = abs(vUv.x * 2.0 - 1.0);
  float taper = 1.0 - pow(clamp(vUv.y, 0.0, 1.0), 2.35);
  if (across > taper) discard;
  float rib = 1.0 - smoothstep(0.0, 0.11, across);
  vec3 leaf = mix(vec3(0.035, 0.25, 0.07), vec3(0.49, 0.73, 0.21), vUv.y);
  vec4 col = vec4(leaf * (1.0 - 0.19 * across + 0.22 * rib), 1.0);
  col = mix(vec4(0.0, 0.6, 0.0, 1.0), col, frc);
  col = mix(vec4(0.0, 0.1, 0.0, 1.0), col, frc);
  // Backlit tips take on the warm colour of the hall sky.
  col.rgb += sunlight * vec3(0.17, 0.076, 0.045) * (0.27 + 0.73 * frc);
  col.rgb *= mix(vec3(.24,.38,.72), vec3(1.), daylight);
  gl_FragColor = col;
}`;

function getVertexSource(height: number) {
  return `
// Simplex noise's permutation polynomial exceeds the mediump range.
precision highp float;
uniform mediump float sunlight;
uniform mat4 modelViewMatrix;
uniform mat4 projectionMatrix;
attribute vec3 position;
attribute vec3 offset;
attribute vec2 uv;
attribute vec4 orientation;
attribute float halfRootAngleSin;
attribute float halfRootAngleCos;
attribute float stretch;
uniform float time;
uniform float windStrength;
uniform float windFrequency;
uniform float gustAmplitude;
varying mediump vec2 vUv;
varying mediump float frc;

// Overlapping wind waves keep neighbouring blades in phase.
float snoise(vec2 p) {
  return 0.54 * sin(p.x * 1.61 + p.y * 0.83)
       + 0.29 * sin(p.y * 2.71 - p.x * 1.29)
       + 0.17 * cos(p.x * 3.17 + p.y * 2.19);
}

vec3 rotateVectorByQuaternion( vec3 v, vec4 q){
  return 2.0 * cross(q.xyz, v * q.w + cross(q.xyz, v)) + v;
}

vec4 slerp(vec4 v0, vec4 v1, float t) {
  normalize(v0);
  normalize(v1);

  float dot_ = dot(v0, v1);

  if (dot_ < 0.0) {
    v1 = -v1;
    dot_ = -dot_;
  }

  const float DOT_THRESHOLD = 0.9995;
  if (dot_ > DOT_THRESHOLD) {
    vec4 result = t*(v1 - v0) + v0;
    normalize(result);
    return result;
  }

  float theta_0 = acos(dot_);
  float theta = theta_0*t;
  float sin_theta = sin(theta);
  float sin_theta_0 = sin(theta_0);

  float s0 = cos(theta) - dot_ * sin_theta / sin_theta_0;
  float s1 = sin_theta / sin_theta_0;

  return (s0 * v0) + (s1 * v1);
}

void main() {
  frc = position.y/float(${height.toFixed(6)});

  float gust = snoise(vec2(time * windFrequency, time * 0.37 * windFrequency));
  float wave = sin(time * windFrequency * 0.5) * 0.5 + 0.5;
  float noise = 1.0-(snoise(vec2((time-offset.x/50.0), (time-offset.z/50.0))));
  float sway = windStrength * (1.0 + gust * gustAmplitude);
  sway = mix(sway * 0.85, sway * 1.15, wave);

  vec4 direction = vec4(0.0, halfRootAngleSin, 0.0, halfRootAngleCos);

  direction = slerp(direction, orientation, frc);
  vec3 vPosition = vec3(position.x * (1.0 - sunlight * frc * 0.96), position.y + position.y * stretch, position.z);
  vPosition = rotateVectorByQuaternion(vPosition, direction);

  float halfAngle = noise * sway;
  vPosition = rotateVectorByQuaternion(vPosition, normalize(vec4(sin(halfAngle), 0.0, -sin(halfAngle), cos(halfAngle))));

  vUv = uv;

  gl_Position = projectionMatrix * modelViewMatrix * vec4(offset + vPosition, 1.0 );
}`;
}
