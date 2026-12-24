import type { Vector3Tuple } from "../../world/types";

export type RoomEnvironmentId = "cosmic-grass" | "empty-space" | "studio-grid";

export type RoomAssetKind = "sphere" | "cube" | "torus" | "cone" | "link" | "model" | "experience";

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
  /** Only v3 cubes opt into physics. Missing means decorative. */
  physics?: "solid" | "spawn";
  linkUrl?: string;
  openInNewTab?: boolean;
  /** Pinned `ekza:prop:` ID or remote model URL (`https://` or `ipfs://`). Inline `data:` is not accepted by the server. */
  modelDataUrl?: string;
  modelFileName?: string;
  /** Exact immutable catalogue release. An executable URL is never stored in a room. */
  releaseId?: string;
  /** For an independently hosted, sandboxed community release. */
  manifestUrl?: string;
};

export type RoomProgramState = {
  version: 1 | 2 | 3;
  environmentId: RoomEnvironmentId;
  objects: RoomAssetInstance[];
  updatedAt: number;
};
