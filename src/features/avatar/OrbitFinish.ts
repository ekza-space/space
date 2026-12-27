import { createContext, useContext, useLayoutEffect, type RefObject } from "react";
import { Object3D, Mesh, MeshStandardMaterial, type Material } from "three";
import { ORBIT_AVATAR } from "./defaultAvatars";

export const OrbitFinish = createContext<string | null>(null);

// The bundled Orbit model has a pearl vertex gradient. In a room that
// supplies a different finish, swap the material only on the cloned rig.
export function useOrbitFinish(
  target: Object3D | RefObject<Object3D | null>,
  url: string,
  override?: string,
) {
  const room = useContext(OrbitFinish);
  const color = override ?? room;
  useLayoutEffect(() => {
    if (!color || url !== ORBIT_AVATAR.url) return;
    const root = target instanceof Object3D ? target : target.current;
    if (!root) return;
    const satin = new MeshStandardMaterial({ color, metalness: 0.61, roughness: 0.46 });
    const originals = new Map<Mesh, Material | Material[]>();
    root.traverse((node) => {
      if (!(node instanceof Mesh)) return;
      originals.set(node, node.material);
      node.material = satin;
    });
    return () => {
      originals.forEach((material, mesh) => {
        mesh.material = material;
      });
      satin.dispose();
    };
  }, [target, url, color]);
}
