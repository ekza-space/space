import {
  AdditiveAnimationBlendMode,
  AnimationClip,
  MathUtils,
  Quaternion,
  QuaternionKeyframeTrack,
  Vector3,
  VectorKeyframeTrack,
  type KeyframeTrack,
  type Object3D,
} from "three";

// Orbit has no greeting clip. Its flexible arm uses sibling joints in the
// root's XZ plane. Rotate each link about its predecessor to keep its length
// and blend the displacement over the existing breathing animation.
export function orbitWave(model: Object3D) {
  const arm: Object3D[] = [];
  model.traverse((bone) => {
    if (/^DEF-Arm\d+R$/.test(bone.name)) arm.push(bone);
  });
  arm.sort((a, b) => a.name.localeCompare(b.name));
  if (arm.length < 2) return null;
  const times = Array.from({ length: 37 }, (_, i) => i / 15);
  const x = new Vector3();
  const axis = new Vector3(0, 1, 0);
  const rotation = new Quaternion();
  const delta = times.map(() => new Vector3());
  const tracks: KeyframeTrack[] = [];
  for (let i = 1; i < arm.length; i++) {
    const bone = arm[i];
    const segment = bone.position.clone().sub(arm[i - 1].position);
    const bend = MathUtils.smoothstep(i / (arm.length - 1), 0.16, 0.86);
    const positions: number[] = [];
    const rotations: number[] = [];
    times.forEach((t, frame) => {
      const lift = MathUtils.smoothstep(t, 0, 0.55) * (1 - MathUtils.smoothstep(t, 1.8, 2.4));
      const angle = lift * (0.32 + bend * (2.15 + 0.38 * Math.sin(10 * t)));
      rotation.setFromAxisAngle(axis, angle);
      delta[frame].add(x.copy(segment).applyQuaternion(rotation).sub(segment)).toArray(positions, frame * 3);
      rotation.toArray(rotations, frame * 4);
    });
    tracks.push(new VectorKeyframeTrack(bone.name + ".position", times, positions));
    tracks.push(new QuaternionKeyframeTrack(bone.name + ".quaternion", times, rotations));
  }
  return new AnimationClip("Welcome", 2.4, tracks, AdditiveAnimationBlendMode);
}
