import { useEffect, useMemo, useRef, type CSSProperties } from "react";
import { useFrame } from "@react-three/fiber";
import { Html } from "@react-three/drei/web/Html.js";
import * as T from "three";
import { canvasMap, dispose } from "../academy/kit";
import { doors, type Door, type KidsSession } from "./session";
import { paint, title } from "./labels";
import { arch, face } from "./architecture";

const vertex = `
varying vec2 point;
void main(){
  point = position.xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
}`;
const fragment = `
varying vec2 point;
uniform vec3 tint;
uniform float time;
void main(){
  vec2 p = point / 1.24;
  float r = length(vec2(p.x,max(p.y,0.)));
  if(r>1.0) discard;
  float d = length(p);
  float a = atan(p.y,p.x+.0001);
  float wave = .5+.5*sin(5.*a+9.*d-time*1.6);
  float ripple = .5+.5*sin(d*27.+.7*sin(a*5.)-time*2.7);
  vec3 c = mix(tint*.65, tint + vec3(.24,.26,.23),.25 + .46*wave + .14*ripple);
  c += .42*pow(r,6.) + .18*max(0.,1.-d);
  c += vec3(.58,.42,.24)*smoothstep(.97,1.,r);
  gl_FragColor = vec4(c,1.);
}`;

// A painted enamel badge floats inside the door. Avoid remote fonts or icons.
function badge(id: Door) {
  const texture = canvasMap(512, 512);
  const c: CanvasRenderingContext2D = texture.image.getContext("2d")!;
  c.translate(256, 256);
  c.lineCap = c.lineJoin = "round";
  function tile(x: number, y: number, angle: number, color: string, letter: string) {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.beginPath();
    c.roundRect(-98, -113, 196, 226, 32);
    c.shadowColor = "#4e2457a8";
    c.shadowBlur = 14;
    c.shadowOffsetY = 16;
    c.lineWidth = 28;
    c.strokeStyle = "#fff6d8";
    c.stroke();
    c.shadowColor = "transparent";
    const g = c.createLinearGradient(0, -110, 0, 110);
    g.addColorStop(0, color);
    g.addColorStop(1, "#12244736");
    c.fillStyle = color;
    c.fill();
    c.fillStyle = g;
    c.fill();
    c.textAlign = "center";
    c.font = "1000 178px Arial, sans-serif";
    c.fillStyle = "#fffdea";
    c.fillText(letter, 0, 63);
    c.restore();
  }
  switch (id) {
    case "letters":
      tile(-79, -21, -0.24, "#ff4c41", "A");
      tile(88, 31, 0.18, "#0797d9", "B");
      break;
    case "math":
      tile(-95, -26, -0.16, "#ff8b23", "1");
      tile(98, 22, 0.2, "#3aba7d", "2");
      c.strokeStyle = "#214870";
      c.lineWidth = 50;
      c.beginPath();
      c.moveTo(-44, 0);
      c.lineTo(44, 0);
      c.moveTo(0, -44);
      c.lineTo(0, 44);
      c.stroke();
      c.strokeStyle = "white";
      c.lineWidth = 30;
      c.stroke();
      break;
    case "memory":
      tile(-94, 5, -0.31, "#ec4576", "♥");
      tile(90, 5, 0.31, "#ec4576", "♥");
      break;
    case "patterns":
      c.lineWidth = 18;
      c.strokeStyle = "white";
      c.fillStyle = "#04bed1";
      c.beginPath();
      c.arc(-111, 36, 82, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.fillStyle = "#f04b71";
      c.beginPath();
      c.roundRect(32, -40, 158, 158, 24);
      c.fill();
      c.stroke();
      c.fillStyle = "#ffc438";
      c.beginPath();
      c.moveTo(0, -167);
      c.lineTo(-93, 8);
      c.lineTo(93, 8);
      c.closePath();
      c.fill();
      c.stroke();
      break;
    case "hall":
      c.strokeStyle = "white";
      c.lineWidth = 50;
      c.beginPath();
      c.moveTo(155, 99);
      c.lineTo(155, -51);
      c.lineTo(-155, -51);
      c.moveTo(-66, -135);
      c.lineTo(-155, -51);
      c.lineTo(-66, 38);
      c.stroke();
      break;
  }
  texture.needsUpdate = true;
  return texture;
}

type Props = { id: Door; session: KidsSession; enabled: boolean };
export default function Gateway({ id, session, enabled }: Props) {
  const [x, z] = doors[id];
  const geometry = useMemo(() => arch(id), [id]);
  const symbol = useMemo(() => badge(id), [id]);
  useEffect(
    () => () => {
      dispose(geometry);
      symbol.dispose();
    },
    [geometry, symbol]
  );
  const group = useRef<T.Group>(null!);
  const emblem = useRef<T.Mesh>(null!);
  const label = useRef<HTMLDivElement>(null);
  const uniforms = useMemo(
    () => ({
      time: { value: 0 },
      tint: { value: new T.Color(paint[id]).convertLinearToSRGB() },
    }),
    [id]
  );
  const reduced = useMemo(() => matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  useFrame(({ camera, clock }) => {
    const t = reduced ? 0 : clock.elapsedTime;
    uniforms.time.value = t;
    emblem.current.position.y = 1.82 + 0.09 * Math.sin(t * 1.7 + x);
    // Keep an arch out of the chase camera when looking back at the plaza.
    const distance = Math.hypot(camera.position.x - x, camera.position.z - z);
    const [px, , pz] = session.position;
    group.current.visible = distance > 2.65 || Math.hypot(px - x, pz - z) < 2.7;
    if (label.current) label.current.hidden = !enabled || !group.current.visible || distance < 3;
  });
  return (
    <group ref={group} position={[x, 0, z]} rotation-y={face(id)}>
      <primitive object={geometry} dispose={null} />
      <mesh position={[0, 1.75, 0.12]}>
        <planeGeometry args={[2.48, 2.88]} />
        <shaderMaterial
          vertexShader={vertex}
          fragmentShader={fragment}
          uniforms={uniforms}
          side={T.DoubleSide}
        />
      </mesh>
      <mesh ref={emblem} position={[0, 1.82, 0.32]}>
        <planeGeometry args={[2.51, 2.51]} />
        <meshBasicMaterial map={symbol} transparent depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh
        position={[0, 1.98, 0.24]}
        visible={false}
        onClick={(e) => {
          if (!enabled || e.delta > 5 || !group.current.visible) return;
          e.stopPropagation();
          session.open(id);
        }}
      >
        <boxGeometry args={[3.96, 3.98, 1.3]} />
      </mesh>
      <Html center position={[0, 4.55, 0]} zIndexRange={[800, 100]} ref={label}>
        <button
          type="button"
          className="kids-door"
          style={{ "--kids-color": paint[id] } as CSSProperties}
          disabled={!enabled}
          data-door={id}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => session.open(id)}
        >
          {title[id]}
        </button>
      </Html>
    </group>
  );
}
