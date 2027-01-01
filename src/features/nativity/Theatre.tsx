import { useMemo, useRef } from "react";
import { createPortal, useFrame } from "@react-three/fiber";
import { Group, PerspectiveCamera, Scene } from "three";
import { Angel } from "./Angel";
import { Bethlehem } from "./Bethlehem";
import { Tableau } from "./Tableau";
import { ease, film, tableau, type Screening, type Speaker, type Shot } from "./model";

// Focus point, minimum visible width, minimum visible height, horizontal camera offset.
type Framing = [number, number, number, number, number, number];
const close: Record<Speaker, Framing> = {
  mary: [-.73, 1.28, .12, 1.62, 1.98, .16],
  joseph: [.84, 1.52, .12, 1.65, 2.16, -.22],
  child: [-.25, .92, .48, 1.56, 1.43, -.17],
  shepherd: [-2.95, 1.29, 1.66, 1.74, 2.6, .22],
  shepherd2: [-4.18, 1.25, .54, 1.73, 2.42, .16],
  magus: [2.95, 1.56, 1.66, 1.8, 3.06, -.27],
  magus2: [4.18, 1.55, .54, 1.82, 3.13, -.19],
};
const wide: Framing = [0, 2.8, 0, 11.6, 9.5, 0];
function shot(id: Shot, t: number): Framing {
  switch (id) {
    case "town": return [0, 2.58, -.35, 9.5 - t * 3.2, 9.8 - t * 3.2, -.24 + .18 * t];
    case "mary": case "joseph": return close[id];
    case "waiting": return [0, 1.29, .33, 3.94, 3.9 - t, .14 - .22 * t];
    case "birth": return [-.25, 1.23 - .28 * t, .42, 3.7 - 2 * t, 4 - 2.25 * t, -.06];
    case "angel": return [-5, 3.83, .4, 4.88, 5.3 - 1.15 * t, .09];
    case "flock": return [-7.16 + ease(t * 1.6) * 3.77, 1.23, 1.26, 4.96, 4.67, .21];
    case "witness": return [-3.52, 1.17, 1.2, 3.25, 3.46, .22];
    case "star": return [1.84 * t, 5.34 - 2.48 * t, -.96 + 1.5 * t, 4.15 + 4.54 * t, 4.1 + 5.07 * t, -.13];
    case "gifts": return [3.48, 1.35, 1.24, 3.36, 3.58, -.28];
    case "heart": return [-.41, 1.26, .21, 2.3, 2.17 + .53 * t, .19];
    case "peace": return [0, 2.66, 0, 8.6 + 3.4 * t, 8 + 1.5 * t, .16 - .16 * t];
  }
}

// Reuse the host's WebGL context. This scene owns its camera, fog and lights.
// The hall continues to receive presence updates but never contributes actors,
// name tags, weather, shadows or camera controls to the performance.
export function Theatre({ story, mobile }: { story: Screening; mobile: boolean }) {
  const stage = useMemo(() => new Scene(), []);
  const camera = useMemo(() => new PerspectiveCamera(38, 1, .035, 90), []);
  const angel = useRef<Group>(null!);
  const reveal = useMemo(() => ({ value: 0 }), []);
  const reduced = useMemo(() => matchMedia("(prefers-reduced-motion: reduce)"), []);
  const motion = useMemo(() => tableau(false), []);
  const cycle = useMemo(() => ({ daylight: { value: 0 } }), []);
  useFrame(({ size: { width, height } }, dt) => {
    // Limit catch-up after backgrounding or a stalled tab.
    const delta = document.hidden ? 0 : Math.min(.25, dt);
    story.advance(delta);
    const { index, panel, speaker, paused } = story.snapshot();
    motion.reduced = reduced.matches;
    if (!motion.reduced && (panel !== "film" || !paused)) motion.time += delta;
    story.pose(motion);
    const t = motion.reduced ? 1 : ease(story.progress);
    const id = film[index].id;
    reveal.value = panel === "film" && id === "angel" ?
      (motion.reduced ? 1 : ease(story.progress * 5) * ease((1 - story.progress) * 6)) : 0;
    angel.current.position.y = 2.7 + .075 * Math.sin(motion.time * 1.4);
    const [x, y, z, w, h, pan] = speaker ? close[speaker] : panel === "film" ? shot(id, t) : wide;
    const side = height <= 510 && width > height && panel !== "film";
    const bottom = side ? 0 : panel === "talk" ? .19 : panel === "cast" ? .15 :
      panel === "end" ? .13 : Math.min(.158, 91 / height);
    const aspect = width / height;
    const letterbox = side ? .55 : 1;
    // On portrait phones, widen the lens instead of backing through the hills.
    const span = Math.max(h * (1 + bottom * .88), w / (aspect * letterbox));
    const distance = Math.min(14, span / .688);
    camera.fov = 360 / Math.PI * Math.atan(span / (2 * distance));
    const drift = motion.reduced || panel !== "film" ? 0 : (t - .5) * .068;
    camera.position.set(x + (pan + drift) * distance, y + distance * (id === "angel" && panel === "film" ? -.12 : .086), z + distance);
    camera.setViewOffset(width, height, side ? .214 * width : 0, height * bottom, width, height);
    camera.lookAt(x, y, z);
  }, -1);
  useFrame(({ gl }) => {
    // Lighting outside the film follows the day/night cycle. Keep the
    // exposure of the independent night scene constant between screenings.
    const exposure = gl.toneMappingExposure;
    gl.toneMappingExposure = 1.06;
    try { gl.render(stage, camera); }
    finally { gl.toneMappingExposure = exposure; }
  }, 1);
  return createPortal(<>
    <Bethlehem motion={motion} mobile={mobile} />
    <Tableau motion={motion} mobile={mobile} cycle={cycle} born={false} />
    <group ref={angel} position={[-5, 2.7, .4]}>
      <Angel progress={reveal} mobile={mobile} />
    </group>
  </>, stage, { camera });
}
