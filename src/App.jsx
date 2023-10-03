import { Canvas } from "@react-three/fiber";
import { Physics } from "@react-three/rapier";
import { Stats, KeyboardControls, OrbitControls } from "@react-three/drei";
import { Player } from "./components/player";
import { Ground } from "./components/Ground";
import Header from "./components/header";

export default function App() {
  const date = new Date();
  const hours = date.getHours();
  let value;
  if (hours >= 19 || hours <= 7) {
    // NIGHT - black
    value = 0;
  } else if (hours >= 8) {
    // DAY - white
    value = 255;
  }
  const colorValue = `rgb(${value}, ${value}, ${value})`;

  return (
    <>
      <Header />
      <KeyboardControls
        map={[
          { name: "forward", keys: ["ArrowUp", "w", "W"] },
          { name: "backward", keys: ["ArrowDown", "s", "S"] },
          { name: "left", keys: ["ArrowLeft", "a", "A"] },
          { name: "right", keys: ["ArrowRight", "d", "D"] },
          { name: "jump", keys: ["Space"] },
        ]}
      >
        <Canvas
          camera={{ position: [5, 3, 14], near: 0.1, far: 1000, fov: 75 }}
          style={{ backgroundColor: colorValue }}
        >
          {/* <Stats showPanel={0} /> */}
          <ambientLight castShadow intensity={0.5} />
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
