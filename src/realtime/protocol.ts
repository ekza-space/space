import type { Socket } from "socket.io-client";
import type { RoomProgramState } from "../features/world-builder/types";
import type { RemoteClients, Vector3Tuple } from "../world/types";

export const REALTIME_EVENTS = {
  existingClients: "existing clients",
  newUser: "new user",
  deleteClient: "delete",
  move: "move",
  setUserData: "set user data",
  chatMessage: "chat message",
  joinSpace: "join-space",
  leaveSpace: "leave-space",
  requestRoomProgram: "request room program",
  roomProgramUpdate: "room program update",
  roomProgramState: "room program state",
} as const;

export type RealtimeUserData = {
  nickname: string;
  avatar: string;
};

export type MovePayload = {
  id: string;
  position: Vector3Tuple;
  rotation: number;
  seq?: number;
  sentAt?: number;
};

export type MoveServerPayload = MovePayload &
  Partial<RealtimeUserData> & {
    clientSeq?: number;
    serverSeq?: number;
    serverTime?: number;
  };

export type NewUserPayload = {
  id: string;
  userData?: Partial<RealtimeUserData>;
};

export type ChatMessagePayload = {
  id?: string;
  socketId?: string;
  socket_id?: string;
  from?: string;
  userId?: string;
  user_id?: string;
  senderId?: string;
  clientId?: string;
  sid?: string;
  nickname?: string;
  username?: string;
  name?: string;
  message?: string;
  text?: string;
  body?: string;
  msg?: string;
  user?: { id?: string; name?: string };
  author?: { id?: string };
  sender?: { id?: string };
};

export type ChatMessageInput = ChatMessagePayload | string;

export type RoomProgramRequestPayload = {
  roomId: string;
  fallbackState?: RoomProgramState;
};

export type RoomProgramSyncPayload = {
  roomId: string;
  state: RoomProgramState;
  sourceClientId?: string | null;
  serverRevision?: number;
  serverTime?: number;
};

export type ServerToClientEvents = {
  [REALTIME_EVENTS.existingClients]: (clients: RemoteClients) => void;
  [REALTIME_EVENTS.newUser]: (payload: NewUserPayload) => void;
  [REALTIME_EVENTS.deleteClient]: (id: string) => void;
  [REALTIME_EVENTS.move]: (payload: MoveServerPayload) => void;
  [REALTIME_EVENTS.chatMessage]: (...args: unknown[]) => void;
  [REALTIME_EVENTS.roomProgramState]: (
    payload: RoomProgramSyncPayload
  ) => void;
};

export type ClientToServerEvents = {
  [REALTIME_EVENTS.setUserData]: (payload: RealtimeUserData) => void;
  [REALTIME_EVENTS.move]: (payload: MovePayload) => void;
  [REALTIME_EVENTS.chatMessage]: (payload: {
    message: string;
    nickname: string;
  }) => void;
  [REALTIME_EVENTS.joinSpace]: (spaceId: string) => void;
  [REALTIME_EVENTS.leaveSpace]: (spaceId: string) => void;
  [REALTIME_EVENTS.requestRoomProgram]: (
    payload: RoomProgramRequestPayload
  ) => void;
  [REALTIME_EVENTS.roomProgramUpdate]: (
    payload: RoomProgramSyncPayload
  ) => void;
};

export type RealtimeSocket = Socket<ServerToClientEvents, ClientToServerEvents>;
