import { tr } from "../../i18n";
import type { Vector3Tuple } from "../../world/types";
import type { RoomAssetInstance, RoomProgramState } from "./types";

export type LevelBlock = {
  id: string;
  position: Vector3Tuple;
  rotation: Vector3Tuple;
  halfSize: Vector3Tuple;
};

export type RoomLevel = {
  blocks: LevelBlock[];
  spawn: Vector3Tuple;
  problem?: string;
};

function inactive(problem?: string): RoomLevel {
  return { blocks: [], spawn: [0, 2, 0], problem };
}

function validTriple(value: Vector3Tuple, limit: number) {
  return Array.isArray(value) && value.length === 3 &&
    value.every(v => Number.isFinite(v) && Math.abs(v) <= limit);
}

// Absolute rotation matrix times local half sizes. Use the same XYZ Euler
// convention as Three, Rapier and the room validator's clearance check.
function bounds({ rotation: [x, y, z], halfSize: [w, h, d] }: LevelBlock): Vector3Tuple {
  const sx = Math.sin(x), cx = Math.cos(x);
  const sy = Math.sin(y), cy = Math.cos(y);
  const sz = Math.sin(z), cz = Math.cos(z);
  const extent = (a: number, b: number, c: number) =>
    Math.abs(a) * w + Math.abs(b) * h + Math.abs(c) * d;
  return [
    extent(cy * cz, -cy * sz, sy),
    extent(cx * sz + sx * cz * sy, cx * cz - sx * sz * sy, -sx * cy),
    extent(sx * sz - cx * cz * sy, sx * cz + cx * sz * sy, cx * cy),
  ];
}

export function buildRoomLevel(state: Pick<RoomProgramState, "version" | "objects">): RoomLevel {
  // Never infer collisions from the shape or name of a legacy decoration.
  if (state.version !== 3) return inactive();
  if (state.objects.length > 200) return inactive(tr("Keep the room within 200 objects."));
  const blocks: LevelBlock[] = [];
  let start: LevelBlock | undefined;
  const ids = new Set<string>();
  for (const object of state.objects) {
    if (ids.has(object.id)) return inactive(tr("Remove duplicate object IDs before saving this level."));
    ids.add(object.id);
    const { physics, position, rotation, scale } = object;
    if (physics == null) continue;
    if (object.kind !== "cube" || (physics !== "solid" && physics !== "spawn")) {
      return inactive(tr("Only cubes can be platforms or walls."));
    }
    if (!validTriple(position, 256) || !validTriple(rotation, 10_000) ||
        !validTriple(scale, 80) || scale.some(v => Math.abs(v) < 0.1)) {
      return inactive(tr("Use solid sizes from 0.1 to 80 and positions within ±256."));
    }
    const halfSize: Vector3Tuple = [Math.abs(scale[0]) / 2, Math.abs(scale[1]) / 2, Math.abs(scale[2]) / 2];
    const block = { id: object.id, position, rotation, halfSize };
    blocks.push(block);
    if (physics !== "spawn") continue;
    if (start) return inactive(tr("Choose only one starting platform."));
    if (rotation[0] !== 0 || rotation[2] !== 0 || halfSize[0] < 1 || halfSize[2] < 1 ||
        position[1] + halfSize[1] < -1.70 || Math.abs(position[0]) > 36 || Math.abs(position[2]) > 36) {
      return inactive(tr("Keep the start flat, at least 2 × 2, above the floor and within ±36 on X and Z."));
    }
    start = block;
  }
  if (!blocks.length) return inactive();

  const x = start?.position[0] ?? 0;
  const z = start?.position[2] ?? 0;
  let floor = start ? start.position[1] + start.halfSize[1] : -1.75;
  for (const block of blocks) {
    if (block === start) continue;
    const [dx, dy, dz] = bounds(block);
    const [bx, by, bz] = block.position;
    if (Math.abs(bx - x) >= dx + 2.05 || Math.abs(bz - z) >= dz + 2.05) continue;
    if (start && by + dy > floor + 0.001 && by - dy < floor + 4.25) {
      return inactive(tr("Move the obstruction away from the space above the starting platform."));
    }
    // Without an authored start, drop onto the top of the stack at the origin.
    if (!start) floor = Math.max(floor, by + dy);
  }
  // Leave 0.15 above the largest player shape (the fallback ball has radius 2).
  return { blocks, spawn: [x, floor + 2.15, z] };
}

export function patchRoomObject(objects: RoomAssetInstance[], id: string, patch: Partial<RoomAssetInstance>) {
  return objects.map((object): RoomAssetInstance => {
    if (object.id !== id) {
      // Reassigning the start leaves the former platform solid.
      return patch.physics === "spawn" && object.physics === "spawn" ? { ...object, physics: "solid" } : object;
    }
    if (patch.physics !== "spawn") return { ...object, ...patch };
    const [x, y, z] = patch.scale ?? object.scale;
    return {
      ...object, ...patch, rotation: [0, (patch.rotation ?? object.rotation)[1], 0],
      scale: [Math.max(2, Math.abs(x)), y, Math.max(2, Math.abs(z))],
    };
  });
}
