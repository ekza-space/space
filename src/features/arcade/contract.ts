// Game modules own one round. Only the host knows about React, WebGL,
// browser input, storage and the URL. Time is active play time in seconds.
export type Cell = { x: number; z: number };
export type Direction = "up" | "down" | "left" | "right";
export type Input = Direction | "action" | Cell;
export type Point = Cell & { y?: number };
export type Prop =
  | "star"
  | "rock"
  | "box"
  | "seal"
  | "crystal"
  | "flower"
  | "parcel"
  | "flag"
  | "fly"
  | "crab"
  | "cone"
  | "fence"
  | "tree"
  | "cactus"
  | "planet"
  | "coral"
  | "pylon";
export type Piece = {
  key: string;
  model: Prop;
  at: Point | ((time: number) => Point);
  color: string;
  scale?: number;
  mirror?: boolean;
};
export type Tile = { color?: string; inset?: string; hidden?: boolean; depth?: number };
export type Status = {
  instruction: string;
  counter: string;
  outcome?: "won" | "lost";
  // A smaller value is always better. Only victories set a record.
  record?: number;
};
export type Scene = {
  player: Point | ((time: number) => Point);
  tiles: Tile[];
  pieces: Piece[];
};
export type Round = {
  width: number;
  depth: number;
  scenery: [Prop, string, Prop, string];
  controls: "grid" | "lanes" | "pads";
  action?: string;
  input: (input: Input, time: number) => void;
  // Return true only for a discrete change. Motion between events is
  // sampled by the renderer without React updates on every frame.
  tick?: (time: number) => boolean;
  status: (time: number) => Status;
  scene: () => Scene;
};
export type Game = {
  name: string;
  description: string;
  accent: string;
  background: string;
  icon: string;
  unit: "moves" | "s" | "misses" | "hits";
  load: () => Promise<{ create: () => Round }>;
};
