import type { Vector3Tuple } from "../engine/types";

export type { Vector3Tuple } from "../engine/types";

export type SceneId = "space" | "cosmos" | "cube";

export type RouteContext =
  | { type: "space"; id?: string }
  | { type: "cosmos"; id?: string }
  | { type: "cube"; id?: string }
  | { type: "default" };

export type SceneConfig = {
  background: string;
};

export type SelectedSlot = {
  globalId: number;
};

export type ChatBubbleState = {
  message: string;
  expiresAt: number;
};

export type RemoteMotion = { position: Vector3Tuple; rotation: number; sprint?: boolean };

export type PianoStage = {title:string; hand:"free"|"left"|"right"|"both";demo:boolean};
export type PianoKeys = {seq:number;keys:[number,number,number][]};
export type StudyBoard = {module:number;x10:number;quiz:boolean;volume:boolean};

export type RemoteClient = {
  piano?: PianoStage | null;
  study?: StudyBoard | null;
  motion?: RemoteMotion;
  id?: string;
  position?: Vector3Tuple;
  rotation?: number;
  avatar?: string;
  avatarHeightScale?: number;
  nickname?: string;
};

export type RemoteClients = Record<string, RemoteClient>;
