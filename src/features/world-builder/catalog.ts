import type {
  RoomAssetDefinition,
  RoomAssetKind,
  RoomEnvironmentId,
} from "./types";

export const ROOM_ENVIRONMENTS: Array<{
  id: RoomEnvironmentId;
  label: string;
  description: string;
}> = [
  {
    id: "cosmic-grass",
    label: "Cosmic Grass",
    description: "Current demo world: cosmic dust, grass field, physics floor.",
  },
  {
    id: "empty-space",
    label: "Empty Space",
    description: "Clean black room for object layout tests.",
  },
  {
    id: "studio-grid",
    label: "Studio Grid",
    description: "Simple editor-like floor for arranging assets.",
  },
];

export const ROOM_ASSET_CATALOG: RoomAssetDefinition[] = [
  {
    kind: "sphere",
    label: "Sphere",
    description: "Simple reference orb.",
    color: "#38bdf8",
  },
  {
    kind: "cube",
    label: "Cube",
    description: "Blockout primitive for world prototyping.",
    color: "#f97316",
  },
  {
    kind: "torus",
    label: "Torus",
    description: "Ring-shaped prop for portals or markers.",
    color: "#a78bfa",
  },
  {
    kind: "cone",
    label: "Cone",
    description: "Directional marker or placeholder prop.",
    color: "#22c55e",
  },
  {
    kind: "link",
    label: "Link Portal",
    description: "Invisible trigger zone that opens a URL when a player enters it.",
    color: "#06b6d4",
  },
];

export function getAssetDefinition(kind: RoomAssetKind) {
  return ROOM_ASSET_CATALOG.find((asset) => asset.kind === kind);
}
