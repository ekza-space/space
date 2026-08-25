import { useFrame, useThree } from "@react-three/fiber";
import { Text } from "@react-three/drei";
import { BallCollider, CuboidCollider, RigidBody } from "@react-three/rapier";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";

/**
 * Click-burst FX for the /demo2 scene: a click on the ground explodes a
 * handful of low-poly shapes as REAL rapier rigid bodies (they collide with
 * each other, the avatars and the terrain), plus purely-visual sparks, a
 * shockwave ring, a light flash, a camera FOV punch and synthesized sound.
 */

export const BURST_PALETTE = [
  "#ff5a6e",
  "#ffd84a",
  "#5dc7ff",
  "#c66bff",
  "#7dffb2",
  "#ff9a3c",
];

/* ------------------------------------------------------------------ */
/* Sound: synthesized with WebAudio, no assets.                        */
/* ------------------------------------------------------------------ */

let audioContext: AudioContext | null = null;
let audioOut: DynamicsCompressorNode | null = null;
let noiseBuffer: AudioBuffer | null = null;

function getAudio() {
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctor) return null;
  if (!audioContext) {
    audioContext = new Ctor();
    const compressor = audioContext.createDynamicsCompressor();
    compressor.threshold.value = -18;
    compressor.knee.value = 20;
    compressor.ratio.value = 8;
    compressor.connect(audioContext.destination);
    audioOut = compressor;

    const length = Math.floor(audioContext.sampleRate * 0.4);
    noiseBuffer = audioContext.createBuffer(1, length, audioContext.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
  }
  if (audioContext.state === "suspended") void audioContext.resume();
  return audioContext;
}

export type BurstStyle = "dome" | "fountain" | "ring";

export function pickBurstStyle(): BurstStyle {
  const styles: BurstStyle[] = ["dome", "fountain", "ring"];
  return styles[Math.floor(Math.random() * styles.length)];
}

/** Deep boom + a rising major arpeggio — the "dome" explosion. */
function playBoomSound(ctx: AudioContext, out: AudioNode) {
  const now = ctx.currentTime;
  const vary = 0.92 + Math.random() * 0.18;

  const kick = ctx.createOscillator();
  kick.type = "sine";
  kick.frequency.setValueAtTime(150 * vary, now);
  kick.frequency.exponentialRampToValueAtTime(38, now + 0.32);
  const kickGain = ctx.createGain();
  kickGain.gain.setValueAtTime(0.55, now);
  kickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
  kick.connect(kickGain).connect(out);
  kick.start(now);
  kick.stop(now + 0.4);

  const arp = [0, 4, 7, 12];
  for (let i = 0; i < 3; i += 1) {
    const start = now + 0.06 + i * 0.075;
    const note = arp[i + Math.floor(Math.random() * 2)];
    const osc = ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(440 * Math.pow(2, note / 12) * vary, start);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.075, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.2);
    osc.connect(gain).connect(out);
    osc.start(start);
    osc.stop(start + 0.22);
  }
}

/** Rising noise whoosh + bubbly ascending pops — the "fountain". */
function playWhooshSound(ctx: AudioContext, out: AudioNode) {
  if (!noiseBuffer) return;
  const now = ctx.currentTime;
  const vary = 0.9 + Math.random() * 0.2;

  const noise = ctx.createBufferSource();
  noise.buffer = noiseBuffer;
  const bandpass = ctx.createBiquadFilter();
  bandpass.type = "bandpass";
  bandpass.Q.value = 1.4;
  bandpass.frequency.setValueAtTime(280 * vary, now);
  bandpass.frequency.exponentialRampToValueAtTime(3000 * vary, now + 0.38);
  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(0.0001, now);
  noiseGain.gain.exponentialRampToValueAtTime(0.3, now + 0.08);
  noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
  noise.connect(bandpass).connect(noiseGain).connect(out);
  noise.start(now);
  noise.stop(now + 0.45);

  // Bubble pops climbing in pitch.
  for (let i = 0; i < 4; i += 1) {
    const start = now + 0.05 + i * 0.07;
    const base = (240 + i * 110) * vary;
    const pop = ctx.createOscillator();
    pop.type = "sine";
    pop.frequency.setValueAtTime(base, start);
    pop.frequency.exponentialRampToValueAtTime(base * 2.1, start + 0.06);
    const popGain = ctx.createGain();
    popGain.gain.setValueAtTime(0.11, start);
    popGain.gain.exponentialRampToValueAtTime(0.001, start + 0.09);
    pop.connect(popGain).connect(out);
    pop.start(start);
    pop.stop(start + 0.1);
  }
}

/** Sawtooth zap sweeping down + wide noise slap — the "ring blast". */
function playZapSound(ctx: AudioContext, out: AudioNode) {
  const now = ctx.currentTime;
  const vary = 0.9 + Math.random() * 0.2;

  const zap = ctx.createOscillator();
  zap.type = "sawtooth";
  zap.frequency.setValueAtTime(640 * vary, now);
  zap.frequency.exponentialRampToValueAtTime(70, now + 0.24);
  const lowpass = ctx.createBiquadFilter();
  lowpass.type = "lowpass";
  lowpass.frequency.setValueAtTime(2200, now);
  lowpass.frequency.exponentialRampToValueAtTime(240, now + 0.24);
  const zapGain = ctx.createGain();
  zapGain.gain.setValueAtTime(0.3, now);
  zapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
  zap.connect(lowpass).connect(zapGain).connect(out);
  zap.start(now);
  zap.stop(now + 0.3);

  if (noiseBuffer) {
    // Two short noise slaps hard-panned left/right — feels like it spreads.
    for (const side of [-0.7, 0.7]) {
      const slap = ctx.createBufferSource();
      slap.buffer = noiseBuffer;
      const highpass = ctx.createBiquadFilter();
      highpass.type = "highpass";
      highpass.frequency.value = 900;
      const slapGain = ctx.createGain();
      slapGain.gain.setValueAtTime(0.12, now + 0.02);
      slapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      let tail: AudioNode = slapGain;
      if (ctx.createStereoPanner) {
        const pan = ctx.createStereoPanner();
        pan.pan.value = side;
        slapGain.connect(pan);
        tail = pan;
      }
      slap.connect(highpass).connect(slapGain);
      tail.connect(out);
      slap.start(now + 0.02);
      slap.stop(now + 0.16);
    }
  }
}

export function playBurstSound(style: BurstStyle) {
  const ctx = getAudio();
  if (!ctx || !audioOut) return;
  if (style === "fountain") playWhooshSound(ctx, audioOut);
  else if (style === "ring") playZapSound(ctx, audioOut);
  else playBoomSound(ctx, audioOut);
}

/** Coin-like double blip when Toka absorbs a shard. */
export function playCollectSound() {
  const ctx = getAudio();
  if (!ctx || !audioOut) return;
  const now = ctx.currentTime;
  const transpose = Math.pow(2, Math.floor(Math.random() * 3) / 12);
  const notes = [660 * transpose, 990 * transpose];
  notes.forEach((freq, i) => {
    const start = now + i * 0.07;
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, start);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.12, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.12);
    osc.connect(gain).connect(audioOut!);
    osc.start(start);
    osc.stop(start + 0.14);
  });
}

/** Soft rising slide when an NFT plant sprouts from the ground. */
export function playSproutSound() {
  const ctx = getAudio();
  if (!ctx || !audioOut) return;
  const now = ctx.currentTime;
  const vary = 0.92 + Math.random() * 0.16;

  const slide = ctx.createOscillator();
  slide.type = "sine";
  slide.frequency.setValueAtTime(180 * vary, now);
  slide.frequency.exponentialRampToValueAtTime(540 * vary, now + 0.24);
  const slideGain = ctx.createGain();
  slideGain.gain.setValueAtTime(0.09, now);
  slideGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
  slide.connect(slideGain).connect(audioOut);
  slide.start(now);
  slide.stop(now + 0.32);

  const blip = ctx.createOscillator();
  blip.type = "triangle";
  blip.frequency.setValueAtTime(760 * vary, now + 0.2);
  const blipGain = ctx.createGain();
  blipGain.gain.setValueAtTime(0.06, now + 0.2);
  blipGain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
  blip.connect(blipGain).connect(audioOut);
  blip.start(now + 0.2);
  blip.stop(now + 0.36);
}

let lastImpactAt = 0;

/** Quiet thud for shard impacts. Gets softer with every hit of the same shard. */
export function playImpactSound(strength: number, size: number, x: number) {
  if (!audioContext || !audioOut || audioContext.state !== "running") return;
  const ctx = audioContext;
  const now = ctx.currentTime;
  if (now - lastImpactAt < 0.035) return;
  lastImpactAt = now;

  const s = THREE.MathUtils.clamp(strength, 0.1, 1);
  // Chunky shards knock low; clamp keeps the tone audible for the biggest ones.
  const baseFreq = Math.max(200 - size * 110, 90) * (0.92 + Math.random() * 0.16);

  const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
  if (pan) {
    pan.pan.value = THREE.MathUtils.clamp(x / 12, -0.8, 0.8);
    pan.connect(audioOut);
  }
  const out: AudioNode = pan ?? audioOut;

  const thud = ctx.createOscillator();
  thud.type = "sine";
  thud.frequency.setValueAtTime(baseFreq, now);
  thud.frequency.exponentialRampToValueAtTime(baseFreq * 0.55, now + 0.09);
  const thudGain = ctx.createGain();
  thudGain.gain.setValueAtTime(0.05 * s, now);
  thudGain.gain.exponentialRampToValueAtTime(0.0005, now + 0.12);
  thud.connect(thudGain).connect(out);
  thud.start(now);
  thud.stop(now + 0.14);

  if (noiseBuffer) {
    const tick = ctx.createBufferSource();
    tick.buffer = noiseBuffer;
    const highpass = ctx.createBiquadFilter();
    highpass.type = "highpass";
    highpass.frequency.value = 2800;
    const tickGain = ctx.createGain();
    tickGain.gain.setValueAtTime(0.018 * s, now);
    tickGain.gain.exponentialRampToValueAtTime(0.0005, now + 0.05);
    tick.connect(highpass).connect(tickGain).connect(out);
    tick.start(now);
    tick.stop(now + 0.06);
  }
}

/* ------------------------------------------------------------------ */
/* Physical debris: real rapier bodies.                                */
/* ------------------------------------------------------------------ */

export type ShardKind = "box" | "ico" | "dodeca" | "cylinder" | "knot";

export type ShardSpec = {
  id: string;
  kind: ShardKind;
  color: string;
  size: number;
  position: [number, number, number];
  linearVelocity: [number, number, number];
  angularVelocity: [number, number, number];
  bornAt: number;
  life: number; // ms
};

let shardSeq = 0;

export function makeBurstShards(
  point: [number, number, number],
  baseColor: string,
  style: BurstStyle
): ShardSpec[] {
  const kinds: ShardKind[] = ["box", "ico", "dodeca", "cylinder", "knot"];
  const base = new THREE.Color(baseColor);
  const tint = new THREE.Color();
  const count = style === "ring" ? 9 : style === "fountain" ? 7 : 8;
  const shards: ShardSpec[] = [];
  const now = Date.now();

  for (let i = 0; i < count; i += 1) {
    shardSeq += 1;
    const angle = (i / count) * Math.PI * 2 + Math.random() * 0.5;

    let velocity: [number, number, number];
    if (style === "fountain") {
      // Tall column: mostly straight up, later shards fly higher.
      velocity = [
        (Math.random() - 0.5) * 2.4,
        6.5 + Math.random() * 4 + i * 0.35,
        (Math.random() - 0.5) * 2.4,
      ];
    } else if (style === "ring") {
      // Flat blast: strong sideways, barely up — shards skim the grass.
      const speed = 4.2 + Math.random() * 2.2;
      velocity = [
        Math.cos(angle) * speed,
        1.4 + Math.random() * 1.2,
        Math.sin(angle) * speed,
      ];
    } else {
      // Dome: classic radial explosion.
      const speed = 2.4 + Math.random() * 3;
      velocity = [
        Math.cos(angle) * speed,
        4.4 + Math.random() * 4,
        Math.sin(angle) * speed,
      ];
    }

    tint
      .copy(base)
      .offsetHSL((Math.random() - 0.5) * 0.14, 0, (Math.random() - 0.3) * 0.2);
    shards.push({
      id: `shard-${shardSeq}`,
      kind: kinds[Math.floor(Math.random() * kinds.length)],
      color: `#${tint.getHexString()}`,
      // Chunky pieces — sized against the avatars, not confetti.
      size: 0.45 + Math.random() * 0.4,
      position: [
        point[0] + (Math.random() - 0.5) * 0.4,
        point[1] + 0.5 + Math.random() * 0.4,
        point[2] + (Math.random() - 0.5) * 0.4,
      ],
      linearVelocity: velocity,
      angularVelocity: [
        (Math.random() - 0.5) * 10,
        (Math.random() - 0.5) * 10,
        (Math.random() - 0.5) * 10,
      ],
      bornAt: now,
      life: 5200 + i * 300,
    });
  }
  return shards;
}

function ShardGeometry({ kind }: { kind: ShardKind }) {
  if (kind === "box") return <boxGeometry args={[0.9, 0.9, 0.9]} />;
  if (kind === "ico") return <icosahedronGeometry args={[0.58, 0]} />;
  if (kind === "dodeca") return <dodecahedronGeometry args={[0.58, 0]} />;
  if (kind === "cylinder") return <cylinderGeometry args={[0.42, 0.42, 0.85, 7]} />;
  return <torusKnotGeometry args={[0.34, 0.14, 36, 5]} />;
}

const collectVec = new THREE.Vector3();
const COLLECT_RADIUS = 1.15;
const COLLECT_GRACE_MS = 350;

function BurstShard({
  spec,
  playerPos,
  onCollect,
}: {
  spec: ShardSpec;
  playerPos?: React.MutableRefObject<[number, number, number] | null>;
  onCollect?: (spec: ShardSpec, at: [number, number, number]) => void;
}) {
  const mesh = useRef<THREE.Mesh>(null);
  const hits = useRef(0);
  const collected = useRef(false);

  // Pop in with overshoot, shrink out at end of life. Visual scale only — the
  // collider below is fixed at the shard's real size.
  useFrame(() => {
    if (!mesh.current) return;
    const age = Date.now() - spec.bornAt;
    const popIn =
      age < 160
        ? (() => {
            const k = age / 160;
            return (1 - Math.pow(1 - k, 3)) * (1 + 0.4 * Math.sin(k * Math.PI));
          })()
        : 1;
    const remaining = spec.life - age;
    const fadeOut =
      remaining < 450 ? Math.max(remaining / 450, 0.0001) : 1;
    mesh.current.scale.setScalar(spec.size * popIn * fadeOut);

    // Toka absorbs shards she walks into. Grace period keeps the explosion
    // readable when you click at your own feet.
    const player = playerPos?.current;
    if (
      player &&
      onCollect &&
      !collected.current &&
      age > COLLECT_GRACE_MS &&
      remaining > 450
    ) {
      mesh.current.getWorldPosition(collectVec);
      const dx = collectVec.x - player[0];
      const dy = collectVec.y - (player[1] + 0.6);
      const dz = collectVec.z - player[2];
      const reach = COLLECT_RADIUS + spec.size * 0.5;
      if (dx * dx + dy * dy + dz * dz < reach * reach) {
        collected.current = true;
        onCollect(spec, [collectVec.x, collectVec.y, collectVec.z]);
      }
    }
  });

  const half = spec.size * 0.45;
  return (
    <RigidBody
      position={spec.position}
      linearVelocity={spec.linearVelocity}
      angularVelocity={spec.angularVelocity}
      colliders={false}
      restitution={0.55}
      friction={0.7}
      onCollisionEnter={() => {
        hits.current += 1;
        if (mesh.current) {
          playImpactSound(
            1 / hits.current,
            spec.size,
            mesh.current.getWorldPosition(new THREE.Vector3()).x
          );
        }
      }}
    >
      {/* Explicit collider: auto-colliders would bake the initial 0.001 pop-in
          scale into the shape and end up microscopic. */}
      {spec.kind === "box" || spec.kind === "cylinder" ? (
        <CuboidCollider args={[half, half, half]} />
      ) : (
        <BallCollider args={[half]} />
      )}
      <mesh ref={mesh} castShadow scale={0.001}>
        <ShardGeometry kind={spec.kind} />
        <meshStandardMaterial
          color={spec.color}
          roughness={0.35}
          metalness={0.1}
          emissive={spec.color}
          emissiveIntensity={0.12}
        />
      </mesh>
    </RigidBody>
  );
}

export function BurstDebris({
  shards,
  playerPos,
  onCollect,
}: {
  shards: ShardSpec[];
  playerPos?: React.MutableRefObject<[number, number, number] | null>;
  onCollect?: (spec: ShardSpec, at: [number, number, number]) => void;
}) {
  return (
    <>
      {shards.map((spec) => (
        <BurstShard
          key={spec.id}
          spec={spec}
          playerPos={playerPos}
          onCollect={onCollect}
        />
      ))}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Visual-only layer: sparks, shockwave ring, flash, FOV punch.        */
/* Driven imperatively via emitBurst() so DOM handlers can trigger it. */
/* ------------------------------------------------------------------ */

type BurstEvent = {
  point: [number, number, number];
  color: string;
  // "puff" = a small spark puff only (collect / sprout feedback) —
  // no ring, no flash, no camera kick.
  style: BurstStyle | "puff";
};

const burstListeners = new Set<(e: BurstEvent) => void>();

export function emitBurst(event: BurstEvent) {
  burstListeners.forEach((listener) => listener(event));
}

const SPARK_POOL = 96;
const RING_POOL = 5;

type Spark = {
  alive: boolean;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  size: number;
  age: number;
  life: number;
};

type Ring = {
  alive: boolean;
  position: THREE.Vector3;
  age: number;
  life: number;
  maxRadius: number;
};

const tempObject = new THREE.Object3D();
const tempColor = new THREE.Color();

function makeGlowTexture() {
  const size = 96;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (context) {
    const gradient = context.createRadialGradient(
      size / 2, size / 2, 0,
      size / 2, size / 2, size / 2
    );
    gradient.addColorStop(0, "rgba(255,255,255,1)");
    gradient.addColorStop(0.3, "rgba(255,255,255,0.5)");
    gradient.addColorStop(1, "rgba(255,255,255,0)");
    context.fillStyle = gradient;
    context.fillRect(0, 0, size, size);
  }
  const texture = new THREE.CanvasTexture(canvas);
  // Keep generated UI textures in the renderer's sRGB output space.
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function BurstFx() {
  const { camera } = useThree();
  const sparkMesh = useRef<THREE.InstancedMesh>(null);
  const ringMeshes = useRef<(THREE.Mesh | null)[]>(
    Array.from({ length: RING_POOL }, () => null)
  );
  const ringMaterials = useRef<(THREE.MeshBasicMaterial | null)[]>(
    Array.from({ length: RING_POOL }, () => null)
  );
  const flashLight = useRef<THREE.PointLight>(null);

  const sparks = useMemo<Spark[]>(
    () =>
      Array.from({ length: SPARK_POOL }, () => ({
        alive: false,
        position: new THREE.Vector3(),
        velocity: new THREE.Vector3(),
        size: 0.05,
        age: 0,
        life: 1,
      })),
    []
  );
  const rings = useMemo<Ring[]>(
    () =>
      Array.from({ length: RING_POOL }, () => ({
        alive: false,
        position: new THREE.Vector3(),
        age: 0,
        life: 0.55,
        maxRadius: 2.4,
      })),
    []
  );

  const sparkMaterial = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        toneMapped: false,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    []
  );
  useEffect(() => () => sparkMaterial.dispose(), [sparkMaterial]);

  const cursor = useRef({ spark: 0, ring: 0 });
  const kick = useRef(0);
  const baseFov = useRef<number | null>(null);

  useLayoutEffect(() => {
    if (!sparkMesh.current) return;
    tempColor.set("#ffffff");
    for (let i = 0; i < SPARK_POOL; i += 1)
      sparkMesh.current.setColorAt(i, tempColor);
    if (sparkMesh.current.instanceColor)
      sparkMesh.current.instanceColor.needsUpdate = true;
  }, []);

  useEffect(() => {
    const onBurst = ({ point, color, style }: BurstEvent) => {
      const base = new THREE.Color(color);
      const isPuff = style === "puff";
      const sparkCount = isPuff ? 9 : 22;

      for (let i = 0; i < sparkCount; i += 1) {
        const slot = cursor.current.spark % SPARK_POOL;
        cursor.current.spark += 1;
        const spark = sparks[slot];
        spark.alive = true;
        spark.age = 0;
        spark.life = 0.45 + Math.random() * 0.5;
        spark.size = 0.05 + Math.random() * 0.07;
        spark.position.set(point[0], point[1] + 0.4, point[2]);
        const theta = Math.random() * Math.PI * 2;
        const speed = isPuff ? 2 + Math.random() * 2.5 : 4.5 + Math.random() * 7;
        if (isPuff) {
          const phi = Math.acos(2 * Math.random() - 1);
          spark.velocity.set(
            Math.sin(phi) * Math.cos(theta) * speed,
            Math.abs(Math.cos(phi)) * speed + 0.8,
            Math.sin(phi) * Math.sin(theta) * speed
          );
        } else if (style === "fountain") {
          // Sparks shoot up in a tight column with the shards.
          spark.velocity.set(
            Math.cos(theta) * speed * 0.25,
            speed * (0.8 + Math.random() * 0.5),
            Math.sin(theta) * speed * 0.25
          );
        } else if (style === "ring") {
          // Sparks skim outward just above the grass.
          spark.velocity.set(
            Math.cos(theta) * speed,
            0.6 + Math.random() * 1.4,
            Math.sin(theta) * speed
          );
        } else {
          const phi = Math.acos(2 * Math.random() - 1);
          spark.velocity.set(
            Math.sin(phi) * Math.cos(theta) * speed,
            Math.abs(Math.cos(phi)) * speed,
            Math.sin(phi) * Math.sin(theta) * speed
          );
        }
        if (sparkMesh.current) {
          tempColor.copy(base).lerp(new THREE.Color("#ffffff"), Math.random() * 0.7);
          sparkMesh.current.setColorAt(slot, tempColor);
          if (sparkMesh.current.instanceColor)
            sparkMesh.current.instanceColor.needsUpdate = true;
        }
      }

      if (isPuff) return;

      const ringSlot = cursor.current.ring % RING_POOL;
      cursor.current.ring += 1;
      const ring = rings[ringSlot];
      ring.alive = true;
      ring.age = 0;
      // Ring blast sends a wider wave; fountain a tighter one.
      ring.maxRadius =
        style === "ring" ? 3.4 + Math.random() : 2 + Math.random() * 0.8;
      ring.position.set(point[0], point[1] + 0.07, point[2]);
      const material = ringMaterials.current[ringSlot];
      if (material)
        material.color.copy(base).lerp(new THREE.Color("#ffffff"), 0.4);

      if (flashLight.current) {
        flashLight.current.position.set(point[0], point[1] + 1.2, point[2]);
        flashLight.current.color
          .copy(base)
          .lerp(new THREE.Color("#ffffff"), 0.5);
        flashLight.current.intensity = Math.min(
          flashLight.current.intensity + 18,
          30
        );
      }

      kick.current = Math.min(kick.current + 1, 1.6);
    };

    burstListeners.add(onBurst);
    return () => {
      burstListeners.delete(onBurst);
    };
  }, [rings, sparks]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);

    if (sparkMesh.current) {
      for (let i = 0; i < SPARK_POOL; i += 1) {
        const spark = sparks[i];
        if (!spark.alive) {
          tempObject.position.set(0, -100, 0);
          tempObject.scale.setScalar(0.0001);
          tempObject.updateMatrix();
          sparkMesh.current.setMatrixAt(i, tempObject.matrix);
          continue;
        }
        spark.age += dt;
        if (spark.age >= spark.life) {
          spark.alive = false;
          continue;
        }
        spark.velocity.y -= 4.5 * dt;
        spark.velocity.multiplyScalar(1 - Math.min(1, dt * 1.8));
        spark.position.addScaledVector(spark.velocity, dt);

        const t = spark.age / spark.life;
        const scale = spark.size * (1 - t) * (1 + t * 2.2);
        tempObject.position.copy(spark.position);
        tempObject.rotation.set(0, 0, 0);
        tempObject.scale.set(scale, scale, scale * (1 + t * 3));
        tempObject.updateMatrix();
        sparkMesh.current.setMatrixAt(i, tempObject.matrix);
      }
      sparkMesh.current.instanceMatrix.needsUpdate = true;
    }

    for (let i = 0; i < RING_POOL; i += 1) {
      const ring = rings[i];
      const mesh = ringMeshes.current[i];
      const material = ringMaterials.current[i];
      if (!mesh || !material) continue;
      if (!ring.alive) {
        mesh.visible = false;
        continue;
      }
      ring.age += dt;
      if (ring.age >= ring.life) {
        ring.alive = false;
        mesh.visible = false;
        continue;
      }
      const t = ring.age / ring.life;
      const eased = 1 - Math.pow(1 - t, 2.4);
      mesh.visible = true;
      mesh.position.copy(ring.position);
      // Shockwave hugs the grass instead of billboarding at the camera.
      mesh.rotation.set(-Math.PI / 2, 0, 0);
      mesh.scale.setScalar(0.25 + eased * ring.maxRadius);
      material.opacity = Math.pow(1 - t, 1.8) * 0.8;
    }

    if (flashLight.current && flashLight.current.intensity > 0.01) {
      flashLight.current.intensity *= Math.exp(-dt * 7.5);
    }

    if (baseFov.current === null) {
      baseFov.current = (camera as THREE.PerspectiveCamera).fov;
    }
    if (kick.current > 0.001) {
      kick.current *= Math.exp(-dt * 6.5);
      const cam = camera as THREE.PerspectiveCamera;
      cam.fov = baseFov.current - kick.current * 2.2;
      cam.updateProjectionMatrix();
    } else if (kick.current !== 0) {
      kick.current = 0;
      const cam = camera as THREE.PerspectiveCamera;
      cam.fov = baseFov.current;
      cam.updateProjectionMatrix();
    }
  });

  return (
    <group>
      <instancedMesh
        ref={sparkMesh}
        args={[undefined, sparkMaterial, SPARK_POOL]}
        frustumCulled={false}
        renderOrder={11}
      >
        <boxGeometry args={[1, 1, 1]} />
      </instancedMesh>
      {rings.map((_, i) => (
        <mesh
          key={`burst-ring-${i}`}
          ref={(node) => {
            ringMeshes.current[i] = node;
          }}
          visible={false}
          renderOrder={13}
          frustumCulled={false}
        >
          <ringGeometry args={[0.82, 1, 48]} />
          <meshBasicMaterial
            ref={(node) => {
              ringMaterials.current[i] = node;
            }}
            transparent
            opacity={0}
            toneMapped={false}
            depthWrite={false}
            depthTest={false}
            blending={THREE.AdditiveBlending}
            side={THREE.DoubleSide}
          />
        </mesh>
      ))}
      <pointLight ref={flashLight} intensity={0} distance={12} decay={2} />
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* NFT plants: after a burst, a low-poly plant grows from the crater   */
/* with a floating "NFT #n" label.                                     */
/* ------------------------------------------------------------------ */

export type PlantKind = "flower" | "mushroom" | "star" | "crystal";

export type PlantSpec = {
  id: string;
  kind: PlantKind;
  color: string;
  label: string;
  position: [number, number, number];
  bornAt: number;
  phase: number;
  /** Per-plant random size: some grow tall, some stay small. */
  size: number;
};

// The NFT counter must only ever grow for the lifetime of the page — a
// module-level variable would reset on HMR / remount, handing out old
// numbers again. window survives everything short of a reload.
function nextPlantSeq(): number {
  const w = window as unknown as { __ekzaNftSeq?: number };
  w.__ekzaNftSeq = (w.__ekzaNftSeq ?? 0) + 1;
  return w.__ekzaNftSeq;
}

export function makePlant(point: [number, number, number]): PlantSpec {
  const plantSeq = nextPlantSeq();
  const kinds: PlantKind[] = ["flower", "mushroom", "star", "crystal"];
  return {
    id: `plant-${plantSeq}`,
    kind: kinds[Math.floor(Math.random() * kinds.length)],
    color: BURST_PALETTE[Math.floor(Math.random() * BURST_PALETTE.length)],
    label: `NFT #${plantSeq}`,
    position: point,
    bornAt: Date.now(),
    phase: Math.random() * Math.PI * 2,
    size: 1.2 + Math.random() * 1.6,
  };
}

function easeOutBack(x: number) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

function FlowerBody({ color }: { color: string }) {
  const petals = useMemo(
    () =>
      Array.from({ length: 6 }, (_, i) => {
        const angle = (i / 6) * Math.PI * 2;
        return [Math.cos(angle) * 0.21, 0, Math.sin(angle) * 0.21] as const;
      }),
    []
  );
  return (
    <group>
      <mesh position={[0, 0.35, 0]} castShadow>
        <cylinderGeometry args={[0.045, 0.065, 0.7, 5]} />
        <meshStandardMaterial color="#3f9b4f" roughness={0.7} />
      </mesh>
      <group position={[0, 0.74, 0]}>
        <mesh castShadow>
          <icosahedronGeometry args={[0.13, 0]} />
          <meshStandardMaterial
            color="#ffd84a"
            emissive="#ffd84a"
            emissiveIntensity={0.25}
            roughness={0.5}
          />
        </mesh>
        {petals.map((p, i) => (
          <mesh key={i} position={[p[0], p[1], p[2]]} scale={[1.2, 0.45, 1.2]} castShadow>
            <icosahedronGeometry args={[0.12, 0]} />
            <meshStandardMaterial color={color} roughness={0.55} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

function MushroomBody({ color }: { color: string }) {
  return (
    <group>
      <mesh position={[0, 0.24, 0]} castShadow>
        <cylinderGeometry args={[0.1, 0.14, 0.48, 6]} />
        <meshStandardMaterial color="#eadfc8" roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.56, 0]} castShadow>
        <coneGeometry args={[0.38, 0.34, 7]} />
        <meshStandardMaterial color={color} roughness={0.55} />
      </mesh>
    </group>
  );
}

function StarBody({ spin }: { spin: React.MutableRefObject<THREE.Mesh | null> }) {
  return (
    <group>
      <mesh position={[0, 0.28, 0]} castShadow>
        <cylinderGeometry args={[0.03, 0.045, 0.56, 5]} />
        <meshStandardMaterial color="#3f9b4f" roughness={0.7} />
      </mesh>
      <mesh ref={spin} position={[0, 0.78, 0]} scale={[1, 1.45, 1]} castShadow>
        <octahedronGeometry args={[0.2, 0]} />
        <meshStandardMaterial
          color="#ffd84a"
          emissive="#ffcf2e"
          emissiveIntensity={0.55}
          roughness={0.3}
          metalness={0.2}
        />
      </mesh>
    </group>
  );
}

function CrystalBody({
  color,
  spin,
}: {
  color: string;
  spin: React.MutableRefObject<THREE.Mesh | null>;
}) {
  return (
    <group>
      <mesh ref={spin} position={[0, 0.3, 0]} castShadow>
        <coneGeometry args={[0.15, 0.62, 5]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={0.35}
          roughness={0.2}
          metalness={0.3}
        />
      </mesh>
      <mesh position={[0.16, 0.18, 0.05]} rotation={[0, 0, -0.25]} castShadow>
        <coneGeometry args={[0.1, 0.38, 5]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={0.35}
          roughness={0.2}
          metalness={0.3}
        />
      </mesh>
      <mesh position={[-0.15, 0.15, -0.06]} rotation={[0, 0, 0.28]} castShadow>
        <coneGeometry args={[0.08, 0.3, 5]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={0.35}
          roughness={0.2}
          metalness={0.3}
        />
      </mesh>
    </group>
  );
}

function NftPlant({
  spec,
  scaleMul = 1,
  playerPos,
  onCollect,
}: {
  spec: PlantSpec;
  scaleMul?: number;
  playerPos?: React.MutableRefObject<[number, number, number] | null>;
  onCollect?: (spec: PlantSpec, at: [number, number, number]) => void;
}) {
  const group = useRef<THREE.Group>(null);
  const label = useRef<THREE.Group>(null);
  const spinMesh = useRef<THREE.Mesh>(null);
  const picked = useRef(false);

  useFrame(({ camera, clock }) => {
    const age = (Date.now() - spec.bornAt) / 1000;
    const s = spec.size * scaleMul;
    if (group.current) {
      const grow = easeOutBack(Math.min(age / 0.8, 1));
      group.current.scale.setScalar(Math.max(grow * s, 0.001));
      // Gentle sway, as if in the same wind as the grass.
      group.current.rotation.z =
        Math.sin(clock.elapsedTime * 1.3 + spec.phase) * 0.05;
    }
    if (label.current) {
      label.current.quaternion.copy(camera.quaternion);
      label.current.position.y =
        1.1 * s + 0.15 + Math.sin(clock.elapsedTime * 1.1 + spec.phase) * 0.05;
    }
    if (spinMesh.current) {
      spinMesh.current.rotation.y = clock.elapsedTime * 0.9 + spec.phase;
    }

    // Toka picks plants she walks into (only once fully grown, so a plant
    // sprouting under her feet doesn't vanish instantly).
    const player = playerPos?.current;
    if (player && onCollect && !picked.current && age > 1.1) {
      const dx = spec.position[0] - player[0];
      const dy = spec.position[1] + 0.5 * s - (player[1] + 0.5);
      const dz = spec.position[2] - player[2];
      const reach = 0.55 * s + 0.65;
      if (dx * dx + dy * dy + dz * dz < reach * reach) {
        picked.current = true;
        onCollect(spec, [
          spec.position[0],
          spec.position[1] + 0.6 * s,
          spec.position[2],
        ]);
      }
    }
  });

  return (
    <group position={spec.position}>
      <group ref={group} scale={0.001}>
        {spec.kind === "flower" && <FlowerBody color={spec.color} />}
        {spec.kind === "mushroom" && <MushroomBody color={spec.color} />}
        {spec.kind === "star" && <StarBody spin={spinMesh} />}
        {spec.kind === "crystal" && (
          <CrystalBody color={spec.color} spin={spinMesh} />
        )}
      </group>
      <group ref={label}>
        {/* Big plants get a proportionally bigger tag so labels always read. */}
        <Text
          fontSize={0.3 + spec.size * scaleMul * 0.11}
          color="#ffffff"
          outlineWidth={0.04}
          outlineColor="#0a0f1a"
          anchorX="center"
          anchorY="bottom"
        >
          {spec.label}
        </Text>
      </group>
    </group>
  );
}

export function NftGarden({
  plants,
  scaleMul,
  playerPos,
  onCollect,
}: {
  plants: PlantSpec[];
  scaleMul?: number;
  playerPos?: React.MutableRefObject<[number, number, number] | null>;
  onCollect?: (spec: PlantSpec, at: [number, number, number]) => void;
}) {
  return (
    <>
      {plants.map((plant) => (
        <NftPlant
          key={plant.id}
          spec={plant}
          scaleMul={scaleMul}
          playerPos={playerPos}
          onCollect={onCollect}
        />
      ))}
    </>
  );
}
