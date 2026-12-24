import type { Placement } from "../props/catalog";
export const planets = [
  ["Vela", "6b55fc", "ffabdf", "78f7ff"],
  ["Solara", "e24054", "ffab67", "ffe4a0"],
  ["Nacre", "10768b", "68ffe4", "dbffb8"],
  ["Iris", "5825b8", "ed77f4", "ffe1fa"],
  ["Sora", "1563d1", "8ed1ff", "e0f9ff"],
  ["Lume", "ad5426", "ffce69", "fff7ca"],
  ["Tilia", "277069", "adf561", "faeea9"],
  ["Roselle", "a82a7a", "ff80a3", "ffc3a1"],
  ["Cirrus", "525d97", "bdc7ff", "ffffff"],
  ["Ember", "b12535", "ff7e38", "ffd45b"],
  ["Laguna", "15379f", "2983fb", "58ffe8"],
  ["Lyra", "6c319c", "b481ff", "7eeaff"],
] as const;
export const PALETTE = [
  "#19223c",
  "#677392",
  "#9057ed",
  "#3367ff",
  "#0db2df",
  "#0cba96",
  "#97cd23",
  "#ffce35",
  "#ff8934",
  "#ef3959",
  "#fb64c8",
  "#ffffff",
];
export const MAX_POINTS = 8192;
export const MAX_LINES = 256;
export type Point = [number, number];
export type Stroke = { color: number; width: number; points: Point[] };
export type PlanetInfo = { id: number; until: number; mine: boolean; revision: number };
export type PlanetAction =
  | { op: "list" }
  | { op: "rent" | "open"; id: number }
  | { op: "furnish"; id: number; revision: number; layout: Placement[] }
  | { op: "paint"; id: number; revision: number; strokes: Stroke[] }
  | { op: "release"; id: number; revision: number };
export type PlanetResponse =
  | { error: string }
  | { now: number; rooms: PlanetInfo[] }
  | { now: number; room: PlanetInfo; strokes: Stroke[]; layout?: Placement[] };

export function parsePlanet(hash: string): number | undefined {
  if (hash === "#planets") return 0;
  const match = /^#planet=([1-9][0-9]?)$/.exec(hash);
  if (match && Number(match[1]) <= planets.length) return Number(match[1]);
}

export const numberTag = (id: number) => String(id).padStart(2, "0");
export const planetHash = (id: number) => "#planet=" + id;

export function drawStroke(ctx: CanvasRenderingContext2D, line: Stroke) {
  const [start, ...points] = line.points;
  if (!start) return;
  ctx.strokeStyle = ctx.fillStyle = PALETTE[line.color];
  ctx.lineJoin = ctx.lineCap = "round";
  ctx.lineWidth = line.width;
  ctx.beginPath();
  if (!points.length) {
    ctx.arc(start[0], start[1], line.width / 2, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  ctx.moveTo(...start);
  for (const p of points) ctx.lineTo(...p);
  ctx.stroke();
}

export function renderArt(canvas: HTMLCanvasElement, strokes: Stroke[]) {
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, 960, 540);
  for (const stroke of strokes) drawStroke(ctx, stroke);
}

export function canvasPoint(x: number, y: number, box: DOMRect): Point {
  return [
    Math.round(Math.min(960, Math.max(0, ((x - box.left) * 960) / box.width))),
    Math.round(Math.min(540, Math.max(0, ((y - box.top) * 540) / box.height))),
  ];
}
