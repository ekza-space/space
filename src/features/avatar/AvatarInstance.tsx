import { useLayoutEffect, useRef } from "react";
import { SkinnedMesh, type Group, type Skeleton } from "three";
import { AvatarModel, type AvatarModelProps } from "@ekza/avatar-renderer/model";
import { ORBIT_AVATAR } from "./defaultAvatars";

// AvatarModel first mounts a cloned glTF skeleton, then replaces it with
// the asynchronously parsed VRM. Only the VRM is disposed by the renderer.
// Capture the original instance before that swap. Its mesh data is shared.
export function AvatarInstance(props: AvatarModelProps) {
  const root = useRef<Group>(null);
  useLayoutEffect(() => {
    const skeletons = new Set<Skeleton>();
    root.current?.traverse(node => {
      if (node instanceof SkinnedMesh) skeletons.add(node.skeleton);
    });
    return () => skeletons.forEach(skeleton => skeleton.dispose());
  }, [props.url]);

  // At the same world speed, level players (scale 1) travel four times
  // as many body lengths as social avatars. The wardrobe previews a walk.
  const run = props.url === ORBIT_AVATAR.url && props.animState === "walk" && props.avatarScale === 1;
  const animation = props.animation ?? (run ? "run" : undefined);
  return <group ref={root}><AvatarModel {...props} animation={animation} /></group>;
}
