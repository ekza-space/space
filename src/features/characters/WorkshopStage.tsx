import { Suspense, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { RoundedBox } from "@react-three/drei/core/RoundedBox.js";
import { Shadow } from "@react-three/drei/core/Shadow.js";
import { CanvasTexture, Group, MathUtils, SRGBColorSpace } from "three";
import { StageCharacter } from "./Stage";
import { driveColors, type Profile } from "./world";

type Props = Pick<Profile, "avatar" | "drive">;
type Turn = { pointer?: number; x: number; yaw: number };

const tau = Math.PI * 2;

// Paint the distant sky and the markings of the observation window in one pass.
// Keeping stars fixed avoids a flash of noise whenever a trait changes.
function observationWindow() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1536;
  const c = canvas.getContext("2d")!;
  c.translate(768, 768);
  c.scale(640, 640);
  const haze = (x: number, y: number, r: number, color: string) => {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, color.slice(0, 7) + "00");
    c.fillStyle = g;
    c.fillRect(x - r, y - r, r * 2, r * 2);
  };
  const arc = (r: number, width: number, color: string, a = 0, len = tau) => {
    c.beginPath();
    c.arc(0, 0, r, a, a + len);
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
  };
  c.fillStyle = "#14122c";
  c.fillRect(-1.2, -1.2, 2.4, 2.4);
  haze(0, 0, 1.17, "#765cf5");
  c.save();
  c.beginPath();
  c.arc(0, 0, 0.811, 0, tau);
  c.clip();
  const sky = c.createLinearGradient(-0.2, -0.77, 0.05, 0.59);
  ["#0b1037", "#30317d", "#8763db", "#fc9bb3", "#312050"].forEach((color, i) =>
    sky.addColorStop(i / 4, color)
  );
  c.fillStyle = sky;
  c.fillRect(-1, -1, 2, 2);
  haze(0.45, -0.31, 0.55, "#fa87be99");
  haze(-0.53, -0.13, 0.48, "#5fbaf083");
  for (let i = 1; i < 510; i++) {
    const x = (((i * 0.618034) % 1) - 0.5) * 1.66;
    const y = (((i * 0.414214) % 1) - 0.5) * 1.66;
    const r = i % 17 ? 0.0017 : 0.0033;
    c.fillStyle = i % 3 ? "#fbf3ff7e" : "#fcfaffde";
    c.fillRect(x, y, r * 2, r * 2);
    if (!(i % 17)) haze(x, y, 0.025, "#dce9ffac");
  }

  // A small moon above the horizon of the larger planet.
  c.save();
  c.translate(0.414, -0.426);
  haze(0, 0, 0.277, "#ffabce");
  const moon = c.createLinearGradient(-0.057, -0.095, 0.071, 0.089);
  moon.addColorStop(0, "#ffe6b7");
  moon.addColorStop(0.31, "#ee91ac");
  moon.addColorStop(0.79, "#773f98");
  moon.addColorStop(1, "#57378d");
  c.fillStyle = moon;
  c.beginPath();
  c.arc(0, 0, 0.106, 0, tau);
  c.fill();
  arc(0.106, 0.002, "#ffdbb0", -Math.PI, 0.7 * Math.PI);
  c.restore();
  c.translate(0.6, 2.52);
  const planet = c.createRadialGradient(0, 0, 2.08, 0, 0, 2.52);
  planet.addColorStop(0, "#191743");
  planet.addColorStop(0.73, "#493680");
  planet.addColorStop(0.93, "#8958cd");
  planet.addColorStop(1, "#ffbfdd");
  c.fillStyle = planet;
  c.beginPath();
  c.arc(0, 0, 2.52, 0, tau);
  c.fill();
  c.shadowColor = "#ffbedd";
  c.shadowBlur = 28;
  arc(2.52, 0.005, "#fff4ee");
  c.restore();

  // Inset graduations and glass reflections in the bezel.
  arc(0.816, 0.035, "#191532");
  arc(0.804, 0.006, "#d4caff");
  arc(0.878, 0.058, "#111328");
  for (let i = 0; i < 180; i++) {
    const major = i % 5 === 0;
    arc(0.877, major ? 0.031 : 0.013, major ? "#c4bfff" : "#777db8", (i * tau) / 180, 0.004);
  }
  arc(0.923, 0.004, "#776fa2");
  arc(0.984, 0.087, "#252344");
  for (let i = 0; i < 12; i++) {
    arc(0.987, 0.085, "#100e20", (i * tau) / 12, 0.016);
    arc(0.987, 0.007, "#100e20", (i * tau) / 12 + 0.065, 0.4);
  }
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  return map;
}

function Airlock({ color, motion }: { color: string; motion: boolean }) {
  const windowMap = useMemo(observationWindow, []);
  useEffect(() => () => windowMap.dispose(), [windowMap]);
  const dial = useRef<Group>(null!);
  useFrame(({ clock }) => {
    if (motion) dial.current.rotation.z = 0.15 * Math.sin(clock.elapsedTime * 0.28);
  });
  return (
    <group position={[0, 0.345, -0.8]}>
      <mesh>
        <planeGeometry args={[2.4, 2.4]} />
        <meshBasicMaterial map={windowMap} toneMapped={false} />
      </mesh>
      <mesh position-z={0.012}>
        <torusGeometry args={[0.834, 0.022, 10, 120]} />
        <meshStandardMaterial color="#65608c" metalness={0.5} roughness={0.38} />
      </mesh>
      <group ref={dial} position-z={0.033}>
        {[0, 1, 2, 3].map((i) => (
          <mesh key={i} rotation-z={(i * tau) / 4 + 0.225}>
            <ringGeometry args={[0.826, 0.837, 42, 1, 0, 1.12]} />
            <meshBasicMaterial color={color} toneMapped={false} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

function Console({ side, color }: { side: number; color: string }) {
  return (
    <group position={[side * 0.863, 0.089, -0.295]} rotation-y={-side * 0.46}>
      <Shadow position-y={-0.23} scale={[0.92, 0.55, 1]} opacity={0.88} colorStop={0.36} />
      <RoundedBox
        position-y={-0.139}
        args={[0.45, 0.19, 0.162]}
        radius={0.018}
        smoothness={2}
        bevelSegments={2}
      >
        <meshStandardMaterial color="#383451" roughness={0.6} />
      </RoundedBox>
      <mesh position={[0, -0.135, 0.083]}>
        <planeGeometry args={[0.397, 0.012]} />
        <meshBasicMaterial color="#11132f" />
      </mesh>
      <mesh position={[-side * 0.162, -0.135, 0.084]}>
        <planeGeometry args={[0.05, 0.006]} />
        <meshBasicMaterial color={color} toneMapped={false} />
      </mesh>
      <group rotation-x={-0.65}>
        <RoundedBox args={[0.5, 0.194, 0.073]} radius={0.015} smoothness={2} bevelSegments={2}>
          <meshStandardMaterial color="#535079" roughness={0.44} />
        </RoundedBox>
        <mesh position-z={0.038}>
          <planeGeometry args={[0.455, 0.155]} />
          <meshBasicMaterial color="#11132f" />
        </mesh>
        {[0.24, 0.14, 0.181, 0.076].map((w, i) => (
          <mesh key={i} position={[-0.195 + w / 2, 0.048 - i * 0.03, 0.039]}>
            <planeGeometry args={[w, 0.008]} />
            <meshBasicMaterial color={i === 0 ? color : "#8c76d3"} />
          </mesh>
        ))}
        <mesh position={[0.133, 0.004, 0.039]}>
          <ringGeometry args={[0.043, 0.051, 32, 1, 0, 5.25]} />
          <meshBasicMaterial color={color} />
        </mesh>
      </group>
    </group>
  );
}

function Turntable({ color }: { color: string }) {
  return (
    <>
      <mesh position-y={-0.143} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[8, 6]} />
        <meshLambertMaterial color="#241d3f" />
      </mesh>
      <Shadow position-y={-0.14} opacity={0.72} colorStop={0.58} scale={[1.64, 1.64, 1]} />
      <mesh position-y={-0.086}>
        <cylinderGeometry args={[0.51, 0.59, 0.109, 96]} />
        <meshStandardMaterial
          color="#393359"
          roughness={0.52}
          metalness={0.32}
          emissive={color}
          emissiveIntensity={0.035}
        />
      </mesh>
      <mesh position-y={-0.041} rotation-x={Math.PI / 2}>
        <torusGeometry args={[0.52, 0.009, 8, 96]} />
        <meshBasicMaterial color={color} toneMapped={false} />
      </mesh>
      <mesh position-y={-0.017} receiveShadow>
        <cylinderGeometry args={[0.533, 0.524, 0.034, 96]} />
        <meshStandardMaterial color="#575078" roughness={0.56} metalness={0.19} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={0.001}>
        <ringGeometry args={[0.476, 0.483, 96]} />
        <meshBasicMaterial color="#d3bbff" />
      </mesh>
      <Shadow position-y={0.002} opacity={0.88} colorStop={0.16} scale={[0.92, 0.64, 1]} />
    </>
  );
}

function Room({ avatar, drive, turn }: Props & { turn: Turn }) {
  const root = useRef<Group>(null!);
  const color = driveColors[drive];
  const camera = useThree((s) => s.camera);
  const { width, height } = useThree((s) => s.size);
  const motion = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  useLayoutEffect(() => {
    const distance = Math.max(3, (2.24 * height) / width);
    camera.position.set(0, 0.465 + distance * 0.18, distance);
    camera.lookAt(0, 0.465, 0);
  }, [camera, width, height]);
  useFrame((_, dt) => {
    if (turn.pointer === undefined) turn.yaw = MathUtils.damp(turn.yaw, 0, 3.8, dt);
    root.current.rotation.y = MathUtils.damp(root.current.rotation.y, turn.yaw, 18, dt);
  });
  return (
    <>
      <color attach="background" args={["#14122c"]} />
      <mesh position-z={-0.805}>
        <planeGeometry args={[12, 6]} />
        <meshBasicMaterial color="#14122c" toneMapped={false} />
      </mesh>
      <hemisphereLight args={["#ffedf7", "#b1a3ff", 1.33]} />
      <directionalLight
        position={[2.4, 3.8, 3.6]}
        color="#ffe1c9"
        intensity={2.25}
        castShadow
        shadow-mapSize={[512, 512]}
        shadow-normalBias={0.004}
        shadow-camera-left={-0.85}
        shadow-camera-right={0.85}
        shadow-camera-top={1.16}
        shadow-camera-bottom={-0.7}
      />
      <directionalLight position={[-3, 1.3, 1.8]} color="#ddebff" intensity={0.94} />
      <directionalLight position={[-1.3, 1.65, -2.5]} color="#c7a6ff" intensity={4.5} />
      <Airlock color={color} motion={motion} />
      <Console side={-1} color={color} />
      <Console side={1} color={color} />
      <Turntable color={color} />
      <group ref={root}>
        <Suspense fallback={null}>
          <StageCharacter key={avatar} avatar={avatar} motion={motion} />
        </Suspense>
      </group>
    </>
  );
}

export function WorkshopStage(props: Props) {
  const turn = useRef<Turn>({ yaw: 0, x: 0 }).current;
  return (
    <div
      style={{ width: "100%", height: "100%", touchAction: "pan-y", cursor: "grab" }}
      onPointerDown={(e) => {
        if (!e.isPrimary || e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        turn.pointer = e.pointerId;
        turn.x = e.clientX;
      }}
      onPointerMove={(e) => {
        if (turn.pointer !== e.pointerId) return;
        turn.yaw = MathUtils.clamp(
          turn.yaw + ((e.clientX - turn.x) * tau) / e.currentTarget.clientWidth,
          -Math.PI,
          Math.PI
        );
        turn.x = e.clientX;
      }}
      onLostPointerCapture={(e) => {
        if (turn.pointer === e.pointerId) turn.pointer = undefined;
      }}
    >
      <Canvas
        camera={{ fov: 30, near: 0.1, far: 16 }}
        dpr={[1, 1.65]}
        shadows
        gl={{ antialias: true, alpha: false }}
      >
        <Room {...props} turn={turn} />
      </Canvas>
    </div>
  );
}
