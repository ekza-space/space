import type {PianoKeys,PianoStage} from "../world/types";
import type { Action as FriendAction, Reply as FriendReply } from "../features/friends/session";
import type { HomeAction } from "../features/my-space/model";
import type { PlanetAction, PlanetResponse } from "../features/planets/model";
import type { Socket } from "socket.io-client";
import type { RoomProgramState } from "../features/world-builder/types";
import type { RemoteClients, Vector3Tuple } from "../world/types";

export const REALTIME_EVENTS = {
  existingClients: "existing clients",
  newUser: "new user",
  deleteClient: "delete",
  presenceSuperseded: "presence superseded",
  presenceReady: "presence ready",
  move: "move",
  setUserData: "set user data",
  profileDeferred: "profile deferred",
  chatMessage: "chat message",
  guideUnavailable: "guide unavailable",
  guideReceived: "guide received",
  pianoStage:"piano stage",
  pianoWatch:"piano watch",
  pianoKeys:"piano keys",
  mathStudy: "math study",
  joinSpace: "join-space",
  leaveSpace: "leave-space",
  requestRoomProgram: "request room program",
  roomProgramUpdate: "room program update",
  roomProgramState: "room program state",
  friendsRequest: "friends request",
  friendsChanged: "friends changed",
  gameDeclined: "game declined",
  homeRequest: "home request",
  homeChanged: "home changed",
  planetRequest: "planet request",
  planetChanged: "planet changed",
  sandboxSync: "sandbox sync",
  sandboxEdit: "sandbox edit",
  sandboxBlock: "sandbox block",
  authNonce: "auth nonce",
  auth: "auth",
  authResult: "auth result",
  roomAccess: "room access",
  roomError: "room error",
} as const;

export type SandboxSnapshot = { version: 1; revision: number; cells: Record<string, number> };
export type SandboxPatch = { revision: number; id: number; value: number };
export type SandboxEdit = { id: number; from: number; value: number };
export type SandboxFailure = { error: "wrong_room" | "rate_limited" | "invalid_cell" | "full" | "storage" | "conflict" };

export type PublicRealtimeUserData = {
  nickname: string;
  avatar: string;
  avatarHeightScale?: number;
};

export type SetUserDataPayload = PublicRealtimeUserData & {
  /** Private presence token reused when a tab reconnects. */
  presenceToken?: string;
};

export type JoinSpacePayload =
  | string
  | { roomId: string; presenceToken?: string; claimId?: number; compactMoves?: boolean };

export type LeaveSpacePayload =
  | string
  | { roomId: string; claimId?: number };

export type MovePayload = {
  sprint?: boolean;
  position: Vector3Tuple;
  rotation: number;
  seq?: number;
  sentAt?: number;
};

export type MoveServerPayload = MovePayload &
  Partial<PublicRealtimeUserData> & {
    id: string;
    clientSeq?: number;
    serverSeq?: number;
    serverTime?: number;
  };

export type NewUserPayload = {
  id: string;
  userData?: Partial<PublicRealtimeUserData> & { piano?:PianoStage|null; study?: import("../world/types").StudyBoard | null; wallet?: string; position?: Vector3Tuple; rotation?: number };
};

export type PresenceSupersededPayload = {
  roomId: string;
};

export type PresenceReadyPayload = {
  roomId: string;
  claimId?: number;
};

export type ChatReceipt =
  | { ok: true; messageId: string }
  | { ok: false; error: "rate_limited" | "wrong_room" | "invalid_message" | "unconfirmed" };

/** Earlier servers sent only the sender ID and message content. */
export type ChatMessagePayload = {
  replyTo?: string;
  guideReceipt?: boolean;
  action?: string;
  messageId?: string;
  roomId?: string;
  id: string;
  nickname: string;
  message: string;
  wallet?: string;
};

export type AuthNoncePayload = {
  nonce: string;
  /** Exact bytes to sign with `signMessage`. */
  message: string;
};

export type AuthPayload = {
  pubkey: string;
  signature: string;
};

export type AuthResultPayload = {
  ok: boolean;
  wallet?: string;
  error?: "rate_limited" | "bad_payload" | "invalid_signature";
};

export type RoomAccessPayload = {
  roomId: string;
  canEdit: boolean;
  holder?: string;
  isOpen: boolean;
  minted: boolean;
};

export type RoomErrorCode =
  | "invalid_room"
  | "chain_unavailable"
  | "auth_required"
  | "forbidden"
  | "stale_revision"
  | "invalid_state"
  | "rate_limited"
  | "storage_failed";

export type RoomErrorPayload = {
  roomId: string;
  code: RoomErrorCode;
  detail?: string;
  /** Present only for a failed `join-space` claim. */
  claimId?: number;
};

export type RoomProgramRequestPayload = {
  roomId: string;
};

export type RoomProgramUpdatePayload = {
  /** Highest room schema the editor understands. Absent on v1 clients. */
  writerVersion?: 2 | 3;
  roomId: string;
  state: RoomProgramState;
  /** Revision this update is based on (optimistic concurrency). */
  serverRevision: number;
};

export type RoomProgramSyncPayload = {
  maxWriterVersion?: number;
  roomId: string;
  state: RoomProgramState;
  serverRevision: number;
  serverTime?: number;
  sourceClientId?: string | null;
  /** Present when the server refused an update and is sending the current state. */
  rejected?: RoomErrorCode;
};

export type ServerToClientEvents = {
  "life frame": (payload: import("../features/life/shared").Frame) => void;
  [REALTIME_EVENTS.profileDeferred]: (retryAfterMs: number) => void;
  [REALTIME_EVENTS.gameDeclined]: (invitation: string) => void;
  [REALTIME_EVENTS.friendsChanged]: (changed: boolean) => void;
  [REALTIME_EVENTS.homeChanged]: (invite: string) => void;
  [REALTIME_EVENTS.planetChanged]: (id: number) => void;
  [REALTIME_EVENTS.sandboxBlock]: (block: SandboxPatch) => void;
  [REALTIME_EVENTS.existingClients]: (clients: RemoteClients) => void;
  [REALTIME_EVENTS.pianoKeys]:(payload:PianoKeys&{id:string})=>void;
  [REALTIME_EVENTS.newUser]: (payload: NewUserPayload) => void;
  [REALTIME_EVENTS.deleteClient]: (id: string) => void;
  [REALTIME_EVENTS.presenceSuperseded]: (payload: PresenceSupersededPayload) => void;
  [REALTIME_EVENTS.presenceReady]: (payload: PresenceReadyPayload) => void;
  [REALTIME_EVENTS.move]: (payload: MoveServerPayload) => void;
  [REALTIME_EVENTS.guideUnavailable]: (payload: { roomId: string; replyTo: string }) => void;
  [REALTIME_EVENTS.chatMessage]: (payload: ChatMessagePayload) => void;
  [REALTIME_EVENTS.roomProgramState]: (payload: RoomProgramSyncPayload) => void;
  [REALTIME_EVENTS.authNonce]: (payload: AuthNoncePayload) => void;
  [REALTIME_EVENTS.authResult]: (payload: AuthResultPayload) => void;
  [REALTIME_EVENTS.roomAccess]: (payload: RoomAccessPayload) => void;
  [REALTIME_EVENTS.roomError]: (payload: RoomErrorPayload) => void;
};

export type ClientToServerEvents = {
  [REALTIME_EVENTS.guideReceived]: (payload: { reply_id: string }) => void;
  "life place": (payload: import("../features/life/shared").Placement) => void;
  "room asset": (chunk: { roomId: string; offset: number; total: number; data: string },
    ack: (response: { ok?: boolean; hash?: string; error?: string }) => void) => void;
  [REALTIME_EVENTS.friendsRequest]: (payload: FriendAction & { accountId: string }, ack: (reply: FriendReply) => void) => void;
  [REALTIME_EVENTS.homeRequest]: (payload: HomeAction, ack: (reply: PlanetResponse | { invite: string }) => void) => void;
  [REALTIME_EVENTS.planetRequest]: (payload: { key: string; action: PlanetAction }, ack: (reply: PlanetResponse) => void) => void;
  [REALTIME_EVENTS.sandboxSync]: (ack: (reply: SandboxSnapshot | SandboxFailure) => void) => void;
  [REALTIME_EVENTS.sandboxEdit]: (edit: SandboxEdit, ack: (reply: SandboxPatch | SandboxFailure) => void) => void;
  [REALTIME_EVENTS.pianoStage]:(payload:{seq:number;stage:PianoStage|null})=>void;
  [REALTIME_EVENTS.pianoWatch]:(payload:{seq:number;ids:string[]})=>void;
  [REALTIME_EVENTS.pianoKeys]:(payload:PianoKeys)=>void;
  [REALTIME_EVENTS.mathStudy]: (payload: { study: import("../world/types").StudyBoard | null }) => void;
  [REALTIME_EVENTS.setUserData]: (payload: SetUserDataPayload) => void;
  [REALTIME_EVENTS.move]: (payload: MovePayload) => void;
  [REALTIME_EVENTS.chatMessage]: (
    payload: { message: string; nickname: string; roomId?: string; guide?: { ticket: string; lang: string } },
    acknowledge: (result: ChatReceipt) => void
  ) => void;
  [REALTIME_EVENTS.joinSpace]: (payload: JoinSpacePayload) => void;
  [REALTIME_EVENTS.leaveSpace]: (payload: LeaveSpacePayload) => void;
  [REALTIME_EVENTS.requestRoomProgram]: (payload: RoomProgramRequestPayload) => void;
  [REALTIME_EVENTS.roomProgramUpdate]: (payload: RoomProgramUpdatePayload) => void;
  [REALTIME_EVENTS.auth]: (payload: AuthPayload) => void;
};

export type RealtimeSocket = Socket<ServerToClientEvents, ClientToServerEvents>;
