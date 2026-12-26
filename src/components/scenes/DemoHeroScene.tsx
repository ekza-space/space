import { tr } from "../../i18n";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Plane, Raycaster, Sphere, Vector2, Vector3 } from "three";
import { CuboidCollider, Physics, RigidBody } from "@react-three/rapier";
import {
  KeyboardControls,
  OrbitControls,
  Sky,
  useProgress,
} from "@react-three/drei";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";

import type { Vector3Tuple } from "../../world/types";

import { EngineInputProvider } from "../../engine/input";
import { resolveAvatarWorldHeight } from "../../engine/avatar";
import { useIsMobileUi } from "../../utils/useIsMobileUi";
import {
  getGrassInstanceBudget,
  SPACE_AVATAR_INSTANCE_SCALE,
  SPACE_GRASS_CONFIG,
  SPACE_KEYBOARD_MAP,
} from "../../features/scenes/sceneConfig";
import GrassField from "../3d/GrassField";
import { Player } from "../player";
import {
  BURST_PALETTE,
  BurstDebris,
  BurstFx,
  emitBurst,
  makeBurstShards,
  makePlant,
  NftGarden,
  pickBurstStyle,
  playBurstSound,
  playCollectSound,
  playSproutSound,
  type PlantSpec,
  type ShardSpec,
} from "./demoBurstFx";

const FALLBACK_GROUND_HALF_HEIGHT = 0.15;
const FALLBACK_GROUND_SIZE = SPACE_GRASS_CONFIG.patchWidth / 2;
const DEMO_CAMERA_POSITION: [number, number, number] = [2.14, 5.74, 12.92];
const CAMERA_TARGET: [number, number, number] = [2.15, 4.29, 0.06];

// Two avatars: Wang narrates (stationary NPC), you walk around as Toka.
// Known dev models: toka QmYctsMK3iyHiAYEdPv4WuDv7FTiedmor5pj5pdV6vUvCN
//                   wang QmZfs6E2Sg2PaGavyjcgTZ9hbyqZLQzU2Xj5UnBefCxwSs
// Overrides: ?wang=<ipfs|url>  ?you=<ipfs|url>
const WANG_AVATAR = "QmZfs6E2Sg2PaGavyjcgTZ9hbyqZLQzU2Xj5UnBefCxwSs";
const TOKA_AVATAR = "QmYctsMK3iyHiAYEdPv4WuDv7FTiedmor5pj5pdV6vUvCN";

const WANG_SPAWN: Vector3Tuple = [0, 2, 0];
const YOU_SPAWN: Vector3Tuple = [2.2, 2, 2.6];

// The default 3D bubble font is Latin-only. For non-Latin scripts we load a
// Unicode font by language, so Wang can speak the visitor's language. Passed
// from the landing as ?lang=; overridable directly with ?font=<url>.
// zh pulls a ~16MB CJK font — only zh visitors pay that cost.
const FONT_BY_LANG: Record<string, string> = {
  ru: "https://raw.githubusercontent.com/google/fonts/main/ofl/notosans/NotoSans%5Bwdth,wght%5D.ttf",
  zh: "https://raw.githubusercontent.com/google/fonts/main/ofl/notosanssc/NotoSansSC%5Bwght%5D.ttf",
};

function resolveFont(): string | undefined {
  const explicit = readParam("font");
  if (explicit) return explicit;
  const lang = readParam("lang").toLowerCase();
  return FONT_BY_LANG[lang];
}

// Wang's presentation script. Latin-only (the bubble font has no Cyrillic/CJK).
// Override from the landing with ?lines=A|B|C and Wang's name with ?name=.
const DEFAULT_NAME = "Wang";
const DEFAULT_LINES = [
  tr("Hey — welcome! I'm Wang."),
  tr("This whole place is built by Wotori Studio."),
  tr("We build expressive digital worlds."),
  tr("Websites, 3D characters, web3 products, games."),
  tr("One studio, one vision — start to ship."),
  tr("You're inside a real one right now,"),
  tr("running live in your browser. No install."),
  tr("Go ahead — walk around with W A S D."),
  tr("Drag the mouse to look around."),
  tr("Imagine your brand living in a world like this."),
  tr("That's what we make — from a single idea."),
  tr("Like it? Let's build yours."),
  tr("Start a project just below. ↓"),
];
const LINE_INTERVAL_MS = 4200;

function readParam(key: string): string {
  if (typeof window === "undefined") return "";
  return (new URLSearchParams(window.location.search).get(key) || "").trim();
}

function resolveWang(): string {
  return readParam("wang") || readParam("avatar") || WANG_AVATAR;
}

function resolveYou(): string {
  return readParam("you") || TOKA_AVATAR;
}

function resolveName(): string {
  return readParam("name") || DEFAULT_NAME;
}

function readNum(key: string, fallback: number): number {
  const raw = readParam(key);
  const n = Number(raw);
  return raw && Number.isFinite(n) && n > 0 ? n : fallback;
}

function resolveLines(): string[] {
  const raw = readParam("lines");
  if (!raw) return DEFAULT_LINES;
  const parts = raw
    .split("|")
    .map((s) => s.trim())
    .filter(Boolean);
  return parts.length ? parts : DEFAULT_LINES;
}


/**
 * DOM overlay (outside the Canvas) that shows a loading progress bar until the
 * scene's assets — grass textures and both avatar GLBs — finish downloading.
 * IPFS avatar fetches are slow, so without this the screen looks frozen.
 */
function Preloader() {
  const { active, progress } = useProgress();
  const [done, setDone] = useState(false);

  // Hide as soon as the loading manager goes idle (all tracked fetches settled,
  // even if progress never reports a clean 100), and never stick: a hard fallback
  // guarantees the overlay clears so the world is never permanently covered.
  useEffect(() => {
    if (!active) {
      const id = setTimeout(() => setDone(true), 400);
      return () => clearTimeout(id);
    }
    return undefined;
  }, [active]);

  useEffect(() => {
    const id = setTimeout(() => setDone(true), 12000);
    return () => clearTimeout(id);
  }, []);

  if (done) return null;

  const pct = Math.min(100, Math.round(progress));
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        zIndex: 10,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 18,
        background: "linear-gradient(180deg, #bfe1f3 0%, #9fd1ff 100%)",
        color: "#04121f",
        fontFamily:
          "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif",
        transition: "opacity 0.4s ease",
        opacity: active || progress < 100 ? 1 : 0,
      }}
    >
      <div style={{ fontSize: 15, fontWeight: 600, letterSpacing: "0.02em" }}>
        {tr("Loading the world…")}
      </div>
      <div
        style={{
          width: 220,
          height: 5,
          borderRadius: 999,
          background: "rgba(4,18,31,0.15)",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            width: `${pct}%`,
            height: "100%",
            borderRadius: 999,
            background: "#00c49a",
            transition: "width 0.25s ease",
          }}
        />
      </div>
      <div style={{ fontSize: 12, opacity: 0.7 }}>{pct}%</div>
    </div>
  );
}

// ---- Interactive mode: place primitives + inspect the narrator ----
type PrimKind = "cube" | "torus" | "cylinder";
type PlacedObject = {
  id: string;
  kind: PrimKind;
  pos: [number, number, number];
  color: string;
};

const PRIMS: { kind: PrimKind; label: string }[] = [
  { kind: "cube", label: tr("Cube") },
  { kind: "torus", label: tr("Torus") },
  { kind: "cylinder", label: tr("Cylinder") },
];
const PRIM_COLORS = ["#e0492d", "#2d7de0", "#00c49a", "#e0b32d", "#a24de0"];

function PrimGeometry({ kind }: { kind: PrimKind }) {
  if (kind === "cube") return <boxGeometry args={[1.4, 1.4, 1.4]} />;
  if (kind === "torus") return <torusGeometry args={[0.8, 0.32, 20, 48]} />;
  return <cylinderGeometry args={[0.7, 0.7, 1.6, 36]} />;
}

// Wang's mock profile (a stand-in for on-chain asset-passport data).
const WANG_PROFILE = {
  name: tr("Wang"),
  role: tr("Studio narrator · in-world guide"),
  designedBy: "Wotori Studio",
  modeledBy: "Wotori 3D",
  rigBy: "Ekza Avatar pipeline",
  description:
    tr("Wang is Wotori Studio's in-world host — a calm, curious guide who walks visitors through the studio's digital worlds. Built as a reusable, game-ready avatar with a portable identity."),
  traits: [tr("Curious"), tr("Calm"), tr("Guide"), tr("Game-ready")],
  standard: "ekza.avatar.v1",
  cid: "QmZfs6E2Sg2PaGavyjcgTZ9hbyqZLQzU2Xj5UnBefCxwSs",
  owner: "wotori.sol",
  chain: "Solana · devnet",
  animations: ["idle", "walk"],
  created: "2024",
};

type MenuState = {
  x: number;
  y: number;
  kind: "avatar" | "ground";
  point?: [number, number, number];
  targetName?: string;
} | null;

type Tune = {
  youScale: number;
  wangScale: number;
  chatOff: number;
  nameOff: number;
  chatScale: number;
  nameScale: number;
  plantScale: number;
};

type CamInfo = { c: [number, number, number]; t: [number, number, number] };

// Reads camera + orbit target a few times a second and reports them up to the
// DOM panel, so you can frame the shot with the mouse and copy the numbers.
function CameraReadout({
  controlsRef,
  onUpdate,
}: {
  controlsRef: React.MutableRefObject<any>;
  onUpdate: (info: CamInfo) => void;
}) {
  const n = useRef(0);
  useFrame(({ camera }) => {
    n.current += 1;
    if (n.current % 15 !== 0) return;
    const t = controlsRef.current?.target;
    onUpdate({
      c: [
        +camera.position.x.toFixed(2),
        +camera.position.y.toFixed(2),
        +camera.position.z.toFixed(2),
      ],
      t: t ? [+t.x.toFixed(2), +t.y.toFixed(2), +t.z.toFixed(2)] : [0, 0, 0],
    });
  });
  return null;
}

function Slider({
  label,
  value,
  min,
  max,
  step,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
}) {
  return (
    <div style={{ marginBottom: 10 }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <span>{label}</span>
        <input
          type="number"
          step={step}
          value={value}
          onChange={(e) => {
            const v = parseFloat(e.target.value);
            if (!Number.isNaN(v)) onChange(v);
          }}
          style={{
            width: 64,
            background: "rgba(255,255,255,0.1)",
            border: "1px solid rgba(255,255,255,0.2)",
            borderRadius: 5,
            color: "#fff",
            padding: "2px 5px",
            fontSize: 12,
            fontFamily: "ui-monospace, monospace",
          }}
        />
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        style={{ width: "100%", marginTop: 4 }}
      />
    </div>
  );
}

// DOM tuning panel (dev only). Toggle with the ⚙ button; open by default when
// the demo is loaded with ?tune=1.
function DevPanel({
  tune,
  setTune,
  cam,
}: {
  tune: Tune;
  setTune: (t: Tune) => void;
  cam: CamInfo;
}) {
  const [open, setOpen] = useState(Boolean(readParam("tune")));
  const [copied, setCopied] = useState(false);
  const set = (k: keyof Tune, v: number) => setTune({ ...tune, [k]: v });

  // Toggle the panel with Cmd+/ (Cmd+?) — handy while framing.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && (e.key === "/" || e.key === "?")) {
        e.preventDefault();
        setOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const copyJson = () => {
    const cfg = {
      youScale: tune.youScale,
      wangScale: tune.wangScale,
      chatOff: tune.chatOff,
      nameOff: tune.nameOff,
      chatScale: tune.chatScale,
      nameScale: tune.nameScale,
      plantScale: tune.plantScale,
      camera: cam.c,
      target: cam.t,
    };
    const text = JSON.stringify(cfg, null, 2);
    const done = () => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    };
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).then(done, done);
    } else {
      // Fallback for non-secure contexts / older browsers.
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand("copy");
      } catch {
        /* ignore */
      }
      document.body.removeChild(ta);
      done();
    }
  };

  // No visible affordance — the panel is a secret dev tool, opened with Cmd+/.
  if (!open) return null;

  return (
    <div
      style={{
        position: "absolute",
        top: 12,
        left: 12,
        zIndex: 20,
        width: 230,
        padding: 14,
        borderRadius: 12,
        background: "rgba(10,15,26,0.82)",
        color: "#fff",
        fontFamily: "ui-monospace, monospace",
        fontSize: 12,
        lineHeight: 1.3,
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 12,
        }}
      >
        <b>{tr("Demo tuner")}</b>
        <button
          type="button"
          onClick={() => setOpen(false)}
          style={{
            border: "none",
            background: "transparent",
            color: "#fff",
            cursor: "pointer",
            fontSize: 14,
          }}
        >
          ✕
        </button>
      </div>
      <Slider label={tr("You size")} value={tune.youScale} min={0.05} max={4} step={0.01} onChange={(v) => set("youScale", v)} />
      <Slider label={tr("Wang size")} value={tune.wangScale} min={0.05} max={4} step={0.01} onChange={(v) => set("wangScale", v)} />
      <Slider label={tr("Chat height")} value={tune.chatOff} min={-2} max={16} step={0.1} onChange={(v) => set("chatOff", v)} />
      <Slider label={tr("Name height")} value={tune.nameOff} min={-2} max={16} step={0.1} onChange={(v) => set("nameOff", v)} />
      <Slider label={tr("Chat text size")} value={tune.chatScale} min={0.1} max={10} step={0.1} onChange={(v) => set("chatScale", v)} />
      <Slider label={tr("Name text size")} value={tune.nameScale} min={0.1} max={10} step={0.1} onChange={(v) => set("nameScale", v)} />
      <Slider label={tr("Plant size")} value={tune.plantScale} min={0.2} max={4} step={0.05} onChange={(v) => set("plantScale", v)} />
      <div style={{ marginTop: 10, opacity: 0.8, whiteSpace: "pre-line" }}>
        {`cam    [${cam.c.join(", ")}]\ntarget [${cam.t.join(", ")}]`}
      </div>
      <button
        type="button"
        onClick={copyJson}
        style={{
          marginTop: 12,
          width: "100%",
          padding: "8px 0",
          borderRadius: 8,
          border: "none",
          background: copied ? "#00c49a" : "#2d7de0",
          color: "#fff",
          cursor: "pointer",
          fontWeight: 700,
          fontSize: 12,
        }}
      >
        {copied ? tr("✓ Copied!") : tr("Copy JSON")}
      </button>
      <div style={{ marginTop: 6, opacity: 0.6, fontSize: 11 }}>
        {tr("Drag mouse to frame, then Copy JSON")}
      </div>
    </div>
  );
}

const menuItemStyle: React.CSSProperties = {
  display: "block",
  width: "100%",
  textAlign: "left",
  padding: "8px 12px",
  border: "none",
  background: "transparent",
  color: "#fff",
  cursor: "pointer",
  fontSize: 13,
  fontFamily: "ui-sans-serif, system-ui, sans-serif",
};

function ContextMenu({
  menu,
  onReadMeta,
  onAdd,
  onClose,
}: {
  menu: MenuState;
  onReadMeta: () => void;
  onAdd: (kind: PrimKind) => void;
  onClose: () => void;
}) {
  if (!menu) return null;
  return (
    <>
      {/* click-away catcher */}
      <div
        onClick={onClose}
        onContextMenu={(e) => {
          e.preventDefault();
          onClose();
        }}
        style={{ position: "fixed", inset: 0, zIndex: 29 }}
      />
      <div
        style={{
          position: "fixed",
          left: menu.x,
          top: menu.y,
          zIndex: 30,
          minWidth: 170,
          padding: 4,
          borderRadius: 10,
          background: "rgba(12,17,28,0.95)",
          border: "1px solid rgba(255,255,255,0.12)",
          boxShadow: "0 12px 40px rgba(0,0,0,0.4)",
        }}
      >
        {menu.kind === "avatar" ? (
          <>
            <div
              style={{
                padding: "6px 12px 8px",
                fontSize: 12,
                opacity: 0.6,
                color: "#fff",
              }}
            >
              {menu.targetName}
            </div>
            <button type="button" style={menuItemStyle} onClick={onReadMeta}>
              {tr("📄 Read metadata")}
            </button>
          </>
        ) : (
          <>
            <div
              style={{
                padding: "6px 12px 8px",
                fontSize: 12,
                opacity: 0.6,
                color: "#fff",
              }}
            >
              {tr("Add object")}
            </div>
            {PRIMS.map((p) => (
              <button
                key={p.kind}
                type="button"
                style={menuItemStyle}
                onClick={() => onAdd(p.kind)}
              >
                ➕ {p.label}
              </button>
            ))}
          </>
        )}
      </div>
    </>
  );
}

function ProfileRow({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: "flex", gap: 8, marginBottom: 6 }}>
      <span style={{ opacity: 0.55, minWidth: 82, fontSize: 12 }}>{label}</span>
      <span style={{ fontSize: 12 }}>{value}</span>
    </div>
  );
}

function WangProfile({ onClose }: { onClose: () => void }) {
  const p = WANG_PROFILE;
  return (
    <div
      style={{
        position: "absolute",
        top: 12,
        right: 12,
        zIndex: 25,
        width: 300,
        borderRadius: 14,
        overflow: "hidden",
        background: "rgba(12,17,28,0.94)",
        color: "#fff",
        fontFamily: "ui-sans-serif, system-ui, sans-serif",
        boxShadow: "0 16px 50px rgba(0,0,0,0.45)",
      }}
    >
      {/* header */}
      <div
        style={{
          position: "relative",
          padding: "18px 16px 14px",
          background:
            "radial-gradient(120% 120% at 80% 0%, rgba(0,196,154,0.35), transparent 60%), rgba(255,255,255,0.04)",
        }}
      >
        <button
          type="button"
          onClick={onClose}
          style={{
            position: "absolute",
            top: 10,
            right: 10,
            border: "none",
            background: "transparent",
            color: "#fff",
            cursor: "pointer",
            fontSize: 15,
          }}
        >
          ✕
        </button>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div
            style={{
              width: 46,
              height: 46,
              borderRadius: "50%",
              background: "linear-gradient(135deg, #00c49a, #2d7de0)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontWeight: 700,
              fontSize: 20,
            }}
          >
            {p.name[0]}
          </div>
          <div>
            <div style={{ fontWeight: 700, fontSize: 17 }}>{p.name}</div>
            <div style={{ opacity: 0.7, fontSize: 12 }}>{p.role}</div>
          </div>
        </div>
      </div>

      <div style={{ padding: 16 }}>
        <p style={{ margin: "0 0 14px", fontSize: 13, lineHeight: 1.5, opacity: 0.9 }}>
          {p.description}
        </p>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 14 }}>
          {p.traits.map((t) => (
            <span
              key={t}
              style={{
                fontSize: 11,
                padding: "3px 9px",
                borderRadius: 999,
                background: "rgba(255,255,255,0.1)",
              }}
            >
              {t}
            </span>
          ))}
        </div>

        <ProfileRow label={tr("Designed by")} value={p.designedBy} />
        <ProfileRow label={tr("Modeled by")} value={p.modeledBy} />
        <ProfileRow label={tr("Rig")} value={p.rigBy} />
        <ProfileRow label={tr("Owner")} value={p.owner} />
        <ProfileRow label={tr("Chain")} value={p.chain} />
        <ProfileRow label={tr("Standard")} value={p.standard} />
        <ProfileRow label={tr("Animations")} value={p.animations.join(", ")} />

        <div
          style={{
            marginTop: 12,
            paddingTop: 10,
            borderTop: "1px solid rgba(255,255,255,0.1)",
            fontFamily: "ui-monospace, monospace",
            fontSize: 10.5,
            opacity: 0.55,
            wordBreak: "break-all",
          }}
        >
          {tr("CID")} {p.cid}
        </div>
      </div>
    </div>
  );
}

// Browser-agnostic interaction: instead of R3F's synthetic pointer events (which
// OrbitControls can swallow via pointer capture on Firefox), we attach native
// listeners on the canvas and raycast manually — a sphere around Wang and the
// ground plane. This makes click-to-inspect and click-to-spawn reliable.
type Interactions = {
  onWang: () => void;
  onGround: (point: [number, number, number]) => void;
  onWangMenu: (x: number, y: number) => void;
  onGroundMenu: (x: number, y: number, point: [number, number, number]) => void;
  onHoverWang: (over: boolean) => void;
};

function InteractionCatcher({
  handlers,
  wangScale,
}: {
  handlers: React.MutableRefObject<Interactions>;
  wangScale: number;
}) {
  const { camera, gl } = useThree();
  // Attach listeners ONCE (deps are stable). Handlers are read from the ref so
  // they're always current — re-attaching on every render would drop the `down`
  // state and lose rapid clicks.
  useEffect(() => {
    const el = gl.domElement;
    const ray = new Raycaster();
    const floorY = SPACE_GRASS_CONFIG.position[1];
    const wangHeight = resolveAvatarWorldHeight({ instanceScale: wangScale });
    // Generous sphere covering Wang's whole body plus a forgiving margin, so a
    // click anywhere on (or near) him opens the profile — not just his feet.
    const wangSphere = new Sphere(
      new Vector3(WANG_SPAWN[0], floorY + wangHeight / 2, WANG_SPAWN[2]),
      Math.max(2.8, wangHeight * 0.6)
    );
    const floorPlane = new Plane(new Vector3(0, 1, 0), -floorY);
    const v = new Vector2();
    const hitPoint = new Vector3();

    const setRay = (e: PointerEvent | MouseEvent) => {
      const r = el.getBoundingClientRect();
      v.x = ((e.clientX - r.left) / r.width) * 2 - 1;
      v.y = -((e.clientY - r.top) / r.height) * 2 + 1;
      ray.setFromCamera(v, camera);
    };
    const groundPoint = (): [number, number, number] | null =>
      ray.ray.intersectPlane(floorPlane, hitPoint)
        ? [hitPoint.x, hitPoint.y, hitPoint.z]
        : null;

    let down: { x: number; y: number; button: number } | null = null;
    const onDown = (e: PointerEvent) => {
      down = { x: e.clientX, y: e.clientY, button: e.button };
    };
    const onUp = (e: PointerEvent) => {
      const d = down;
      down = null;
      if (!d || d.button !== 0) return;
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6) return; // was a drag
      setRay(e);
      if (ray.ray.intersectsSphere(wangSphere)) return handlers.current.onWang();
      const p = groundPoint();
      if (p) handlers.current.onGround(p);
    };
    let over = false;
    const onMove = (e: PointerEvent) => {
      setRay(e);
      const nowOver = ray.ray.intersectsSphere(wangSphere);
      if (nowOver !== over) {
        over = nowOver;
        handlers.current.onHoverWang(nowOver);
      }
    };

    // pointerup on window (not el): OrbitControls may pointer-capture on the
    // canvas (esp. Firefox), so the up event won't bubble to a canvas listener.
    el.addEventListener("pointerdown", onDown);
    window.addEventListener("pointerup", onUp);
    el.addEventListener("pointermove", onMove);
    return () => {
      el.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointermove", onMove);
    };
  }, [camera, gl, handlers, wangScale]);
  return null;
}

/**
 * Embeddable presentation demo: Wang stands and narrates while you walk around
 * as Toka. No header, wallet, or realtime — loads clean inside an iframe.
 */
export default function DemoHeroScene() {
  const mobileUi = useIsMobileUi();
  const grassInstances = getGrassInstanceBudget(mobileUi);
  const wangPath = useMemo(resolveWang, []);
  const youPath = useMemo(resolveYou, []);
  const wangName = useMemo(resolveName, []);
  const lines = useMemo(resolveLines, []);
  const chatFont = useMemo(resolveFont, []);
  const [lineIdx, setLineIdx] = useState(0);
  const controlsRef = useRef<any>(null);
  const [cam, setCam] = useState<CamInfo>({ c: [0, 0, 0], t: [0, 0, 0] });

  // Interactive mode state.
  const [objects, setObjects] = useState<PlacedObject[]>([]);
  const [selected, setSelected] = useState<string | null>(null); // "wang" | object id
  const [menu, setMenu] = useState<MenuState>(null);
  const [metaOpen, setMetaOpen] = useState(false);
  const [wangHover, setWangHover] = useState(false);
  const objectSeq = useRef(0);

  // Spawn a low-poly body a few units above the point so it drops in and lands.
  // Cap the count so the scene stays snappy — oldest ones fall away.
  const spawnAt = (point: [number, number, number], kind: PrimKind) => {
    objectSeq.current += 1;
    const id = `obj-${objectSeq.current}`;
    const color = PRIM_COLORS[objectSeq.current % PRIM_COLORS.length];
    // Drop from above the click for a satisfying fall-and-land.
    const pos: [number, number, number] = [point[0], point[1] + 4.5, point[2]];    setObjects((o) => [...o, { id, kind, pos, color }].slice(-24));
  };

  // Right-click ground menu → pick a specific primitive.
  const addObject = (kind: PrimKind) => {
    if (menu?.point) spawnAt(menu.point, kind);
    setMenu(null);
  };

  // Click-burst: explode low-poly debris (real physics bodies) at the point.
  const [shards, setShards] = useState<ShardSpec[]>([]);
  // NFT plants that grow out of burst craters.
  const [plants, setPlants] = useState<PlantSpec[]>([]);
  // Shards Toka has absorbed by walking into them.
  const [collected, setCollected] = useState(0);
  // NFT plants Toka has picked.
  const [nftCollected, setNftCollected] = useState(0);
  // Toka's live position, fed by the Player's onPosition callback.
  const playerPos = useRef<[number, number, number] | null>(null);

  const spawnBurst = (point: [number, number, number]) => {
    const color =
      BURST_PALETTE[Math.floor(Math.random() * BURST_PALETTE.length)];
    const style = pickBurstStyle();
    setShards((s) => [...s, ...makeBurstShards(point, color, style)].slice(-48));
    emitBurst({ point, color, style });
    playBurstSound(style);

    // Once the debris settles, an NFT plant sprouts from the crater.
    setTimeout(() => {
      setPlants((p) => [...p, makePlant(point)].slice(-24));
      playSproutSound();
      emitBurst({ point, color, style: "puff" });
    }, 750);
  };

  const collectShard = (
    spec: ShardSpec,
    at: [number, number, number]
  ) => {
    setShards((s) => s.filter((shard) => shard.id !== spec.id));
    setCollected((n) => n + 1);
    playCollectSound();
    emitBurst({ point: at, color: spec.color, style: "puff" });
  };

  const collectPlant = (
    spec: PlantSpec,
    at: [number, number, number]
  ) => {
    setPlants((p) => p.filter((plant) => plant.id !== spec.id));
    setNftCollected((n) => n + 1);
    playCollectSound();
    emitBurst({ point: at, color: spec.color, style: "puff" });
  };

  // Prune expired shards so rapier bodies get freed.
  useEffect(() => {
    const id = setInterval(() => {
      setShards((s) => {
        const now = Date.now();
        const next = s.filter((shard) => now - shard.bornAt < shard.life);
        return next.length === s.length ? s : next;
      });
    }, 700);
    return () => clearInterval(id);
  }, []);

  const [tune, setTune] = useState<Tune>({
    youScale: readNum("youScale", SPACE_AVATAR_INSTANCE_SCALE),
    wangScale: readNum("wangScale", SPACE_AVATAR_INSTANCE_SCALE),
    chatOff: 11.5,
    nameOff: 9,
    chatScale: 0.5,
    nameScale: 0.5,
    plantScale: readNum("plantScale", 1),
  });
  const wangHeight = resolveAvatarWorldHeight({
    instanceScale: tune.wangScale,
  });

  useEffect(() => {
    if (lines.length <= 1) return undefined;
    const id = setInterval(() => {
      setLineIdx((i) => (i + 1) % lines.length);
    }, LINE_INTERVAL_MS);
    return () => clearInterval(id);
  }, [lines]);

  // Current interaction handlers, kept in a ref so the native listeners (which
  // are attached once) always call the latest closures without re-attaching.
  const interactions = useRef<Interactions>({
    onWang: () => {},
    onGround: () => {},
    onWangMenu: () => {},
    onGroundMenu: () => {},
    onHoverWang: () => {},
  });
  interactions.current = {
    onWang: () => {
      setSelected("wang");
      setMetaOpen(true);
    },
    onGround: (p) => {
      setSelected(null);
      setMenu(null);
      spawnBurst(p);
    },
    onWangMenu: (x, y) => {
      setSelected("wang");
      setMenu({ x, y, kind: "avatar", targetName: wangName });
    },
    onGroundMenu: (x, y, p) => {
      setMenu({ x, y, kind: "ground", point: p });
    },
    onHoverWang: (over) => {
      setWangHover(over);
      document.body.style.cursor = over ? "pointer" : "default";
    },
  };

  return (
    <EngineInputProvider>
      <div
        style={{ position: "fixed", inset: 0, background: "#bfe1f3" }}
        onContextMenu={(e) => e.preventDefault()}
      >
        <Preloader />
        <DevPanel tune={tune} setTune={setTune} cam={cam} />

        {/* Collected-shards score. key remounts the pill so the pop animation
            replays on every pickup. */}
        <style>{`@keyframes demo-score-pop { 0% { transform: scale(1.25); } 100% { transform: scale(1); } }`}</style>
        <div
          key={collected + nftCollected}
          style={{
            position: "absolute",
            top: 12,
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 22,
            display: "flex",
            alignItems: "center",
            gap: 8,
            padding: "8px 16px",
            borderRadius: 999,
            background: "rgba(12,17,28,0.82)",
            color: "#fff",
            fontSize: 13,
            fontWeight: 700,
            fontFamily: "ui-sans-serif, system-ui, sans-serif",
            pointerEvents: "none",
            animation:
              collected + nftCollected > 0
                ? "demo-score-pop 0.25s ease"
                : undefined,
          }}
        >
          <span aria-hidden="true">🧊</span>
          {collected}
          <span style={{ opacity: 0.4 }}>·</span>
          <span aria-hidden="true">🌸</span>
          {nftCollected}
        </div>
        <ContextMenu
          menu={menu}
          onReadMeta={() => {
            setMetaOpen(true);
            setMenu(null);
          }}
          onAdd={addObject}
          onClose={() => setMenu(null)}
        />
        {metaOpen && <WangProfile onClose={() => setMetaOpen(false)} />}
        {wangHover && !metaOpen && (
          <div
            style={{
              position: "absolute",
              bottom: 22,
              left: "50%",
              transform: "translateX(-50%)",
              zIndex: 24,
              padding: "8px 16px",
              borderRadius: 999,
              background: "rgba(12,17,28,0.85)",
              color: "#fff",
              fontSize: 13,
              fontFamily: "ui-sans-serif, system-ui, sans-serif",
              pointerEvents: "none",
              whiteSpace: "nowrap",
            }}
          >
            {tr("👤 Click to view")} {wangName}{tr("'s profile")}
          </div>
        )}
        <KeyboardControls map={SPACE_KEYBOARD_MAP}>
          <Canvas
            shadows
            camera={{
              position: DEMO_CAMERA_POSITION,
              near: 0.1,
              far: 1000,
              fov: 70,
            }}
            frameloop="always"
            onPointerMissed={() => {
              setSelected(null);
              setMenu(null);
            }}
          >
            <Sky
              sunPosition={[12, 8, 6]}
              turbidity={6}
              rayleigh={1.2}
              mieCoefficient={0.005}
              mieDirectionalG={0.8}
            />
            <fog attach="fog" args={["#cfe6f5", 40, 140]} />
            <hemisphereLight args={["#eaf6ff", "#3a5d3a", 1.1]} />
            <ambientLight intensity={0.4} />
            <directionalLight
              castShadow
              intensity={2.6}
              color="#fff6e0"
              position={[12, 14, 6]}
            />

            <OrbitControls
              ref={controlsRef}
              makeDefault
              target={CAMERA_TARGET}
              enableDamping={false}
              enablePan
              screenSpacePanning
              // LEFT = orbit, MIDDLE + RIGHT = pan the camera, wheel = zoom.
              // THREE.MOUSE: 0=ROTATE, 1=DOLLY, 2=PAN.
              mouseButtons={{ LEFT: 0, MIDDLE: 2, RIGHT: 2 }}
              minDistance={1}
              maxDistance={40}
              maxPolarAngle={Math.PI / 2.05}
            />
            <CameraReadout controlsRef={controlsRef} onUpdate={setCam} />

            {/* Native pointer + manual raycast — reliable across browsers. */}
            <InteractionCatcher
              handlers={interactions}
              wangScale={tune.wangScale}
            />

            {/* Visual burst layer: sparks, shockwave, flash, FOV punch. */}
            <BurstFx />

            <Suspense fallback={null}>
              <Physics gravity={[0, -15, 0]}>
                {/* invisible floor matching the grass patch */}
                <RigidBody
                  type="fixed"
                  colliders={false}
                  position={[
                    SPACE_GRASS_CONFIG.position[0],
                    SPACE_GRASS_CONFIG.position[1] -
                      FALLBACK_GROUND_HALF_HEIGHT -
                      0.05,
                    SPACE_GRASS_CONFIG.position[2],
                  ]}
                >
                  <CuboidCollider
                    args={[
                      FALLBACK_GROUND_SIZE,
                      FALLBACK_GROUND_HALF_HEIGHT,
                      FALLBACK_GROUND_SIZE,
                    ]}
                  />
                </RigidBody>

                {!readParam("nograss") && (
                <GrassField
                  instances={grassInstances}
                  patchWidth={SPACE_GRASS_CONFIG.patchWidth}
                  terrainAmplitude={SPACE_GRASS_CONFIG.terrainAmplitude}
                  terrainMinY={SPACE_GRASS_CONFIG.terrainMinY}
                  position={SPACE_GRASS_CONFIG.position}
                  windStrength={SPACE_GRASS_CONFIG.windStrength}
                  windFrequency={SPACE_GRASS_CONFIG.windFrequency}
                  gustAmplitude={SPACE_GRASS_CONFIG.gustAmplitude}
                />
                )}

                {/* Wang — the narrator. Click handling is on a dedicated hitbox
                    (see WangHitbox) since skinned meshes raycast unreliably. */}
                <Player
                  charName={wangName}
                  charPath={wangPath}
                  chatMessage={lines[lineIdx]}
                  controlsEnabled={false}
                  spawnPosition={WANG_SPAWN}
                  avatarScale={tune.wangScale}
                  chatOffset={tune.chatOff}
                  nameOffset={tune.nameOff}
                  chatScale={tune.chatScale}
                  nameScale={tune.nameScale}
                  chatFont={chatFont}
                />
                {(wangHover || selected === "wang") && (
                  <group>
                    {/* highlight ring at Wang's feet */}
                    <mesh
                      raycast={() => null}
                      rotation={[-Math.PI / 2, 0, 0]}
                      position={[
                        WANG_SPAWN[0],
                        SPACE_GRASS_CONFIG.position[1] + 0.02,
                        WANG_SPAWN[2],
                      ]}
                    >
                      <ringGeometry
                        args={[
                          0.7 * tune.wangScale,
                          0.95 * tune.wangScale,
                          48,
                        ]}
                      />
                      <meshBasicMaterial
                        color={selected === "wang" ? "#00c49a" : "#7fe7d3"}
                        transparent
                        opacity={0.9}
                      />
                    </mesh>
                    {/* glow column so the whole body reads as highlighted */}
                    <mesh
                      raycast={() => null}
                      position={[
                        WANG_SPAWN[0],
                        SPACE_GRASS_CONFIG.position[1] + wangHeight / 2,
                        WANG_SPAWN[2],
                      ]}
                    >
                      <cylinderGeometry
                        args={[
                          0.75 * tune.wangScale,
                          0.75 * tune.wangScale,
                          wangHeight,
                          20,
                          1,
                          true,
                        ]}
                      />
                      <meshBasicMaterial
                        color="#00e4af"
                        transparent
                        opacity={wangHover && selected !== "wang" ? 0.12 : 0.06}
                        side={2}
                        depthWrite={false}
                      />
                    </mesh>
                  </group>
                )}

                {/* Click-burst debris — real rapier bodies that collide with
                    everything, then expire. Toka absorbs the ones she touches. */}
                <BurstDebris
                  shards={shards}
                  playerPos={playerPos}
                  onCollect={collectShard}
                />

                {/* NFT plants grown from burst craters — Toka picks them up. */}
                <NftGarden
                  plants={plants}
                  scaleMul={tune.plantScale}
                  playerPos={playerPos}
                  onCollect={collectPlant}
                />

                {/* Placed primitives — dynamic bodies that drop in and land.
                    Click to select. */}
                {objects.map((o) => {
                  const sel = selected === o.id;
                  return (
                    <RigidBody
                      key={o.id}
                      colliders="cuboid"
                      position={o.pos}
                      restitution={0.3}
                      friction={0.9}
                    >
                      <mesh
                        castShadow
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelected(o.id);
                        }}
                      >
                        <PrimGeometry kind={o.kind} />
                        <meshStandardMaterial
                          color={o.color}
                          emissive={sel ? o.color : "#000000"}
                          emissiveIntensity={sel ? 0.45 : 0}
                          roughness={0.4}
                        />
                      </mesh>
                      {sel && (
                        <mesh raycast={() => null} scale={1.12}>
                          <PrimGeometry kind={o.kind} />
                          <meshBasicMaterial
                            color="#ffffff"
                            wireframe
                            transparent
                            opacity={0.4}
                          />
                        </mesh>
                      )}
                    </RigidBody>
                  );
                })}

                {/* You — Toka: walk around with WASD; the camera follows. */}
                <Player
                  charName="You"
                  charPath={youPath}
                  controlsEnabled
                  onPosition={(p) => {
                    playerPos.current = p;
                  }}
                  spawnPosition={YOU_SPAWN}
                  avatarScale={tune.youScale}
                  chatOffset={tune.chatOff}
                  nameOffset={tune.nameOff}
                  chatScale={tune.chatScale}
                  nameScale={tune.nameScale}
                  chatFont={chatFont}
                />
              </Physics>
            </Suspense>
          </Canvas>
        </KeyboardControls>
      </div>
    </EngineInputProvider>
  );
}
