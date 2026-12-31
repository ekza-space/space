import { Suspense, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useLoader, useThree } from "@react-three/fiber";
import { Shadow } from "@react-three/drei/core/Shadow.js";
import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { KITTEN_AVATAR, ORBIT_AVATAR } from "../avatar/defaultAvatars";
import { lookupProp, type Prop } from "../props/catalog";
import { arrange, backdrop, themes, type Theme } from "./stageDesign";

type StageProps = {
  avatar: "kitten" | "orbit";
  props: string[];
  style: Theme;
};

const tilt = 0.25;
const focus = 0.465;
const floor = -0.048;

function Camera({ theme, furnished }: { theme: Theme; furnished: boolean }) {
  const size = useThree((s) => s.size);
  const camera = useThree((s) => s.camera);
  const map = useMemo(() => backdrop(theme), [theme]);
  useEffect(() => () => map.dispose(), [map]);
  useLayoutEffect(() => {
    camera.position.set(0, focus + 7 * Math.sin(tilt), 7 * Math.cos(tilt));
    camera.rotation.x = -tilt;
    camera.zoom = Math.min(size.width / (furnished ? 2.73 : 1.65), size.height / (furnished ? 1.57 : 1.34));
    camera.updateProjectionMatrix();
  }, [camera, size, furnished]);
  return (
    <mesh position={[0, focus - 2 * Math.sin(tilt), -2 * Math.cos(tilt)]} rotation-x={-tilt}>
      <planeGeometry args={[5.12, 2.56]} />
      <meshBasicMaterial map={map} toneMapped={false} />
    </mesh>
  );
}

export function StageCharacter({ avatar, motion }: Pick<StageProps, "avatar"> & { motion: boolean }) {
  const kitten = avatar === "kitten";
  const asset = useLoader(GLTFLoader, kitten ? KITTEN_AVATAR.url : ORBIT_AVATAR.url);
  const { model, mixer, sleeves } = useMemo(() => {
    const model = clone(asset.scene);
    const sleeves: T.BufferGeometry[] = [];
    model.traverse((o) => {
      if (o instanceof T.Mesh) o.castShadow = true;
      if (!kitten || !(o instanceof T.SkinnedMesh) || o.material.name !== "Citrine") return;
      // The greeting bends long triangles of the orange arms through the knit.
      // Tuck just the hidden skin onto the sleeve axis in the kitten's bind pose.
      // SkeletonUtils shares geometry with the live hall, so edit a private copy.
      o.geometry = o.geometry.clone();
      sleeves.push(o.geometry);
      const { position, skinIndex } = o.geometry.attributes;
      for (let i = 0; i < position.count; i++) {
        const joint = o.skeleton.bones[skinIndex.getX(i)].name;
        if (/(UpperArm|Shoulder|chest)$/.test(joint)) position.setXYZ(i, position.getX(i), 0.473, 0);
      }
    });
    return { model, mixer: new T.AnimationMixer(model), sleeves };
  }, [asset, kitten]);
  const head = useMemo(() => model.getObjectByName("head"), [model]);
  const face = useRef<T.Group>(null!);
  const elapsed = useRef(0);

  useLayoutEffect(() => {
    const clip = asset.animations.find((c) =>
      kitten ? c.name.startsWith("Hop and Hello") : c.name === "idle"
    );
    mixer.clipAction(clip ?? asset.animations[0]).play();
    mixer.setTime(0);
    return () => {
      mixer.stopAllAction();
      mixer.uncacheRoot(model);
      const skeletons = new Set<T.Skeleton>();
      model.traverse((o) => {
        if (o instanceof T.SkinnedMesh) skeletons.add(o.skeleton);
      });
      skeletons.forEach((s) => s.dispose());
      sleeves.forEach((g) => g.dispose());
    };
  }, [asset, mixer, model, kitten, sleeves]);

  useFrame((_, dt) => {
    const t = (elapsed.current += motion ? Math.min(dt, 0.08) : 0);
    face.current.rotation.y = -0.13 + 0.12 * Math.sin(t * 0.81);
    if (!kitten) {
      mixer.setTime(t);
      return;
    }
    // The source clip includes a hop. Alternate its grounded greeting and
    // breathing sections so the ears stay framed on short phone screens.
    const phase = t % 9;
    const wave = phase < 1.65;
    mixer.setTime(wave ? 2.55 + phase : 0.52 + 0.49 * Math.sin(t * 1.55));
    if (head)
      head.rotation.set(-0.13 + 0.045 * Math.sin(t * 2.1), 0.08, 0.11 + 0.105 * Math.sin(t * 1.18), "YXZ");
  });
  return (
    <group ref={face}>
      <primitive
        object={model}
        scale={kitten ? 1.05 : 0.128}
        position-y={kitten ? 0 : 0.485}
        dispose={null}
      />
    </group>
  );
}

function Furniture({ item, pose }: { item: Prop; pose: number[] }) {
  const [x, z, yaw, scale] = pose;
  const asset = useLoader(GLTFLoader, "/room-props/" + item.sha256 + ".glb");
  const model = useMemo(() => {
    const clone = asset.scene.clone();
    clone.traverse((o) => {
      if (o instanceof T.Mesh) o.castShadow = o.receiveShadow = true;
    });
    return clone;
  }, [asset]);
  const rug = item.id === "solstice-rug";
  return (
    <group position={[x, floor, z]} rotation-y={yaw}>
      <primitive object={model} scale={scale} dispose={null} />
      {!rug && (
        <Shadow
          scale={[item.size[0] * scale * 1.4, item.size[2] * scale * 1.6, 1]}
          position-y={0.004}
          opacity={0.75}
          colorStop={0.32}
        />
      )}
    </group>
  );
}

function Plinth({ theme, furnished }: { theme: Theme; furnished: boolean }) {
  const palette = themes[theme];
  const radius = furnished ? 1.38 : 0.84;
  return (
    <>
      <group position={[0, floor, furnished ? -0.19 : 0]}>
        <mesh position-y={-0.09} receiveShadow>
          <cylinderGeometry args={[radius, radius - 0.035, 0.18, 96]} />
          <meshStandardMaterial color={palette.floor} roughness={0.58} />
        </mesh>
        <mesh rotation-x={Math.PI / 2} position-y={-0.02}>
          <torusGeometry args={[radius, 0.005, 6, 96]} />
          <meshBasicMaterial color={palette.rim} toneMapped={false} />
        </mesh>
        <mesh rotation-x={-Math.PI / 2} position-y={0.001}>
          <ringGeometry args={[radius - 0.067, radius - 0.064, 96]} />
          <meshBasicMaterial color={palette.rim} transparent opacity={0.5} />
        </mesh>
      </group>
      <mesh position-y={floor / 2} receiveShadow>
        <cylinderGeometry args={[0.45, 0.47, -floor, 80]} />
        <meshStandardMaterial color="#514164" roughness={0.55} />
      </mesh>
      <mesh position-y={0.001} rotation-x={-Math.PI / 2}>
        <ringGeometry args={[0.428, 0.435, 80]} />
        <meshBasicMaterial color={palette.halo} toneMapped={false} />
      </mesh>
      <Shadow position-y={0.003} opacity={0.82} colorStop={0.18} scale={[0.92, 0.63, 1]} />
    </>
  );
}

type Turn = { target: number; pointer?: number; start: number };
function Scene({ avatar, props, style, turn }: StageProps & { turn: Turn }) {
  const root = useRef<T.Group>(null!);
  const items = Array.from(new Set(props)).flatMap((id) => {
    const item = lookupProp(id);
    return item?.priceMinor === 0 && item.license === "CC0-1.0" ? [item] : [];
  });
  const furnished = items.length > 0;
  const poses = arrange(props);
  const motion = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  useFrame(({ clock }, dt) => {
    const idle = motion ? 0.046 * Math.sin(clock.elapsedTime * 0.48) : 0;
    const target = turn.pointer === undefined ? idle : turn.target;
    root.current.rotation.y = T.MathUtils.damp(root.current.rotation.y, target, 8, dt);
  });
  return (
    <>
      <color attach="background" args={[themes[style].sky]} />
      <Camera furnished={furnished} theme={style} />
      <hemisphereLight args={["#fff3ef", "#d0aed6", 1.35]} />
      <directionalLight
        position={[2.8, 3.8, 3.6]}
        color="#ffe7ce"
        intensity={2.25}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-normalBias={0.004}
        shadow-camera-left={-1.6}
        shadow-camera-right={1.6}
        shadow-camera-top={1.6}
        shadow-camera-bottom={-1.6}
      />
      <directionalLight position={[-3, 1.3, 1.8]} color="#dbe1ff" intensity={1.03} />
      <directionalLight position={[-0.6, 1.2, -2]} color={themes[style].halo} intensity={4.5} />
      <group ref={root}>
        <Plinth theme={style} furnished={furnished} />
        <Suspense fallback={null}>
          <StageCharacter key={avatar} avatar={avatar} motion={motion} />
        </Suspense>
        <Suspense fallback={null}>
          {items.map(
            (item) => poses[item.id] && <Furniture key={item.id} item={item} pose={poses[item.id]} />
          )}
        </Suspense>
      </group>
    </>
  );
}

export default function Stage(input: StageProps) {
  const turn = useRef<Turn>({ target: 0, start: 0 }).current;
  return (
    <div
      style={{ width: "100%", height: "100%", touchAction: "pan-y", cursor: "grab" }}
      onPointerDown={(e) => {
        if (!e.isPrimary || e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        turn.pointer = e.pointerId;
        turn.target = 0;
        turn.start = e.clientX;
      }}
      onPointerMove={(e) => {
        if (turn.pointer !== e.pointerId) return;
        turn.target = T.MathUtils.clamp((e.clientX - turn.start) / e.currentTarget.clientWidth, -0.34, 0.34);
      }}
      onLostPointerCapture={(e) => {
        if (turn.pointer === e.pointerId) turn.pointer = undefined;
      }}
    >
      <Canvas orthographic dpr={[1, 1.65]} shadows gl={{ antialias: true, alpha: false }}>
        <Scene {...input} turn={turn} />
      </Canvas>
    </div>
  );
}
