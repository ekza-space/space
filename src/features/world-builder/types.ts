import type { Vector3Tuple } from "../../world/types";

export type RoomEnvironmentId = "cosmic-grass" | "empty-space" | "studio-grid";

export type RoomAssetKind = "sphere" | "cube" | "torus" | "cone" | "link" | "model";

export type RoomTransformMode = "translate" | "rotate" | "scale";

export type RoomAssetDefinition = {
  kind: RoomAssetKind;
  label: string;
  description: string;
  color: string;
};

export type RoomAssetInstance = {
  id: string;
  kind: RoomAssetKind;
  label: string;
  position: Vector3Tuple;
  rotation: Vector3Tuple;
  scale: Vector3Tuple;
  color: string;
  linkUrl?: string;
  openInNewTab?: boolean;
  /** Remote model URL (`https://` or `ipfs://`). Inline `data:` is not accepted by the server. */
  modelDataUrl?: string;
  modelFileName?: string;
};

export type RoomProgramState = {
  version: 1;
  environmentId: RoomEnvironmentId;
  objects: RoomAssetInstance[];
  updatedAt: number;
};
