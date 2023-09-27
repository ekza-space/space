import { Canvas } from "@react-three/fiber";
import { Physics } from "@react-three/rapier";
import { Stats, KeyboardControls, OrbitControls } from "@react-three/drei";
import { Player } from "./components/player";
import { Ground } from "./components/Ground";

export default function App() {
  return (
    <>
      <KeyboardControls
        map={[
          { name: "forward", keys: ["ArrowUp", "w", "W"] },
          { name: "backward", keys: ["ArrowDown", "s", "S"] },
          { name: "left", keys: ["ArrowLeft", "a", "A"] },
          { name: "right", keys: ["ArrowRight", "d", "D"] },
          { name: "jump", keys: ["Space"] },
        ]}
      >
        <Canvas camera={{ position: [5, 3, 14] }}>
          <Stats showPanel={0} />
          <ambientLight castShadow intensity={1} />
          <directionalLight
            castShadow
            intensity={3}
            color="white"
            position={[0, 1, 0]}
          />
          <OrbitControls />
          <Physics gravity={[0, -15, 0]}>
            <Ground />
            <Player />
            {/* <PointerLockControls /> */}
          </Physics>
        </Canvas>
      </KeyboardControls>
    </>
  );
}
