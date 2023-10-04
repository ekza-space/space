import { useGLTF, useAnimations, useKeyboardControls } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useState } from "react";

export function UserWrapper({ position, id }) {
  return (
    <mesh position={position}>
      <sphereGeometry args={[2, 16, 16]} />
      <meshStandardMaterial color={"orange"} />
    </mesh>
  );
}

export function ClearCharacter() {
  return (
    <mesh position={[0, 3, 0]}>
      <sphereGeometry args={[3, 16, 16]} />
      <meshStandardMaterial color={"orange"} />
    </mesh>
  );
}

export function Character({ charPath, rotationY = 0, position = null }) {
  const [, getKeys] = useKeyboardControls();
  const [move, setMove] = useState(false);
  const [prevState, setPrevState] = useState("idle");

  // const model = useGLTF(`models/${charPath}.glb`);
  const model = useGLTF(`https://ekza.io/ipfs/${charPath}`);
  const { actions } = useAnimations(model.animations, model.scene);

  model.scene.traverse((object) => {
    if (object.isMesh) {
      object.castShadow = true;
      object.frustumCulled = false;
    }
  });

  useFrame(() => {
    const { forward, backward, left, right, jump } = getKeys();
    let buttonPressed = forward || backward || left || right || jump;
    if (buttonPressed && prevState !== "walk") {
      console.log("set walk...");
      setPrevState("walk");
      setMove(true);
      console.log("set true");
    }

    if (!buttonPressed && prevState !== "idle") {
      console.log("set idle...");
      setPrevState("idle");
      setMove(false);
      console.log("set false");
    }
  });

  useEffect(() => {
    console.log("play idle...");
    actions.idle.play();
  }, []);

  useEffect(() => {
    if (move && prevState == "walk") {
      actions.idle.fadeOut(0.2);
      actions.walk.play();
      actions.walk.reset().fadeIn(0.2);
      console.log("play walk cycle!");
    }

    if (!move && prevState == "idle") {
      actions.walk.fadeOut(0.2);
      actions.idle.reset().fadeIn(0.2);
      console.log("play idle cycle!");
    }
  }, [move]);

  console.log("aimation model: ", model);
  return (
    <>
      {!position ? (
        <primitive rotation={[0, rotationY, 0]} object={model.scene} />
      ) : (
        <primitive
          rotation={[0, rotationY, 0]}
          object={model.scene}
          position={position}
        />
      )}
    </>
  );
}
