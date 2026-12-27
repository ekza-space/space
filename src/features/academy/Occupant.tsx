import { tr } from "../../i18n";
import {
  Component,
  Suspense,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { useFrame } from "@react-three/fiber";
import {
  buildVrmAsset,
  disposeVrmAsset,
  configureAvatarModelScene,
  type AvatarVrmAsset,
} from "@ekza/avatar-renderer/model";
import * as T from "three";
import { AvatarInstance } from "../avatar/AvatarInstance";
import { KITTEN_AVATAR, ORBIT_AVATAR } from "../avatar/defaultAvatars";
import { useVerifiedAvatar } from "../ekza/useVerifiedAvatar";
import { resolveAssetUrl } from "../../assets/avatarAssets";
import type { Academy } from "./session";
import type { SeatProps } from "./Seats";
import { Pianist } from "./piano/Pianist";
import { KEY_BACK_Z, KEY_TOP_Y, PIANO_KEYS } from "./piano/keyboard";
import { canvasMap } from "./kit";

const V = T.Vector3;
type Practice = SeatProps["piano"];
// Drive the VRM normalized skeleton, never model-specific names. Use the
// shoulder span to identify the facing direction of the rest pose (0.x/1.x).
function seatedRig({ vrm }: AvatarVrmAsset) {
  const human = vrm.humanoid;
  human.autoUpdateHumanBones = true;
  human.resetNormalizedPose();
  const bone = (id: Parameters<typeof human.getNormalizedBoneNode>[0]) => {
    const b = human.getNormalizedBoneNode(id);
    if (!b) throw Error("Missing VRM bone " + id);
    return b;
  };
  const scene = vrm.scene;
  configureAvatarModelScene(scene, false);
  scene.updateMatrixWorld(true);
  const hips = bone("hips").getWorldPosition(new V()),
    head = bone("head");
  const height = head.getWorldPosition(new V()).y - hips.y;
  if (!(height > 0)) throw Error("Invalid seated height");
  // Include hats and oversized heads. Bone height alone over-scales
  // stylized bodies with short torsos, sometimes hiding the board.
  const crown = new T.Box3().setFromObject(scene, true).max.y - hips.y;
  const scale = Math.min(0.616 / height, 1.005 / Math.max(crown, height));
  const forward = bone("leftUpperArm").getWorldPosition(new V()).x < hips.x ? 1 : -1;
  const arms = (["left", "right"] as const).map((side, i) => {
    const s = i === 0 ? -1 : 1;
    bone(`${side}UpperLeg`).rotation.x = forward * 1.41;
    bone(`${side}LowerLeg`).rotation.x = -forward * 1.39;
    const arm = bone(`${side}UpperArm`),
      elbow = bone(`${side}LowerArm`),
      hand = bone(`${side}Hand`);
    const shoulder = arm.getWorldPosition(new V()).sub(hips).multiplyScalar(scale);
    const upper = elbow.position.length() * scale,
      lower = hand.position.length() * scale;
    if (Math.min(upper, lower) < 0.01) throw Error("Invalid arm length");
    const u = elbow.position.clone().normalize(),
      v = hand.position.clone().normalize();
    const target = new V(s * 0.21, 0.289, -0.398),
      dest = new V(),
      dir = new V(),
      bend = new V(),
      fore = new T.Quaternion();
    return (piano: Practice, dt: number) => {
      const active = piano?.snapshot().active;
      const notes = active?.filter((n) => n.side === side);
      const note = notes?.[notes.length - 1];
      const key = note && PIANO_KEYS[note.midi - 21];
      if (key)
        dest.set(
          key.x * 0.49,
          (KEY_TOP_Y + (key.white ? 0 : 0.048) - 1.14) * 0.49,
          (KEY_BACK_Z + key.length * 0.77 - 3.04) * 0.49,
        );
      else dest.set(s * 0.21, piano ? 0.32 : 0.286, piano ? -0.475 : -0.393);
      target.lerp(dest, 1 - Math.exp(-dt * (key ? 35 : 11)));
      dir.set(target.x * forward, target.y, target.z * forward).sub(shoulder);
      const distance = T.MathUtils.clamp(
        dir.length(),
        Math.abs(upper - lower) + 0.005,
        upper + lower - 0.005,
      );
      dir.normalize();
      const along = (upper * upper - lower * lower + distance * distance) / (2 * distance);
      bend.set(s * 0.4 * forward, -1, 0.27 * forward);
      bend
        .addScaledVector(dir, -bend.dot(dir))
        .setLength(Math.sqrt(Math.max(0, upper * upper - along * along)))
        .addScaledVector(dir, along);
      arm.quaternion.setFromUnitVectors(u, bend.normalize());
      fore.setFromUnitVectors(v, dir.multiplyScalar(distance).addScaledVector(bend, -upper).normalize());
      elbow.quaternion.copy(arm.quaternion).invert().multiply(fore);
      hand.quaternion
        .copy(fore)
        .invert()
        .multiply(fore.setFromUnitVectors(v, dir.set(0, -0.22, -forward).normalize()));
    };
  });
  return {
    scale,
    hips: hips.clone().negate(),
    yaw: forward === 1 ? 0 : Math.PI,
    scene,
    frame: (piano: Practice, t: number, dt: number) => {
      head.rotation.x = forward * ((piano ? -0.18 : -0.095) + 0.015 * Math.sin(t * 1.77));
      arms.forEach((arm) => arm(piano, dt));
      vrm.update(Math.min(dt, 0.1));
    },
  };
}

function Seated({ url, piano }: { url: string; piano?: Practice }) {
  const [rig, set] = useState<ReturnType<typeof seatedRig> | "glb">();
  useEffect(() => {
    let live = true,
      owned: AvatarVrmAsset | undefined;
    void buildVrmAsset(url)
      .then((asset) => {
        if (!live) {
          disposeVrmAsset(asset);
          return;
        }
        owned = asset;
        set(seatedRig(asset));
      })
      .catch(() => {
        if (live) set("glb");
      });
    return () => {
      live = false;
      if (owned) disposeVrmAsset(owned);
    };
  }, [url]);
  useFrame(({ clock }, dt) => {
    if (rig && rig !== "glb") rig.frame(piano, clock.elapsedTime, dt);
  });
  if (rig === "glb")
    return (
      <group position={[0.62, -0.51, 0]}>
        <AvatarInstance url={url} rotationY={Math.PI} targetHeight={1.46} />
      </group>
    );
  if (!rig) return null;
  return (
    <group scale={rig.scale} rotation-y={rig.yaw}>
      <group position={rig.hips}>
        <primitive object={rig.scene} dispose={null} />
      </group>
    </group>
  );
}
function Badge({ name }: { name: string }) {
  const tag = useMemo(() => {
    const texture = canvasMap(512, 108),
      c = texture.image.getContext("2d")!;
    c.fillStyle = "#101d32e3";
    c.beginPath();
    c.roundRect(2, 2, 508, 104, 51);
    c.fill();
    c.font = "bold 60px system-ui";
    c.fillStyle = "#fff";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(name, 256, 50, 445);
    return texture;
  }, [name]);
  useEffect(() => () => tag.dispose(), [tag]);
  return (
    <sprite scale={[0.89, 0.188, 1]}>
      <spriteMaterial map={tag} depthWrite={false} toneMapped={false} />
    </sprite>
  );
}
class SafeModel extends Component<{ children: ReactNode; fallback: ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
export function Occupant({
  id,
  at,
  yaw = 0,
  size = 1,
  piano,
  standing,
  label,
  session,
  avatar,
}: SeatProps & { avatar: string; session: Academy }) {
  const { roster, pianoRoom } = useSyncExternalStore(session.subscribe, session.snapshot);
  const local = !id || roster?.id === id;
  const peer = !local ? roster?.peers[id!] : null;
  const path = useVerifiedAvatar(local ? avatar : peer?.avatar || ORBIT_AVATAR.url);
  const url = resolveAssetUrl(path) || ORBIT_AVATAR.url;
  const name = (local ? session.nickname : peer?.nickname) || tr("Гость");
  const builtin = (source: string) => standing ? (
    <AvatarInstance url={source} rotationY={Math.PI} targetHeight={1.5} />
  ) : (
    <group scale={0.49} position={[0, -0.5586, -1.4896]}>
      <Pianist avatar={source} piano={piano} concert={!!piano && pianoRoom === "conservatory"} />
    </group>
  );
  return (
    <group
      name={(tr("Academy visitor") + " ") + name}
      userData={{ visitor: id ?? "self" }}
      position={at}
      rotation-y={yaw}
      scale={size}
    >
      <Suspense fallback={null}>
        <SafeModel key={url} fallback={builtin(ORBIT_AVATAR.url)}>
          {url === ORBIT_AVATAR.url || url === KITTEN_AVATAR.url ? (
            builtin(url)
          ) : standing ? (
            <AvatarInstance url={url} rotationY={Math.PI} targetHeight={1.54} />
          ) : (
            <Seated url={url} piano={piano} />
          )}
        </SafeModel>
      </Suspense>
      {label && (
        <group position-y={standing ? 1.83 : 1.13}>
          <Badge name={name} />
        </group>
      )}
    </group>
  );
}
