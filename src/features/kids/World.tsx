import { Component, Suspense, useEffect, useMemo, useRef, useSyncExternalStore, type ReactNode } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Html } from "@react-three/drei/web/Html.js";
import { Shadow } from "@react-three/drei/core/Shadow.js";
import { CuboidCollider, CylinderCollider, RigidBody } from "@react-three/rapier";
import { Group, LoopOnce, MathUtils } from "three";
import { Walker, type WalkerProps } from "../scenes/Walker";
import { dispose } from "../academy/kit";
import { KITTEN_AVATAR } from "../avatar/defaultAvatars";
import { useHallAvatar } from "../portal-hall/useHallAvatar";
import { tr } from "../../i18n";
import { doorIds, spawn, type KidsSession } from "./session";
import { letterSummary } from "./letters";
import { courses } from "./courses";
import { loadLocal } from "../game-portals/learning";
import { useEkza } from "../ekza/store";
import Landscape from "./Landscape";
import { paths } from "./architecture";
import Gateway from "./Gateway";

function Guide({ session, enabled }: { session: KidsSession; enabled: boolean }) {
  const account = useEkza().account?.account.id;
  const { model, idle, action, mixer, head } = useHallAvatar(KITTEN_AVATAR.url);
  const hello = action("Hop and Hello");
  const actor = useRef<Group>(null!);
  const label = useRef<HTMLDivElement>(null);
  const narrow = useThree((state) => state.size.width / state.size.height < 0.85);
  const reduced = useMemo(() => matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  const elapsed = useRef(0);
  useEffect(() => {
    if (!reduced) {
      hello.reset().setLoop(LoopOnce, 1).setEffectiveWeight(1).play();
      hello.time = 0.92;
    }
  }, [hello, reduced]);
  useFrame(({ camera }, delta) => {
    const group = actor.current;
    const [x, , z] = session.position;
    const dx = x - group.position.x,
      dz = z - group.position.z;
    const distance = Math.hypot(dx, dz);
    const dt = Math.min(0.08, delta);
    group.visible = camera.position.distanceToSquared(group.position) > 2.5 && distance > 0.85;
    if (label.current) label.current.hidden = !group.visible || !enabled || distance > 6;
    if (!group.visible || reduced) return;
    elapsed.current += dt;
    const wave = hello.isRunning() ? 1 - MathUtils.smoothstep(hello.time, 3.54, 3.96) : 0;
    hello.setEffectiveWeight(wave);
    idle.setEffectiveWeight(1 - wave);
    const yaw = Math.atan2(dx, dz);
    const turn = MathUtils.euclideanModulo(yaw - group.rotation.y + Math.PI, Math.PI * 2) - Math.PI;
    group.rotation.y += turn * (1 - Math.exp(-6 * dt));
    mixer.update(dt);
    if (!wave)
      head?.rotation.set(
        -0.05,
        0.05 * Math.cos(elapsed.current),
        0.1 * Math.sin(1.7 * elapsed.current),
        "YXZ"
      );
  });
  const welcome = useMemo(() => {
    const letter = letterSummary(loadLocal(courses.letters, account).value)?.resume;
    if (letter) return tr("Продолжим букву {0}?", letter);
    if (loadLocal(courses.math, account).progress?.active) return tr("Продолжим математику?");
    return session.returning ? tr("Во что сыграем теперь?") : tr("Выбирай буквы или счёт!");
  }, [account, session]);
  return (
    <group ref={actor} position={[narrow ? 1.85 : 2.92, 0, 2.3]} rotation-y={-0.45}>
      <primitive object={model} scale={2.75} dispose={null} />
      <Shadow position-y={0.076} scale={[2.08, 1.51, 1]} opacity={0.45} colorStop={0.16} />
      <mesh
        position-y={1.22}
        visible={false}
        onClick={(e) => {
          if (e.delta > 5 || !enabled || !actor.current.visible) return;
          e.stopPropagation();
          session.showMenu(true);
        }}
      >
        <capsuleGeometry args={[0.68, 1.24, 4, 8]} />
      </mesh>
      <Html ref={label} center position={[0, -0.04, 0]} zIndexRange={[860, 810]}>
        <button
          className="kids-speech"
          type="button"
          aria-label={tr("Котёнок покажет игры")}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => session.showMenu(true)}
          disabled={!enabled}
        >
          {welcome}
        </button>
      </Html>
    </group>
  );
}

// Losing an optional avatar file must not disable play or the exit.
class OptionalGuide extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? null : <Suspense fallback={null}>{this.props.children}</Suspense>;
  }
}

const rim = Array.from({ length: 32 }, (_, i) => (i * Math.PI) / 16);
type Props = Omit<WalkerProps, "onMovement" | "nickname"> & { session: KidsSession };
export default function World({ session, enabled, ...player }: Props) {
  const menu = useSyncExternalStore(session.subscribe, session.snapshot);
  const active = enabled && !menu;
  const ground = useMemo(paths, []);
  useEffect(() => () => dispose(ground), [ground]);
  return (
    <>
      <hemisphereLight args={["#fff7dd", "#ffe2cb", 1.94]} />
      <directionalLight position={[5, 12, 8]} intensity={2.02} color="#fff4e0" />
      <Landscape />
      <primitive object={ground} dispose={null} />
      {doorIds.map((id) => (
        <Gateway id={id} session={session} key={id} enabled={active} />
      ))}
      <OptionalGuide>
        <Guide session={session} enabled={active} />
      </OptionalGuide>
      <RigidBody type="fixed" colliders={false}>
        <CylinderCollider args={[0.25, 11]} position={[0, -0.25, 0]} />
        {rim.map((a) => (
          <CuboidCollider
            key={a}
            args={[1.05, 3, 0.12]}
            position={[10.57 * Math.sin(a), 3, 10.57 * Math.cos(a)]}
            rotation={[0, a, 0]}
          />
        ))}
      </RigidBody>
      <Walker
        {...player}
        nickname=""
        spawn={spawn}
        enabled={active}
        onMovement={session.move}
        cameraLift={1.58}
        cameraDistance={7.55}
        aim={2.27}
        speed={4.9}
        shadowY={0.078}
        typing={false}
        open={false}
        thirdPerson
      />
    </>
  );
}
