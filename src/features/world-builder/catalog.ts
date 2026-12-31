import { tr } from "../../i18n";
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
    label: tr("Cosmic Grass"),
    description: tr("Current demo world: cosmic dust, grass field, physics floor."),
  },
  {
    id: "empty-space",
    label: tr("Empty Space"),
    description: tr("Clean black room for object layout tests."),
  },
  {
    id: "studio-grid",
    label: tr("Studio Grid"),
    description: tr("Simple editor-like floor for arranging assets."),
  },
];

export const ROOM_ASSET_CATALOG: RoomAssetDefinition[] = [
  {
    kind: "sphere",
    label: tr("Sphere"),
    description: tr("Simple reference orb."),
    color: "#38bdf8",
  },
  {
    kind: "cube",
    label: tr("Cube"),
    description: tr("Blockout primitive for world prototyping."),
    color: "#f97316",
  },
  {
    kind: "torus",
    label: tr("Torus"),
    description: tr("Ring-shaped prop for portals or markers."),
    color: "#a78bfa",
  },
  {
    kind: "cone",
    label: tr("Cone"),
    description: tr("Directional marker or placeholder prop."),
    color: "#22c55e",
  },
  {
    kind: "link",
    label: tr("Link Portal"),
    description: tr("Invisible trigger zone that opens a URL when a player enters it."),
    color: "#06b6d4",
  },
];

export function getAssetDefinition(kind: RoomAssetKind) {
  return ROOM_ASSET_CATALOG.find((asset) => asset.kind === kind);
}
