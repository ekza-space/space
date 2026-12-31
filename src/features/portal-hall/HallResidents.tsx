import {
  Component,
  Suspense,
  useLayoutEffect,
  useMemo,
  useRef,
  type CSSProperties,
  type ReactNode,
} from "react";
import { useFrame } from "@react-three/fiber";
import { Html, type CalculatePosition } from "@react-three/drei/web/Html.js";
import { Color, Group, MathUtils } from "three";
import { tr } from "../../i18n";
import { KITTEN_AVATAR, ORBIT_AVATAR } from "../avatar/defaultAvatars";
import {
  driveColors,
  powerLabel,
  hallTime,
  talkToResident,
  useResidents,
  type Resident,
} from "../characters/world";
import type { LightCycle } from "./lightCycle";
import { type HallSession } from "./navigation";
import { useHallAvatar, useHallLabelPosition } from "./useHallAvatar";
import { orbitWave } from "./residentWave";
import "./HallResidents.css";

type Props = { session: HallSession; cycle: LightCycle; enabled: boolean; mobile: boolean };

// A contact shadow on the floor, with a thin colour cue for the resident's drive.
function Footprint({ tint }: { tint: string }) {
  const uniforms = useMemo(() => ({ tint: { value: new Color(tint) } }), [tint]);
  return (
    <mesh position-y={0.06} rotation-x={-Math.PI / 2}>
      <planeGeometry args={[2.26, 1.9]} />
      <shaderMaterial
        transparent
        depthWrite={false}
        uniforms={uniforms}
        vertexShader={`
        varying vec2 p;
        void main(){
          p = 2. * uv - 1.;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
        }`}
        fragmentShader={`
        uniform vec3 tint;
        varying vec2 p;
        void main(){
          float r=length(p);
          float shadow=.42*(1.-smoothstep(.15,.95,r));
          float edge=abs(r-.82);
          float ring=1.-smoothstep(.014,.014+fwidth(r),edge);
          gl_FragColor=vec4(mix(vec3(.016,.01,.04),tint,ring),shadow+.66*ring);
          #include <colorspace_fragment>
        }`}
      />
    </mesh>
  );
}

function HallResident({ session, cycle, enabled, mobile, resident }: Props & { resident: Resident }) {
  const { id, avatar, drive, name, slot, life } = resident;
  const { from, to, start, arrival, end, look, activity, speech } = life;
  const tint = driveColors[drive];
  const kitten = avatar === "kitten";
  const { model, mixer, idle, action, head, light } = useHallAvatar(
    kitten ? KITTEN_AVATAR.url : ORBIT_AVATAR.url
  );
  const walk = action("walk");
  const hello = useMemo(() => {
    if (kitten) return action("Hop and Hello");
    const clip = orbitWave(model);
    return clip ? mixer.clipAction(clip) : null;
  }, [kitten, action, mixer, model]);
  const root = useRef<Group>(null!);
  const tag = useRef<HTMLDivElement>(null);
  const last = useRef(0);
  // During a meeting, leave each NPC a small, independent tap target.
  // Clamp the wider speech bubble separately so it never moves that target.
  const meeting = activity === "meet";
  const anchor = useHallLabelPosition(meeting ? 56 : 83, meeting ? 41 : 64);
  const project: CalculatePosition = (object, camera, size) => {
    const point = anchor(object, camera, size);
    if (speech && tag.current) {
      const inset = Math.min(size.width / 2, Math.min(size.width, size.height) <= 540 ? 76 : 104);
      const shift = Math.round(MathUtils.clamp(point[0], inset, size.width - inset) - point[0]);
      tag.current.style.setProperty("--speech-x", shift + "px");
    }
    return point;
  };
  const reduced = useMemo(() => matchMedia("(prefers-reduced-motion: reduce)"), []);
  const talk = () => talkToResident(id);

  useLayoutEffect(() => {
    walk.setEffectiveWeight(0).play();
    if (hello) {
      hello.setEffectiveWeight(0).play();
      hello.paused = true;
    }
  }, [walk, hello]);

  useFrame(({ camera, size }, dt) => {
    const group = root.current;
    if (!group) return;
    const now = hallTime();
    const [px, py, pz] = session.position;
    const p = group.position;
    const frame = Math.min(dt, 0.1);
    // Evaluate the authoritative segment at the server clock. Start at the
    // current point on join or tab resume, gently absorb small polling delays.
    const reset = !last.current || now - last.current > 750 || !group.visible || reduced.matches;
    last.current = now;
    const t =
      arrival > start && !reduced.matches
        ? MathUtils.clamp((now - start) / (arrival - start), 0, 1)
        : Number(now >= arrival);
    const x = MathUtils.lerp(from[0], to[0], t);
    const z = MathUtils.lerp(from[1], to[1], t);
    const gap = Math.hypot(x - p.x, z - p.z);
    const moving = !reduced.matches && ((t > 0 && t < 1) || (!reset && gap > 0.001));
    const facing = look && now >= arrival && now < end ? look : null;
    const turnAhead = now < start && now >= start - 330 && (from[0] !== to[0] || from[1] !== to[1]);
    const ahead = turnAhead || (moving && t < 1);
    const tx = ahead ? to[0] : moving ? x : (facing?.[0] ?? px);
    const tz = ahead ? to[1] : moving ? z : (facing?.[1] ?? pz);
    const goal = Math.atan2(tx - (reset ? x : p.x), tz - (reset ? z : p.z));
    const turn = MathUtils.euclideanModulo(goal - group.rotation.y + Math.PI, 2 * Math.PI) - Math.PI;
    if (reset) group.rotation.y = goal;
    else group.rotation.y += turn * (1 - Math.exp(-9 * frame));
    const stride = reset
      ? gap
      : Math.min(gap, 2.7 * frame * (1 - MathUtils.smoothstep(Math.abs(turn), 0.5, 1.7)));
    if (stride >= gap) p.set(x, 0, z);
    else if (stride > 0) {
      p.x += ((x - p.x) * stride) / gap;
      p.z += ((z - p.z) * stride) / gap;
    }
    p.y = 0.804 * MathUtils.clamp((9.56 - Math.hypot(p.x, p.z)) / 1.86, 0, 1);
    const distance = Math.hypot(px - p.x, pz - p.z);
    group.visible =
      !session.snapshot().map &&
      distance < 35 &&
      (distance > 1 || py > 3.2) &&
      camera.position.distanceToSquared(p) > 1;
    const speaking = !!speech && !moving && now >= arrival && now < end;
    if (tag.current) {
      // Only nearby tags appear on compact screens to leave room for the guide.
      const limit = !speaking && (mobile || size.height < 710) ? 13 : 16;
      tag.current.toggleAttribute("data-far", distance > 11);
      tag.current.toggleAttribute("data-pair", meeting && distance > 6);
      tag.current.toggleAttribute("data-speaking", speaking);
      tag.current.hidden = !group.visible || !enabled || distance >= limit;
      tag.current.style.opacity = String(1 - MathUtils.smoothstep(distance, limit - 2, limit));
    }
    if (!group.visible) return;
    light(cycle.daylight.value);
    // Match the GLB's measured ground speed during stance, at these model scales.
    const speed = reset || frame <= 0 ? 0 : stride / frame;
    walk.setEffectiveTimeScale(speed / (kitten ? 1.55 : 2.82));
    const walking = reduced.matches ? 0 : MathUtils.damp(walk.weight, speed > 0.08 ? 1 : 0, 18, frame);
    const rest = (now - arrival) * 0.001;
    const greet = !reduced.matches && !moving && hello && (activity === "welcome" || activity === "meet");
    const wave = greet
      ? MathUtils.smoothstep(rest, 0, 0.25) * (1 - MathUtils.smoothstep(rest, 2.35, 2.7)) * (1 - walking)
      : 0;
    if (hello) {
      hello.time = MathUtils.clamp(rest + (kitten ? 1.14 : 0), 0, hello.getClip().duration);
      hello.setEffectiveWeight(wave);
    }
    walk.setEffectiveWeight(walking);
    idle.setEffectiveWeight(1 - walking - (kitten ? wave : 0));
    mixer.update(reduced.matches ? 0 : frame);
    if (head && !reduced.matches && !moving && !wave) {
      const seconds = now * 0.001 + slot;
      const glance = activity === "explore" ? 0.32 : activity === "rest" ? 0.05 : 0.11;
      const nod = speaking ? 0.085 * Math.sin(seconds * 7) : 0;
      head.rotation.set(-0.09 - nod, glance * Math.sin(seconds * 1.7), 0.09 * Math.sin(seconds * 1.3), "YXZ");
    }
  }, -0.5);

  return (
    <group ref={root}>
      <Footprint tint={tint} />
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
        position={[0, 3.19, 0]}
        zIndexRange={[790, 100]}
        className="hall-resident"
        calculatePosition={project}
      >
        {speech && (
          <div className="resident-speech">
            <bdi>{speech}</bdi>
          </div>
        )}
        <button
          type="button"
          disabled={!enabled}
          aria-label={[name, "NPC", tr("Chat"), resident.power && powerLabel[resident.power.status]]
            .filter(Boolean)
            .join(" · ")}
          title={resident.power && powerLabel[resident.power.status]}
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
            {resident.power && <i aria-hidden className="power-dot" data-power={resident.power.status} />}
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
