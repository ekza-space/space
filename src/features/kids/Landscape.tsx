import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { DoubleSide, type Mesh } from "three";
import { paintBalloon, paintIsland } from "./landscapeArt";

// The art uses a display-space palette, independent of the avatar lights.
const landVertex = `
attribute vec4 paint;
uniform float time;
varying vec3 tint;
varying vec3 world;
void main() {
  vec3 p = position;
  p.x += paint.a * .08 * sin(p.x + p.z * .8 + time * 1.65);
  world = (modelMatrix * vec4(p,1.)).xyz;
  float haze = .59 * smoothstep(17., 65., distance(world,cameraPosition))
    * (1.-smoothstep(8.,13.,world.y));
  tint = mix(paint.rgb, vec3(.70,.94,1.), haze);
  gl_Position = projectionMatrix * viewMatrix * vec4(world,1.);
}`;

const landFragment = `
varying vec3 tint;
varying vec3 world;
void main() {
  // Chase camera can travel behind the player fence. Reveal only the
  // nearby sightline through foliage, keeping the rest of the coast intact.
  if (world.y > .08 && dot(world.xz,world.xz) > 100. &&
      distance(world,cameraPosition) < 6.4) discard;
  if (world.y < -1.) discard;
  gl_FragColor = vec4(tint,1.);
}`;

// A horizon at the far plane leaves depth for all the real geometry.
// Intersect the actual view ray with water, so glints stay in world space.
const skyVertex = `
varying vec3 ray;
void main() {
  ray = vec3((position.xy + projectionMatrix[2].xy) /
      vec2(projectionMatrix[0].x,projectionMatrix[1].y),-1.) * mat3(viewMatrix);
  gl_Position = vec4(position.xy,1.,1.);
}`;
const skyFragment = `
uniform float time;
varying vec3 ray;
void main() {
  vec3 d = normalize(ray);
  float daylight = smoothstep(-.06,.23,d.y);
  vec3 col = mix(vec3(.98,.985,.86),vec3(.29,.81,1.),daylight);
  col = mix(col,vec3(.14,.46,.96),smoothstep(.26,.9,d.y));
  float r = length(d-normalize(vec3(.74,.26,-1.)));
  col += vec3(.42,.34,.2) * exp(-r*5.);
  col = mix(col,vec3(1.,1.,.81),1.-smoothstep(.054,.058,r));
  if (d.y < -.005) {
    vec2 sea = cameraPosition.xz - d.xz*(cameraPosition.y + 1.) / d.y;
    float dist = length(sea);
    vec3 surface = mix(vec3(.15,.83,.83),vec3(.12,.59,.9),smoothstep(15.,56.,dist));
    float foam = abs(dist-14.56 + .23*sin(2.*sea.x+time) + .21*sin(1.7*sea.y+time));
    vec2 grid = vec2(sea.x*.37,sea.y*1.6)+.14*sin(sea.yx*1.5+time);
    float h = sin(dot(floor(grid),vec2(34.,56.)));
    float shine = sin(h*200.+time*2.);
    vec2 uv = abs(fract(grid)-.5);
    float fleck = 1.-smoothstep(.09,.17,uv.y + uv.x*uv.x*1.75);
    surface += (max(0.,shine)*fleck*.55 + .39*(1.-smoothstep(.03,.24,foam))) * (1.-smoothstep(36.,79.,dist));
    col = mix(surface,col,smoothstep(50.,145.,dist));
  }
  gl_FragColor = vec4(col,1.);
}`;

export default function Landscape() {
  const island = useMemo(paintIsland, []);
  const balloon = useMemo(paintBalloon, []);
  useEffect(
    () => () => {
      island.dispose();
      balloon.dispose();
    },
    [island, balloon]
  );
  const envelope = useRef<Mesh>(null);
  const uniforms = useMemo(() => ({ time: { value: 0 } }), []);
  const reduce = useMemo(() => matchMedia("(prefers-reduced-motion: reduce)"), []);
  useFrame((_, dt) => {
    if (reduce.matches || !envelope.current) return;
    const t = (uniforms.time.value += Math.min(dt, 0.08));
    envelope.current.position.set(-7.5 + Math.sin(0.16 * t) * 1.65, 7.25 + Math.sin(0.49 * t) * 0.42, -28);
    envelope.current.rotation.set(0, 0.13 * t, Math.sin(0.5 * t) * 0.055);
  });
  return (
    <>
      <fog attach="fog" args={["#b9effc", 26, 82]} />
      <mesh frustumCulled={false} renderOrder={100}>
        <planeGeometry args={[2, 2]} />
        <shaderMaterial
          vertexShader={skyVertex}
          fragmentShader={skyFragment}
          uniforms={uniforms}
          depthWrite={false}
        />
      </mesh>
      <mesh geometry={island}>
        <shaderMaterial
          vertexShader={landVertex}
          fragmentShader={landFragment}
          uniforms={uniforms}
          side={DoubleSide}
        />
      </mesh>
      <mesh ref={envelope} geometry={balloon} position={[-7.5, 7.25, -28]}>
        <shaderMaterial
          vertexShader={landVertex}
          fragmentShader={landFragment}
          uniforms={uniforms}
          side={DoubleSide}
        />
      </mesh>
    </>
  );
}
