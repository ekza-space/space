// Each spoke bisects a free gap between two of the original walkways.
// Bearings line up with openings in the 14.36 m rim in collision.glb.
export const islandGates = ["Math", "Chess", "Piano", "Isles", "Agora", "Omoba", "Kids"] as const;
export type IslandGate = (typeof islandGates)[number];
export function isIslandGate(id: string): id is IslandGate {
  return islandGates.some((g) => g === id);
}

export const gateDistance = 39;
// Local x, z and height of the flowering trees behind each island gate.
export const groveTree = [3.3, -1.78, 4.35] as const;
export const radius = 6.9;
export const inset = 1.65;
export const bridgeHalfWidth = 1.72;
export const bridgeEnd = gateDistance - 14.12;
export const landing = inset + Math.sqrt(radius ** 2 - bridgeHalfWidth ** 2);

function island(bearing: number) {
  const a = (bearing * Math.PI) / 180;
  const x = Math.sin(a),
    z = -Math.cos(a);
  return {
    center: [x * gateDistance, 1.35, z * gateDistance],
    forward: [x, 0, z],
    halfExtents: [1.73, 1.45, 0.72],
    kind: "destination",
  };
}

export const islands = {
  Agora: island(0),
  Math: island(-51.39),
  Piano: island(51.39),
  Chess: island(-113.28),
  Isles: island(113.28),
  Omoba: island(-146),
  // The unbroken east rim panel spans 72.15° to 88.25°.
  Kids: island(80.2),
};

// Keep the original ramps, walls and arches. Cut just the openings
// through the outer wall, testing triangles on that rim only.
export function openBridges(vertices: Float32Array, indices: Uint32Array) {
  const kept: number[] = [];
  // The two wide panels are chords. Their centres sit inside the
  // radius of the rim, so identify wall triangles by their vertices.
  const onRim = (i: number) => Math.abs(Math.hypot(vertices[i], vertices[i + 2]) - 14.36) < 0.1;
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i] * 3,
      b = indices[i + 1] * 3,
      c = indices[i + 2] * 3;
    const x = (vertices[a] + vertices[b] + vertices[c]) / 3;
    const z = (vertices[a + 2] + vertices[b + 2] + vertices[c + 2]) / 3;
    const opening =
      onRim(a) && onRim(b) && onRim(c) &&
      islandGates.some((id) => {
        const [dx, , dz] = islands[id].forward;
        return x * dx + z * dz > 0 && Math.abs(x * dz - z * dx) < bridgeHalfWidth;
      });
    if (!opening) kept.push(indices[i], indices[i + 1], indices[i + 2]);
  }
  return new Uint32Array(kept);
}

// The bridge and round deck share a chord. Local +Z points towards the hub.
// A continuous outside wall keeps jumping players on the walkable surface.
export function islandCollider(): [Float32Array, Uint32Array] {
  const v: number[] = [],
    faces: number[] = [];
  const w = bridgeHalfWidth,
    angle = Math.asin(w / radius);
  for (const id of islandGates) {
    const [dx, , dz] = islands[id].forward;
    function point(x: number, y: number, z: number) {
      return v.push((gateDistance - z) * dx - x * dz, y, (gateDistance - z) * dz + x * dx) / 3 - 1;
    }
    function edge(x: number, z: number) {
      return [point(x, 0, z), point(x, 5.5, z)] as const;
    }
    function wall([a, b]: readonly number[], [c, d]: readonly number[]) {
      faces.push(a, b, d, a, d, c);
    }
    const hub = point(0, 0, inset);
    const start = edge(w, landing);
    let last = start;
    for (let i = 1; i <= 48; i++) {
      const t = angle + ((2 * Math.PI - 2 * angle) * i) / 48;
      const next = edge(radius * Math.sin(t), inset + radius * Math.cos(t));
      faces.push(hub, last[0], next[0]);
      wall(last, next);
      last = next;
    }
    const left = edge(-w, bridgeEnd),
      right = edge(w, bridgeEnd);
    faces.push(hub, last[0], start[0], last[0], left[0], start[0], start[0], left[0], right[0]);
    wall(last, left);
    wall(right, start);
  }
  return [new Float32Array(v), new Uint32Array(faces)];
}
