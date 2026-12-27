import { engrave } from "./score";
import { unpack, type Practice, type Piece, type Hand } from "./practice";

// Only keep a short window of engraved bars. Both the HUD and the 3D stand
// use the same positions, including any irregular spacing around ornaments.
type Tile = ReturnType<typeof engrave> & { points: { x: number; tick: number; index: number; hands: string[] }[] };
const caches = new WeakMap<Piece, Map<number, Tile>>();
const width = 720,
  height = 230;
function tile(piece: Piece, bar: number) {
  let cache = caches.get(piece);
  if (!cache) {
    cache = new Map();
    caches.set(piece, cache);
  }
  let entry = cache.get(bar);
  if (entry) return entry;
  const score = engrave(piece, bar, true);
  const points: Tile["points"] = [];
  for (let index = 0; index < piece.rows.length; index++) {
    const row = piece.rows[index],
      tick = row[0];
    if (tick >= (bar + 1) * piece.bar) break;
    if (tick < bar * piece.bar) continue;
    const x = score.cursor(tick);
    if (x !== undefined) points.push({ x: x + 5, tick, index, hands: unpack(row).map((n) => n.side) });
  }
  entry = { ...score, points };
  if (cache.size >= 9) cache.delete(cache.keys().next().value!);
  cache.set(bar, entry);
  return entry;
}
export function ribbonX(piece: Piece, tick: number) {
  const bar = Math.min(Math.floor((piece.length - 1) / piece.bar), Math.max(0, Math.floor(tick / piece.bar)));
  const points = tile(piece, bar).points;
  let prev = { x: 0, tick: bar * piece.bar };
  for (const point of points) {
    if (tick <= point.tick) {
      if (tick === point.tick) return bar * width + point.x;
      return bar * width + prev.x + ((point.x - prev.x) * (tick - prev.tick)) / (point.tick - prev.tick);
    }
    prev = point;
  }
  return (
    bar * width + prev.x + (width - prev.x) * Math.min(1, (tick - prev.tick) / ((bar + 1) * piece.bar - prev.tick))
  );
}
export function closestAttack(piece: Piece, hand: Hand, x: number) {
  const bar = Math.max(0, Math.min(Math.floor(x / width), Math.ceil(piece.length / piece.bar) - 1));
  let distance = Infinity,
    index = 0;
  for (let offset = 0; offset < Math.ceil(piece.length / piece.bar); offset++) {
    for (const n of offset ? [bar - offset, bar + offset] : [bar]) {
      if (n < 0 || n * piece.bar >= piece.length) continue;
      for (const point of tile(piece, n).points) {
        if (hand !== "both" && !point.hands.includes(hand)) continue;
        const d = Math.abs(point.x + n * width - x);
        if (d < distance) {
          index = point.index;
          distance = d;
        }
      }
    }
    if (distance <= offset * width) break;
  }
  return index;
}
export function paintRibbon(canvas: HTMLCanvasElement, p: Practice, position: number) {
  const c = canvas.getContext("2d")!,
    scale = canvas.height / height;
  const { hand, free, loop, mark } = p.snapshot();
  const w = canvas.width / scale;
  const left = Math.max(0, position - w * 0.32);
  c.setTransform(scale, 0, 0, scale, 0, 0);
  c.fillStyle = "#fff6de";
  c.fillRect(0, 0, w, height);
  for (let bar = Math.floor(left / width); bar < p.count && bar * width < left + w; bar++) {
    const x = bar * width - left;
    const { sheet } = tile(p.piece, bar);
    c.drawImage(sheet, x, 0, width, height);
    c.fillStyle = "#fff6deb5";
    if (loop && (bar < loop.start || bar > loop.end)) c.fillRect(x, 0, width, height);
    else if (hand !== "both") c.fillRect(x, hand === "left" ? 16 : 113, width, 100);
    const marker = bar === mark || bar === loop?.end;
    c.fillStyle = marker ? "#8b4b12" : "#635645";
    c.font = "bold 17px system-ui";
    c.fillText(String(bar + 1), x + 10, 20);
    if (marker) {
      c.fillStyle = "#cd7e28";
      if (bar === mark) c.fillRect(x, 0, 5, height);
      if (bar === loop?.end) c.fillRect(x + width - 5, 0, 5, height);
    }
  }
  if (!free) {
    const x = position - left;
    c.fillStyle = "#10af962e";
    c.fillRect(x - 13, 5, 28, height - 10);
    c.fillStyle = "#007d70";
    c.fillRect(x - 13, 5, 3, height - 10);
    c.beginPath();
    c.moveTo(x - 21, 0);
    c.lineTo(x - 11, 13);
    c.lineTo(x - 1, 0);
    c.fill();
  }
  c.resetTransform();
  return left;
}
