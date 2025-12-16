// @ts-nocheck
import { useEffect, useMemo, useRef } from "react";
import { useFrame, useLoader } from "@react-three/fiber";
import { RigidBody, TrimeshCollider } from "@react-three/rapier";
import { createNoise2D } from "simplex-noise";
import {
  CircleGeometry,
  DoubleSide,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  PlaneGeometry,
  TextureLoader,
  Vector3,
  Vector4,
} from "three";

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
  position?: [number, number, number];
  shape?: "circle" | "square";
  terrainAmplitude?: number;
  terrainOffsetY?: number;
  terrainMinY?: number | null;
  windStrength?: number;
  windFrequency?: number;
  gustAmplitude?: number;
  enableCollider?: boolean;
};

type AttributeData = {
  offsets: number[];
  orientations: number[];
  stretches: number[];
  halfRootAngleSin: number[];
  halfRootAngleCos: number[];
};

const diffusePath = "/textures/grass/blade_diffuse.jpg";
const alphaPath = "/textures/grass/blade_alpha.jpg";

export default function GrassField({
  bladeOptions = defaultBladeOptions,
  patchWidth = 80,
  instances = 50000,
  position = [0, -1.7, 0],
  shape = "circle",
  terrainAmplitude = 1,
  terrainOffsetY = 0,
  terrainMinY = null,
  windStrength = 0.12,
  windFrequency = 0.15,
  gustAmplitude = 0.15,
  enableCollider = true,
}: GrassFieldProps) {
  const materialRef = useRef<any>(null);
  const [bladeTexture, bladeAlpha] = useLoader(TextureLoader, [
    diffusePath,
    alphaPath,
  ]);

  // IMPORTANT: keep uniforms stable across React re-renders (scene can re-render often)
  const uniforms = useMemo(
    () => ({
      map: { value: null as any },
      alphaMap: { value: null as any },
      time: { value: 0 },
      windStrength: { value: windStrength },
      windFrequency: { value: windFrequency },
      gustAmplitude: { value: gustAmplitude },
    }),
    []
  );

  useEffect(() => {
    uniforms.map.value = bladeTexture;
    uniforms.alphaMap.value = bladeAlpha;
  }, [bladeTexture, bladeAlpha, uniforms]);

  useEffect(() => {
    uniforms.windStrength.value = windStrength;
    uniforms.windFrequency.value = windFrequency;
    uniforms.gustAmplitude.value = gustAmplitude;
  }, [windStrength, windFrequency, gustAmplitude, uniforms]);

  const attributeData = useMemo(
    () =>
      getAttributeData(
        instances,
        patchWidth,
        shape,
        terrainAmplitude,
        terrainOffsetY,
        terrainMinY
      ),
    [instances, patchWidth, shape, terrainAmplitude, terrainOffsetY, terrainMinY]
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

    geometry.setAttribute(
      "offset",
      new InstancedBufferAttribute(new Float32Array(attributeData.offsets), 3)
    );
    geometry.setAttribute(
      "orientation",
      new InstancedBufferAttribute(
        new Float32Array(attributeData.orientations),
        4
      )
    );
    geometry.setAttribute(
      "stretch",
      new InstancedBufferAttribute(new Float32Array(attributeData.stretches), 1)
    );
    geometry.setAttribute(
      "halfRootAngleSin",
      new InstancedBufferAttribute(
        new Float32Array(attributeData.halfRootAngleSin),
        1
      )
    );
    geometry.setAttribute(
      "halfRootAngleCos",
      new InstancedBufferAttribute(
        new Float32Array(attributeData.halfRootAngleCos),
        1
      )
    );

    return geometry;
  }, [attributeData, baseGeometry]);

  useEffect(
    () => () => {
      instancedGeometry.dispose();
    },
    [instancedGeometry]
  );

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

  const trimeshArgs = useMemo(() => {
    const positions = groundGeometry.attributes.position.array;
    const indices = groundGeometry.index?.array;
    return [positions, indices] as any;
  }, [groundGeometry]);

  useEffect(
    () => () => {
      groundGeometry.dispose();
    },
    [groundGeometry]
  );

  useFrame(({ clock }) => {
    uniforms.time.value = clock.elapsedTime;
  });

  return (
    <>
      {/* visuals can be safely parent-transformed */}
      <group position={position}>
        <mesh geometry={instancedGeometry}>
          <rawShaderMaterial
            ref={materialRef}
            uniforms={uniforms as any}
            vertexShader={getVertexSource(bladeOptions.height)}
            fragmentShader={fragmentShader}
            side={DoubleSide}
            transparent
          />
        </mesh>
        <mesh geometry={groundGeometry}>
          <meshStandardMaterial color="#0a0f08" />
        </mesh>
      </group>

      {/* physics should not be nested under transformed parents */}
      {enableCollider && (
        <RigidBody type="fixed" colliders={false} position={position}>
          <TrimeshCollider args={trimeshArgs} />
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
  terrainMinY: number | null
): AttributeData {
  const offsets: number[] = [];
  const orientations: number[] = [];
  const stretches: number[] = [];
  const halfRootAngleSin: number[] = [];
  const halfRootAngleCos: number[] = [];

  let quaternion0 = new Vector4();
  let quaternion1 = new Vector4();

  const min = -0.25;
  const max = 0.25;
  const radius = patchWidth / 2;

  for (let i = 0; i < instances; i++) {
    let offsetX: number;
    let offsetZ: number;

    if (shape === "circle") {
      // uniform distribution over disk area
      const r = Math.sqrt(Math.random()) * radius;
      const theta = Math.random() * Math.PI * 2;
      offsetX = r * Math.cos(theta);
      offsetZ = r * Math.sin(theta);
    } else {
      offsetX = Math.random() * patchWidth - patchWidth / 2;
      offsetZ = Math.random() * patchWidth - patchWidth / 2;
    }

    const offsetY = getYPosition(
      offsetX,
      offsetZ,
      terrainAmplitude,
      terrainOffsetY,
      terrainMinY
    );
    offsets.push(offsetX, offsetY, offsetZ);

    let angle = Math.PI - Math.random() * (2 * Math.PI);
    halfRootAngleSin.push(Math.sin(0.5 * angle));
    halfRootAngleCos.push(Math.cos(0.5 * angle));

    let rotationAxis = new Vector3(0, 1, 0);
    let x = rotationAxis.x * Math.sin(angle / 2.0);
    let y = rotationAxis.y * Math.sin(angle / 2.0);
    let z = rotationAxis.z * Math.sin(angle / 2.0);
    let w = Math.cos(angle / 2.0);
    quaternion0.set(x, y, z, w).normalize();

    angle = Math.random() * (max - min) + min;
    rotationAxis = new Vector3(1, 0, 0);
    x = rotationAxis.x * Math.sin(angle / 2.0);
    y = rotationAxis.y * Math.sin(angle / 2.0);
    z = rotationAxis.z * Math.sin(angle / 2.0);
    w = Math.cos(angle / 2.0);
    quaternion1.set(x, y, z, w).normalize();

    quaternion0 = multiplyQuaternions(quaternion0, quaternion1);

    angle = Math.random() * (max - min) + min;
    rotationAxis = new Vector3(0, 0, 1);
    x = rotationAxis.x * Math.sin(angle / 2.0);
    y = rotationAxis.y * Math.sin(angle / 2.0);
    z = rotationAxis.z * Math.sin(angle / 2.0);
    w = Math.cos(angle / 2.0);
    quaternion1.set(x, y, z, w).normalize();

    quaternion0 = multiplyQuaternions(quaternion0, quaternion1);

    orientations.push(
      quaternion0.x,
      quaternion0.y,
      quaternion0.z,
      quaternion0.w
    );

    if (i < instances / 3) {
      stretches.push(Math.random() * 1.8);
    } else {
      stretches.push(Math.random());
    }
  }

  return {
    offsets,
    orientations,
    stretches,
    halfRootAngleCos,
    halfRootAngleSin,
  };
}

function multiplyQuaternions(q1: Vector4, q2: Vector4) {
  const x = q1.x * q2.w + q1.y * q2.z - q1.z * q2.y + q1.w * q2.x;
  const y = -q1.x * q2.z + q1.y * q2.w + q1.z * q2.x + q1.w * q2.y;
  const z = q1.x * q2.y - q1.y * q2.x + q1.z * q2.w + q1.w * q2.z;
  const w = -q1.x * q2.x - q1.y * q2.y - q1.z * q2.z + q1.w * q2.w;
  return new Vector4(x, y, z, w);
}

function getYPosition(
  x: number,
  z: number,
  terrainAmplitude: number,
  terrainOffsetY: number,
  terrainMinY: number | null
) {
  let y = 2 * noise2D(x / 50, z / 50);
  y += 4 * noise2D(x / 100, z / 100);
  y += 0.2 * noise2D(x / 10, z / 10);
  y = y * terrainAmplitude + terrainOffsetY;
  if (terrainMinY !== null) y = Math.max(terrainMinY, y);
  return y;
}

const fragmentShader = `
precision mediump float;
uniform sampler2D map;
uniform sampler2D alphaMap;
varying vec2 vUv;
varying float frc;

void main() {
  float alpha = texture2D(alphaMap, vUv).r;
  if(alpha < 0.15){
    discard;
  }
  vec4 col = vec4(texture2D(map, vUv));
  col = mix(vec4(0.0, 0.6, 0.0, 1.0), col, frc);
  col = mix(vec4(0.0, 0.1, 0.0, 1.0), col, frc);
  gl_FragColor = col;
}`;

function getVertexSource(height: number) {
  return `
precision mediump float;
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
varying vec2 vUv;
varying float frc;

vec3 mod289(vec3 x) {return x - floor(x * (1.0 / 289.0)) * 289.0;} vec2 mod289(vec2 x) {return x - floor(x * (1.0 / 289.0)) * 289.0;} vec3 permute(vec3 x) {return mod289(((x*34.0)+1.0)*x);} float snoise(vec2 v){const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439); vec2 i  = floor(v + dot(v, C.yy) ); vec2 x0 = v -   i + dot(i, C.xx); vec2 i1; i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0); vec4 x12 = x0.xyxy + C.xxzz; x12.xy -= i1; i = mod289(i); vec3 p = permute( permute( i.y + vec3(0.0, i1.y, 1.0 )) + i.x + vec3(0.0, i1.x, 1.0 )); vec3 m = max(0.5 - vec3(dot(x0,x0), dot(x12.xy,x12.xy), dot(x12.zw,x12.zw)), 0.0); m = m*m ; m = m*m ; vec3 x = 2.0 * fract(p * C.www) - 1.0; vec3 h = abs(x) - 0.5; vec3 ox = floor(x + 0.5); vec3 a0 = x - ox; m *= 1.79284291400159 - 0.85373472095314 * ( a0*a0 + h*h ); vec3 g; g.x  = a0.x  * x0.x  + h.x  * x0.y; g.yz = a0.yz * x12.xz + h.yz * x12.yw; return 130.0 * dot(m, g);}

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
  vec3 vPosition = vec3(position.x, position.y + position.y * stretch, position.z);
  vPosition = rotateVectorByQuaternion(vPosition, direction);

  float halfAngle = noise * sway;
  vPosition = rotateVectorByQuaternion(vPosition, normalize(vec4(sin(halfAngle), 0.0, -sin(halfAngle), cos(halfAngle))));

  vUv = uv;

  gl_Position = projectionMatrix * modelViewMatrix * vec4(offset + vPosition, 1.0 );
}`;
}
