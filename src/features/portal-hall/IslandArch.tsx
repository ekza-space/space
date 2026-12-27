import { useEffect, useMemo } from "react";
import * as T from "three";
import { routes } from "./navigation";
import type { IslandGate } from "./islands";

type SignGate = IslandGate | "Origin";

function sign(id: SignGate) {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 212;
  const ctx = canvas.getContext("2d")!,
    { tint, title } = routes[id];
  ctx.fillStyle = "#0d1930";
  ctx.strokeStyle = tint;
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.roundRect(6, 6, 1012, 200, 94);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = tint;
  ctx.font = "bold 123px system-ui";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(title, 512, 96, 895);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}
export function GateSign({ id }: { id: SignGate }) {
  const map = useMemo(() => sign(id), [id]);
  useEffect(() => () => map.dispose(), [map]);
  if (id === "Origin") {
    // The central arch can be approached from both sides.
    return (
      <sprite position={[0, 12.85, 0]} scale={[8.4, 1.74, 1]}>
        <spriteMaterial map={map} alphaTest={0.1} toneMapped={false} />
      </sprite>
    );
  }
  return (
    <mesh position={[0, 2.87, 0.15]}>
      <planeGeometry args={[4.45, 0.92]} />
      <meshBasicMaterial map={map} transparent alphaTest={0.1} side={T.DoubleSide} toneMapped={false} />
    </mesh>
  );
}

const outline = [
  [0.42, 0],
  [0.45, 0.05],
  [0.45, 0.12],
  [0.36, 0.16],
  [0.37, 0.22],
  [0.26, 0.26],
  [0.18, 0.39],
  [0.12, 0.68],
  [0.24, 0.72],
  [0.24, 0.775],
  [0.19, 0.806],
  [0.32, 1.14],
  [0.24, 1.18],
  [0, 1.18],
].map(([r, y]) => new T.Vector2(r, y));
function Crown() {
  return (
    <group position-y={-0.78} scale={1.18}>
      <mesh>
        <latheGeometry args={[outline, 20]} />
        <meshStandardMaterial metalness={0.24} color="#fff4e1" />
      </mesh>
      <mesh position-y={1.32}>
        <boxGeometry args={[0.092, 0.37, 0.09]} />
        <meshStandardMaterial color="#ffd78a" />
      </mesh>
      <mesh position-y={1.36}>
        <boxGeometry args={[0.29, 0.085, 0.09]} />
        <meshStandardMaterial color="#ffd78a" />
      </mesh>
    </group>
  );
}
function Keys() {
  return (
    <group rotation={[0.35, 0, -0.14]}>
      {Array.from({ length: 10 }, (_, i) => (
        <group key={i} position-x={(i - 4.5) * 0.229}>
          <mesh>
            <boxGeometry args={[0.209, 1.13, 0.14]} />
            <meshStandardMaterial color="#fff5df" />
          </mesh>
          {![2, 6, 9].includes(i) && (
            <mesh position={[0.113, 0.23, 0.145]}>
              <boxGeometry args={[0.135, 0.69, 0.195]} />
              <meshStandardMaterial color="#201634" />
            </mesh>
          )}
        </group>
      ))}
    </group>
  );
}
export function IslandArch({
  id,
  position,
  yaw,
  enter,
}: {
  id: IslandGate;
  position: T.Vector3Tuple;
  yaw: number;
  enter: () => void;
}) {
  const tint = routes[id].tint;
  return (
    <group
      scale={1.4}
      position={position}
      rotation-y={yaw}
      onClick={(e) => {
        e.stopPropagation();
        if (e.delta <= 5) enter();
      }}
    >
      <group scale-y={2.04 / 1.87}>
        <mesh>
          <torusGeometry args={[2.044, 0.205, 10, 72]} />
          <meshStandardMaterial color="#e2ecfe" metalness={0.53} roughness={0.28} />
        </mesh>
        {[1.856, 2.184].map((r) => (
          <mesh key={r} position-z={0.135}>
            <torusGeometry args={[r, 0.047, 8, 72]} />
            <meshBasicMaterial color={tint} toneMapped={false} />
          </mesh>
        ))}
      </group>
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 1.72, -1.34, 0]}>
          <mesh>
            <cylinderGeometry args={[0.235, 0.41, 1.14, 8]} />
            <meshStandardMaterial metalness={0.43} color="#3b455d" />
          </mesh>
          <mesh position-y={0.45}>
            <cylinderGeometry args={[0.27, 0.28, 0.14, 8]} />
            <meshBasicMaterial color={tint} toneMapped={false} />
          </mesh>
        </group>
      ))}
      <GateSign id={id} />
      <group position={[0, 0.03, 0.43]}>
        {id === "Piano" ? (
          <Keys />
        ) : id === "Chess" ? (
          <Crown />
        ) : id === "Isles" ? (
          <group rotation={[0,0,-0.28]}>
            <mesh position-y={-0.21}>
              <cylinderGeometry args={[0.032,0.06,1.22,10]}/>
              <meshStandardMaterial color="#b4ab64"/>
            </mesh>
            {[-1,1].map(side=><mesh key={side} position={[side*.31,.2+side*.17,0]} rotation-z={-side*.83} scale={[.29,.57,.13]}>
              <icosahedronGeometry args={[1,1]}/>
              <meshStandardMaterial color={side>0?"#bdde70":"#73b67d"}/>
            </mesh>)}
          </group>
        ) : null}
      </group>
    </group>
  );
}
