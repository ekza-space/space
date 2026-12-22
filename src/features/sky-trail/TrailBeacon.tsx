import { useEffect, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Billboard } from "@react-three/drei";
import type { Group } from "three";
import { draftKey, loadDraft, readTrail } from "./model";
import { cachedIsland } from "./cloud";
import { Island } from "./Island";

// A personal diorama in the otherwise empty first space. No physics,
// room object, or network identifier is allocated for this preview.
function localBoard(account?: string) {
  return (account && readTrail(cachedIsland(account, "1")?.code ?? "")) || loadDraft("1").board;
}

export default function TrailBeacon({ open, account }: { open?: () => void; account?: string }) {
  const [board, setBoard] = useState(() => localBoard(account));
  const floating = useRef<Group>(null);
  const { width, height } = useThree(s => s.size);
  const aspect = width / height;
  const right = Math.min(12, 12.6 * aspect);
  const scale = Math.min(.314, .319 * aspect);
  useEffect(() => {
    setBoard(localBoard(account));
    const refresh = (e: StorageEvent) => {
      if (!e.key || e.key === draftKey("1") || e.key.startsWith("ekza.trail.account.")) setBoard(localBoard(account));
    };
    window.addEventListener("storage", refresh);
    return () => window.removeEventListener("storage", refresh);
  }, [account]);
  useFrame(({ clock }) => {
    if (!floating.current) return;
    const t = clock.elapsedTime;
    floating.current.position.y = .22 * Math.sin(t * 1.32);
    floating.current.rotation.y = -.22 + .14 * Math.sin(t * .48);
  });
  return (
    <group position={[right * .949 - 3, height < 630 ? 6.7 : 7.93, -9.4 - right * .316]}
      onClick={e => {
        if (!open || e.delta > 5) return;
        e.stopPropagation();
        open();
      }}>
      <Billboard>
        <mesh scale={scale * 52} position-z={-scale * 21}>
          <planeGeometry />
          <shaderMaterial transparent depthWrite={false}
            vertexShader={`varying vec2 coords;
              void main() {
                coords = uv - .5;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
              }`}
            fragmentShader={`varying vec2 coords;
              void main() {
                vec3 sky = mix(vec3(.37,.19,.84), vec3(.15,.72,.95), coords.y + .5);
                gl_FragColor = vec4(sky, .69 * (1. - smoothstep(.08,.5,length(coords))));
              }`} />
        </mesh>
      </Billboard>
      <group ref={floating} scale={scale} rotation={[.57, -.22, 0]}>
        <Island board={board} />
        <mesh visible={false}>
          <boxGeometry args={[27,5,36]} />
          <meshBasicMaterial />
        </mesh>
      </group>
    </group>
  );
}
