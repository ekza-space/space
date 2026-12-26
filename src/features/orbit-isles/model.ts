import { tr } from "../../i18n";
// Orbit Isles v1. These seeds and palette indices are part of the save format.
// Keep them stable. A new base terrain needs its own version prefix.
export const SIDE = 33, HIGH = 20, R = 16, LAYER = SIDE * SIDE, VOLUME = HIGH * LAYER;
export const UNIT = 1.4, LIMIT = 2048;
export type XYZ = [number, number, number];
export const SPAWN: XYZ = [0, 1.55, 5 * UNIT];
export const THEMES = [tr("Mint lagoon"), tr("Petal peaks"), tr("Blank canvas")];
export const materials = [
  { name: tr("Remove"), cap: "#ffafab", wall: "#f47982" },
  { name: tr("Meadow"), cap: "#97efac", wall: "#39ae95" },
  { name: tr("Apricot"), cap: "#ffcf91", wall: "#ed8f80" },
  { name: tr("Lagoon"), cap: "#84f3ff", wall: "#37b5db" },
  { name: tr("Orchid"), cap: "#c6a4ff", wall: "#8a6ade" },
  { name: tr("Basalt"), cap: "#808bb9", wall: "#485581" },
  { name: tr("Glow"), cap: "#fff8ae", wall: "#ffbd4b" },
  { name: tr("Bloom"), cap: "#ffaac9", wall: "#e15ea4" },
];
export const index = (x: number, y: number, z: number) =>
  x < -R || x > R || y < 0 || y >= HIGH || z < -R || z > R ? -1 : y * LAYER + (z + R) * SIDE + x + R;
export const cell = (id: number): XYZ => [id % SIDE - R, Math.floor(id / LAYER), Math.floor(id / SIDE) % SIDE - R];
export const center = (x: number, y: number, z: number): XYZ => [x * UNIT, (y - 3.5) * UNIT, z * UNIT];
export const protectedCell = (id: number) =>
  id % LAYER === index(0, 0, 5) && id >= 3 * LAYER && id < 7 * LAYER;
// Match the public Sandbox's five-cell arrival strip on the room server.
export function protectedLanding(id: number) {
  const [x, y, z] = cell(id);
  return Math.abs(x) <= 2 && z === 5 && y >= 3 && y <= 6;
}
export const validSlot = (s: number) => Number.isInteger(s) && s >= 1 && s <= THEMES.length;
export const seedCode = (slot: number) => "oi1-" + slot;

export function terrain(slot: number) {
  if (!validSlot(slot)) throw Error(tr("Unknown world"));
  const map = new Uint8Array(VOLUME);
  const put = (x: number, y: number, z: number, v: number) => { map[index(x,y,z)] = v; };
  const grove = slot === 1;
  for (let x = -R; x <= R; x++) for (let z = -R; z <= R; z++) {
    const d = x*x + z*z;
    if (slot === 3) {
      if (Math.abs(x) <= 10 && Math.abs(z) <= 10) {
        put(x,3,z,Math.abs(x) === 10 || Math.abs(z) === 10 ? 3 : 5);
      }
      continue;
    }
    // An open central lawn, low terraces, then detached stepping islands.
    const shelf = (x-10)**2 + (z+10)**2 <= 18 || (x+12)**2 + (z+5)**2 <= 14;
    const hill = Math.min((x+6)**2 + (z+4)**2, (x-6)**2 + (z+1)**2);
    if (!shelf && d > 95 + ((x*x + z*z*3 + x*z + 18) % 19)) continue;
    const peak = shelf ? (x > 0 ? 5 : 4) : 3 + +(hill < 14) + +(hill < 6) + +(!grove && hill < 3);
    const pool = (x-4)**2 + (z-4)**2 <= 7 || (x+3)**2 + (z+6)**2 < 7;
    const path = z <= 1 && z >= -8 && (x === (z < -3 ? 1 : 0) || (z === -3 && x === 1));
    for (let y = (shelf || d > 69 ? 2 : d > 34 ? 1 : 0); y <= peak; y++) {
      const top = pool ? 3 : path ? 2 : grove ? 1 : hill < 14 ? 7 : 4;
      put(x,y,z,y === peak ? top : y + 1 === peak ? 4 : 5);
    }
  }
  if (slot !== 3) {
    // Living lanterns and an unfinished arch to extend.
    for (const [x,z] of [[-6,-4],[6,-1],[10,-10],[-12,-5],[-6,4],[4,-6]]) {
      let h=3;
      while (map[index(x,h+1,z)]) h++;
      for (let k=1;k<=3;k++) put(x,h+k,z,k===3?6:5);
      for (const [dx,dz] of [[1,0],[-1,0],[0,-1],[0,1],[0,0]]) {
        put(x+dx,h+3+Number(!dx && !dz),z+dz, (grove ? x<0 : x>0) ? 7 : 3);
      }
    }
    for (const x of [-1,3]) for(let y=4;y<=6;y++) put(x,y,-7,y===6?6:4);
    for (const x of [-1,0,2,3]) put(x,7,-7,2);
    for (const [x,z] of [[-4,0],[3,-3],[-3,6],[7,4],[-2,-4],[1,-9]]) put(x,4,z,7);
  }
  put(0,3,5,6);
  return map;
}

const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
// Three symbols per changed cell. Zero is a real edit (a hole).
export function encode(slot: number, changes: ReadonlyMap<number, number>) {
  let result = seedCode(slot);
  for (const [id, value] of [...changes].sort((a,b) => a[0] - b[0])) {
    const n = id*8 + value;
    result += alphabet[n>>12] + alphabet[(n>>6)&63] + alphabet[n&63];
  }
  return result;
}
export function decode(code: string, slot: number): Map<number, number> | null {
  if (!validSlot(slot) || !code.startsWith(seedCode(slot)) || code.length > 5 + LIMIT*3 || (code.length-5)%3) return null;
  const edits = new Map<number, number>();
  let last = -1;
  for (let i=5; i<code.length; i+=3) {
    const a=alphabet.indexOf(code[i]), b=alphabet.indexOf(code[i+1]), c=alphabet.indexOf(code[i+2]);
    if (a<0 || b<0 || c<0) return null;
    const id = a*512 + b*8 + (c>>3);
    if (id <= last || id >= VOLUME || protectedCell(id)) return null;
    edits.set(id,c&7);
    last=id;
  }
  return edits;
}

export function overlaps(id: number, player: XYZ) {
  const [x,y,z] = center(...cell(id));
  return Math.abs(player[0] - x) < UNIT/2+.51 && Math.abs(player[2] - z) < UNIT/2+.51 &&
    Math.abs(player[1] - y) < UNIT/2+1.24;
}

// Traverse grid boundaries along a normalized ray. The last empty cell is
// the neighbor on the selected face, even on side walls and under bridges.
export function trace(map: Uint8Array, origin: XYZ, direction: XYZ, distance: number) {
  const p = [origin[0]/UNIT+.5,origin[1]/UNIT+4,origin[2]/UNIT+.5];
  const v = p.map(Math.floor);
  const step = direction.map(Math.sign);
  const delta = direction.map(n=> n ? Math.abs(UNIT/n) : Infinity);
  const edge = p.map((n,i)=> !step[i] ? Infinity : Math.abs(v[i]+Number(step[i]>0)-n)*delta[i]);
  let t = 0, before = -1;
  while (t <= distance) {
    const id = index(v[0],v[1],v[2]);
    if (id >= 0 && map[id]) return { id, before, distance: t };
    const axis = edge[0] < edge[1] ? (edge[0] < edge[2] ? 0 : 2) : (edge[1] < edge[2] ? 1 : 2);
    t = edge[axis];
    if (!Number.isFinite(t)) break;
    before=id;
    edge[axis]+=delta[axis];
    v[axis]+=step[axis];
  }
  return null;
}

// Fuse contiguous runs along X and Z. Terrain colliders stay proportional
// to the exposed contours instead of spawning a physics component per cube.
export function rectangles(map: Uint8Array) {
  const seen = new Uint8Array(VOLUME);
  const boxes: { id: number; pos: XYZ; half: XYZ }[] = [];
  const free = (id: number) => !!map[id] && !seen[id];
  for (let i=0; i<VOLUME; i++) {
    if (!free(i)) continue;
    const [x,y,z] = cell(i);
    let w=1, d=1;
    while (x+w<=R && free(i+w)) w++;
    outer: while(z+d<=R) {
      for(let a=0;a<w;a++) if(!free(i+d*SIDE+a)) break outer;
      d++;
    }
    for (let b=0;b<d;b++) seen.fill(1,i+b*SIDE,i+b*SIDE+w);
    boxes.push({id:i, pos:center(x+(w-1)/2,y,z+(d-1)/2),half:[w*UNIT/2,UNIT/2,d*UNIT/2]});
  }
  return boxes;
}
