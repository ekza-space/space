import { Component, Suspense, useMemo, useRef, type CSSProperties, type ReactNode } from "react";
import { useFrame } from "@react-three/fiber";
import { Html } from "@react-three/drei/web/Html.js";
import { Color, Group, MathUtils } from "three";
import { tr } from "../../i18n";
import { KITTEN_AVATAR, ORBIT_AVATAR } from "../avatar/defaultAvatars";
import { driveColors, talkToResident, useResidents, type Resident } from "../characters/world";
import type { LightCycle } from "./lightCycle";
import { lobby, type HallSession } from "./navigation";
import { useHallAvatar, useHallLabelPosition } from "./useHallAvatar";
import "./HallResidents.css";

type Props = { session: HallSession; cycle: LightCycle; enabled: boolean; mobile: boolean };

// Fixed spots around the flat plaza. Even with three characters the bridge,
// arrival slots and all portal approaches remain clear.
const spots = [
  [-2.72, 11.55],
  [-9.1, 8.3],
  [9.1, 8.3],
] as const;

// Recessed rim, illuminated edge and contact shadow in one draw call.
function Pedestal({ tint }: { tint: string }) {
  const uniforms = useMemo(() => ({ tint: { value: new Color(tint) } }), [tint]);
  return (
    <mesh position-y={-0.16}>
      <cylinderGeometry args={[1.06, 0.94, 0.32, 48]} />
      <shaderMaterial
        uniforms={uniforms}
        vertexShader={`
          varying vec3 p;
          void main(){
            p=position;
            gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
          }`}
        fragmentShader={`
          varying vec3 p;
          uniform vec3 tint;
          void main(){
            float d=length(p.xz);
            float ring=abs(d-.91);
            vec3 deck=mix(vec3(.012,.012,.034),vec3(.08,.095,.17),smoothstep(.2,.85,d));
            float glow=.34*exp(-16.*ring)+1.-smoothstep(.02,.02+fwidth(d),ring);
            float edge=1.-smoothstep(.03,.03+fwidth(p.y),abs(p.y-.076));
            gl_FragColor=vec4(deck+tint*(p.y>.159?glow:edge),1.);
            #include <colorspace_fragment>
          }`}
      />
    </mesh>
  );
}

function HallResident({ session, cycle, enabled, mobile, resident }: Props & { resident: Resident }) {
  const { id, avatar, drive, name, slot } = resident;
  const [x, z] = spots[slot];
  const tint = driveColors[drive];
  const restYaw = Math.atan2(lobby[0] - x, lobby[2] - z);
  const kitten = avatar === "kitten";
  const { model, mixer, head, light } = useHallAvatar(kitten ? KITTEN_AVATAR.url : ORBIT_AVATAR.url);
  const root = useRef<Group>(null!);
  const tag = useRef<HTMLDivElement>(null);
  const project = useHallLabelPosition(83, 64);
  const reduced = useMemo(() => matchMedia("(prefers-reduced-motion: reduce)"), []);
  const talk = () => talkToResident(id);

  useFrame(({ camera, size }, dt) => {
    const group = root.current;
    if (!group) return;
    const [px, py, pz] = session.position;
    const distance = Math.hypot(px - x, pz - z);
    group.visible =
      !session.snapshot().map &&
      distance < 35 &&
      (distance > 1 || py > 3.2) &&
      camera.position.distanceToSquared(group.position) > 1;
    if (tag.current) {
      // Only nearby tags appear on compact screens to leave room for the guide.
      const limit = mobile || size.height < 710 ? 11 : 16;
      tag.current.toggleAttribute("data-far", distance > 11);
      tag.current.hidden = !group.visible || !enabled || distance >= limit;
      tag.current.style.opacity = String(1 - MathUtils.smoothstep(distance, limit - 2, limit));
    }
    if (!group.visible) return;
    light(cycle.daylight.value);
    const step = Math.min(dt, 0.08);
    const yaw = distance < 10 ? Math.atan2(px - x, pz - z) : restYaw;
    const turn = MathUtils.euclideanModulo(yaw - group.rotation.y + Math.PI, 2 * Math.PI) - Math.PI;
    group.rotation.y += turn * (1 - Math.exp(-6 * step));
    mixer.update(reduced.matches ? 0 : step);
    if (head && !reduced.matches) {
      const t = mixer.time + slot * 1.4;
      head.rotation.set(-0.09, 0.06 * Math.sin(t), 0.12 * Math.sin(t * 1.5), "YXZ");
    }
  }, -0.5);

  return (
    <group ref={root} position={[x, 0.29, z]} rotation-y={restYaw}>
      <Pedestal tint={tint} />
      <primitive
        object={model}
        scale={kitten ? 2.76 : 0.334}
        position-y={kitten ? 0 : 1.266}
        dispose={null}
      />
      <mesh
        position-y={1.3}
        visible={false}
        onClick={(event) => {
          if (!enabled || !root.current.visible || event.delta > 5) return;
          event.stopPropagation();
          talk();
        }}
      >
        <capsuleGeometry args={[0.78, 1.1, 4, 8]} />
      </mesh>
      <Html
        ref={tag}
        position={[0, 2.89, 0]}
        zIndexRange={[790, 100]}
        className="hall-resident"
        calculatePosition={project}
      >
        <button
          type="button"
          disabled={!enabled}
          aria-label={name + " · NPC · " + tr("Chat")}
          style={{ "--resident-tint": tint } as CSSProperties}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            talk();
          }}
        >
          <span>
            <small>NPC</small>
            <bdi>{name}</bdi>
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinejoin="round"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M7 4h10a4 4 0 0 1 4 4v6a4 4 0 0 1-4 4h-6l-5 3v-3a4 4 0 0 1-3-4V8a4 4 0 0 1 4-4Z" />
              <path d="M8 11h.1m3.9 0h.1m3.9 0h.1" />
            </svg>
          </span>
        </button>
      </Html>
    </group>
  );
}

// A failed avatar download must not hide the rest of the cast or the hall.
class ResidentBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? null : <Suspense fallback={null}>{this.props.children}</Suspense>;
  }
}

export default function HallResidents(props: Props) {
  const residents = useResidents();
  return residents.map((resident) => (
    <ResidentBoundary key={resident.id + ":" + resident.avatar}>
      <HallResident {...props} resident={resident} />
    </ResidentBoundary>
  ));
}
