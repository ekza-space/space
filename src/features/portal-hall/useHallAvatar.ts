import { useLayoutEffect, useMemo } from "react";
import { useLoader } from "@react-three/fiber";
import type { CalculatePosition } from "@react-three/drei/web/Html.js";
import { AnimationMixer, MathUtils, Mesh, MeshStandardMaterial, Skeleton, SkinnedMesh, Vector3 } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";

export function useHallAvatar(url: string) {
  const asset = useLoader(GLTFLoader, url);
  const avatar = useMemo(() => {
    const model = clone(asset.scene);
    // Keep skeletons, actions and night fill private to this NPC, while sharing
    // geometry and textures with the other copies of Orbit and Orbit Kitten.
    const skeletons = new Set<Skeleton>();
    const fill = new Map<MeshStandardMaterial, MeshStandardMaterial>();
    model.traverse((o) => {
      if (o instanceof SkinnedMesh) skeletons.add(o.skeleton);
      if (!(o instanceof Mesh) || !(o.material instanceof MeshStandardMaterial)) return;
      const base = o.material;
      if (!fill.has(base)) {
        const material = base.clone();
        material.emissiveMap = base.map;
        fill.set(base, material);
      }
      o.material = fill.get(base);
    });
    const mixer = new AnimationMixer(model);
    const action = (name: string) => mixer.clipAction(asset.animations.find((c) => c.name.startsWith(name))!);
    return {
      model,
      mixer,
      action,
      idle: action("idle"),
      head: model.getObjectByName("head"),
      light(daylight: number) {
        const bounce = 0.24 * (1 - daylight);
        fill.forEach((material, base) =>
          material.emissive.copy(base.color).multiplyScalar(bounce).add(base.emissive)
        );
      },
      dispose() {
        // Suspense can replay layout effects when another guest loads.
        // Keep bindings with their private mixer for as long as actions live.
        mixer.stopAllAction();
        fill.forEach((material) => material.dispose());
        skeletons.forEach((skeleton) => skeleton.dispose());
      },
    };
  }, [asset]);

  useLayoutEffect(() => {
    avatar.idle.play();
    return avatar.dispose;
  }, [avatar]);
  return avatar;
}

// Keep interactive names inside the screen while the character is in view.
export function useHallLabelPosition(inset: number, compactInset = inset) {
  return useMemo<CalculatePosition>(() => {
    const point = new Vector3();
    return (object, camera, { width, height }) => {
      point.setFromMatrixPosition(object.matrixWorld).project(camera);
      const edge = Math.min(width / 2, Math.min(width, height) <= 540 ? compactInset : inset);
      const x = MathUtils.clamp(((1 + point.x) * width) / 2, edge, width - edge);
      return [Math.abs(point.x) <= 1 ? x : -300, ((1 - point.y) * height) / 2];
    };
  }, [inset, compactInset]);
}
