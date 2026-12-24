import { Component, Suspense, useMemo, type ReactNode } from "react";
import { useLoader } from "@react-three/fiber";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { Prop } from "./catalog";

class Fallback extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? <Placeholder /> : this.props.children;
  }
}

function Placeholder() {
  return (
    <mesh position-y={0.5}>
      <boxGeometry />
      <meshBasicMaterial color="#79efec" wireframe />
    </mesh>
  );
}

function Rendition({ item }: { item: Prop }) {
  const gltf = useLoader(GLTFLoader, "/room-props/" + item.sha256 + ".glb");
  // Share buffers/materials but never a parent, transform or object ID.
  const object = useMemo(() => gltf.scene.clone(), [gltf.scene]);
  return <primitive object={object} dispose={null} />;
}

export default function PropModel({ item }: { item: Prop }) {
  return (
    <Fallback key={item.sha256}>
      <Suspense fallback={<Placeholder />}>
        <Rendition item={item} />
      </Suspense>
    </Fallback>
  );
}
