import * as React from "react";
import * as Fiber from "@react-three/fiber";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

export function GameCamera({ children }: { children: React.ReactNode }) {
  const anchor = React.useRef<THREE.Group>(null!);
  const get = Fiber.useThree(s => s.get);
  const set = Fiber.useThree(s => s.set);
  const element = Fiber.useThree(s => s.gl.domElement);
  const size = Fiber.useThree(s => s.size);
  const controls = React.useRef<OrbitControls | null>(null);
  const camera = React.useMemo(() => new THREE.PerspectiveCamera(39, 1, 0.03, 1400), []);

  React.useLayoutEffect(() => {
    const previous = get().camera;
    set({ camera });
    const orbit = new OrbitControls(camera, element);
    orbit.enablePan = false;
    orbit.enableDamping = true;
    orbit.maxPolarAngle = Math.PI * 0.62;
    controls.current = orbit;
    return () => {
      controls.current = null;
      orbit.dispose();
      if (get().camera === camera) set({ camera: previous });
    };
  }, [camera, element, get, set]);
  React.useLayoutEffect(() => {
    const orbit = controls.current;
    if (!orbit || !anchor.current) return;
    const group = anchor.current;
    group.updateWorldMatrix(true, false);
    const center = group.localToWorld(new THREE.Vector3(0, -0.35, 0));
    const scale = group.getWorldScale(new THREE.Vector3());
    const radius = Math.max(Math.abs(scale.x), Math.abs(scale.y), Math.abs(scale.z), 0.1);
    const aspect = Math.max(0.1, size.width / size.height);
    // In portrait the plate may crop, while both endpoints stay inside the playable area.
    const distance = 4.65 * radius / Math.min(aspect * 1.40, 1);
    const heading = new THREE.Vector3(0.49, 0.38, 0.78).normalize()
      .applyQuaternion(group.getWorldQuaternion(new THREE.Quaternion()));
    camera.aspect = aspect;
    camera.near = Math.max(0.001, distance / 320);
    camera.far = Math.max(1000, distance * 12);
    camera.updateProjectionMatrix();
    camera.position.copy(center).addScaledVector(heading, distance);
    orbit.target.copy(center);
    orbit.minDistance = distance * 0.65;
    orbit.maxDistance = distance * 1.8;
    orbit.update();
  }, [size.width, size.height, camera]);
  Fiber.useFrame(() => controls.current?.update());
  return <group ref={anchor}>{children}</group>;
}
