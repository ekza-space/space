export type Vector3Tuple = [number, number, number];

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

export type RemoteClient = {
  id?: string;
  position?: Vector3Tuple;
  rotation?: number;
  avatar?: string;
  nickname?: string;
};

export type RemoteClients = Record<string, RemoteClient>;
