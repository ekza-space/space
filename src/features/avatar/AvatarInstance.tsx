import { useOrbitFinish } from "./OrbitFinish";
import { useLayoutEffect, useRef } from "react";
import { SkinnedMesh, type Group, type Skeleton } from "three";
import { AvatarModel, type AvatarModelProps } from "@ekza/avatar-renderer/model";

// AvatarModel first mounts a cloned glTF skeleton, then replaces it with
// the asynchronously parsed VRM. Only the VRM is disposed by the renderer.
// Capture the original instance before that swap. Its mesh data is shared.
export function AvatarInstance(props: AvatarModelProps) {
  const root = useRef<Group>(null);
  useOrbitFinish(root, props.url);
  useLayoutEffect(() => {
    const skeletons = new Set<Skeleton>();
    root.current?.traverse(node => {
      if (node instanceof SkinnedMesh) skeletons.add(node.skeleton);
    });
    return () => skeletons.forEach(skeleton => skeleton.dispose());
  }, [props.url]);

  return <group ref={root}><AvatarModel {...props} /></group>;
}
