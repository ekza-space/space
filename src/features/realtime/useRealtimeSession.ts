import { useCallback, useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import { useWallet } from "@solana/wallet-adapter-react";
import bs58 from "bs58";
import { getSocketUrl } from "../../config/appConfig";
import {
  REALTIME_EVENTS,
  type AuthNoncePayload,
  type AuthResultPayload,
  type MoveServerPayload,
  type NewUserPayload,
  type RealtimeSocket,
  type RoomAccessPayload,
  type RoomErrorPayload,
} from "../../realtime/protocol";
import type { RemoteClients, Vector3Tuple } from "../../world/types";

type RealtimeSessionOptions = {
  nickname: string;
  avatar: string;
  avatarHeightScale?: number;
  spaceId?: string;
};

export type RealtimeAuthState =
  | { status: "idle" }
  | { status: "signing" }
  | { status: "authenticated"; wallet: string }
  | { status: "rejected"; reason: string }
  | { status: "unavailable" };

const serverURL = getSocketUrl();

const toVector3Tuple = (position: unknown): Vector3Tuple | undefined => {
  if (!Array.isArray(position) || position.length < 3) return undefined;
  const [x, y, z] = position.map(Number);
  if (![x, y, z].every(Number.isFinite)) return undefined;
  return [x, y, z];
};

/**
 * Socket session + wallet authentication.
 *
 * Auth flow: server sends `auth nonce { message }` on connect; when a wallet
 * with `signMessage` is connected we sign it and emit `auth`. The server
 * answers with `auth result` and, once in a room, `room access` which is the
 * authoritative "may this user edit" flag.
 */
export function useRealtimeSession({
  nickname,
  avatar,
  avatarHeightScale,
  spaceId,
}: RealtimeSessionOptions) {
  const { publicKey, signMessage, connected } = useWallet();
  const [socketClient, setSocketClient] = useState<RealtimeSocket | null>(null);
  const [clients, setClients] = useState<RemoteClients>({});
  const [authState, setAuthState] = useState<RealtimeAuthState>({ status: "idle" });
  const [roomAccess, setRoomAccess] = useState<RoomAccessPayload | null>(null);
  const [lastRoomError, setLastRoomError] = useState<RoomErrorPayload | null>(null);
  const lastMoveServerSeqRef = useRef<Record<string, number>>({});
  const pendingNonceRef = useRef<AuthNoncePayload | null>(null);
  const signingRef = useRef(false);

  useEffect(() => {
    // The server emits its one-shot auth nonce immediately after connect. Keep
    // auto-connect off until the nonce listener below is installed, otherwise
    // a fast local connection can race React's next effect and lose the nonce.
    const socketConnection = (
      serverURL
        ? io(serverURL, { autoConnect: false })
        : io({ autoConnect: false })
    ) as RealtimeSocket;
    setSocketClient(socketConnection);

    return () => {
      socketConnection.disconnect();
    };
  }, []);

  // Sign the current nonce with the connected wallet and send it.
  const authenticate = useCallback(async () => {
    const socket = socketClient;
    const nonce = pendingNonceRef.current;
    if (!socket?.connected || !nonce) {
      setAuthState({ status: "unavailable" });
      socket?.connect();
      return;
    }
    if (!connected || !publicKey || !signMessage) {
      setAuthState({ status: "unavailable" });
      return;
    }
    if (signingRef.current) return;
    signingRef.current = true;
    setAuthState({ status: "signing" });
    try {
      const signature = await signMessage(new TextEncoder().encode(nonce.message));
      socket.emit(REALTIME_EVENTS.auth, {
        pubkey: publicKey.toBase58(),
        signature: bs58.encode(signature),
      });
    } catch (error) {
      const reason = error instanceof Error ? error.message : "Signature rejected";
      setAuthState({ status: "rejected", reason });
    } finally {
      signingRef.current = false;
    }
  }, [connected, publicKey, signMessage, socketClient]);

  useEffect(() => {
    if (!socketClient) return;

    const handleNonce = (payload: AuthNoncePayload) => {
      pendingNonceRef.current = payload;
      setAuthState({ status: "idle" });
      setRoomAccess(null);
    };
    const handleAuthResult = (payload: AuthResultPayload) => {
      if (payload.ok && payload.wallet) {
        setAuthState({ status: "authenticated", wallet: payload.wallet });
      } else {
        setAuthState({ status: "rejected", reason: payload.error ?? "auth failed" });
      }
    };
    const handleRoomAccess = (payload: RoomAccessPayload) => {
      setRoomAccess(payload);
    };
    const handleRoomError = (payload: RoomErrorPayload) => {
      setLastRoomError(payload);
      console.warn("[realtime] room error", payload);
    };
    const handleConnectError = (error: Error) => {
      pendingNonceRef.current = null;
      setRoomAccess(null);
      setAuthState({ status: "unavailable" });
      console.warn("[realtime] connection unavailable", error.message);
    };
    const handleDisconnect = () => {
      pendingNonceRef.current = null;
      setRoomAccess(null);
      setAuthState({ status: "unavailable" });
    };

    socketClient.on(REALTIME_EVENTS.authNonce, handleNonce);
    socketClient.on(REALTIME_EVENTS.authResult, handleAuthResult);
    socketClient.on(REALTIME_EVENTS.roomAccess, handleRoomAccess);
    socketClient.on(REALTIME_EVENTS.roomError, handleRoomError);
    socketClient.on("connect_error", handleConnectError);
    socketClient.on("disconnect", handleDisconnect);
    socketClient.connect();
    return () => {
      socketClient.off(REALTIME_EVENTS.authNonce, handleNonce);
      socketClient.off(REALTIME_EVENTS.authResult, handleAuthResult);
      socketClient.off(REALTIME_EVENTS.roomAccess, handleRoomAccess);
      socketClient.off(REALTIME_EVENTS.roomError, handleRoomError);
      socketClient.off("connect_error", handleConnectError);
      socketClient.off("disconnect", handleDisconnect);
    };
  }, [socketClient]);

  // Auto-authenticate once a wallet is connected and a nonce is pending.
  useEffect(() => {
    if (!connected || !publicKey) {
      if (authState.status === "authenticated") setAuthState({ status: "idle" });
      return;
    }
    if (authState.status !== "idle") return;
    if (!pendingNonceRef.current) return;
    void authenticate();
  }, [authState.status, authenticate, connected, publicKey]);

  useEffect(() => {
    if (!socketClient) return;
    if (!nickname && !avatar) return;

    socketClient.emit(REALTIME_EVENTS.setUserData, {
      nickname: nickname || "Unknown",
      avatar,
      avatarHeightScale,
    });
  }, [avatar, avatarHeightScale, nickname, socketClient]);

  useEffect(() => {
    if (!socketClient || !spaceId) return;

    setRoomAccess(null);
    setLastRoomError(null);
    socketClient.emit(REALTIME_EVENTS.joinSpace, spaceId);

    return () => {
      socketClient.emit(REALTIME_EVENTS.leaveSpace, spaceId);
      setClients({});
    };
  }, [socketClient, spaceId]);

  useEffect(() => {
    if (!socketClient) return;

    const handleExistingClients = (existingClients: RemoteClients) => {
      lastMoveServerSeqRef.current = {};
      setClients(existingClients);
    };

    const handleNewUser = ({ id, userData }: NewUserPayload) => {
      if (socketClient.id === id) return;
      setClients((prev) => ({
        ...prev,
        [id]: {
          ...(prev[id] ?? {}),
          ...userData,
        },
      }));
    };

    const handleDelete = (id: string) => {
      setClients((prev) => {
        const updated = { ...prev };
        delete updated[id];
        return updated;
      });
    };

    const handleMove = ({
      id,
      position,
      rotation,
      avatar,
      avatarHeightScale,
      nickname,
      serverSeq,
    }: MoveServerPayload) => {
      if (!id) return;
      const nextPosition = toVector3Tuple(position);
      if (!nextPosition) return;
      if (typeof serverSeq === "number") {
        const previousSeq = lastMoveServerSeqRef.current[id] ?? 0;
        if (serverSeq <= previousSeq) return;
        lastMoveServerSeqRef.current[id] = serverSeq;
      }

      setClients((prev) => ({
        ...prev,
        [id]: {
          ...(prev[id] ?? {}),
          position: nextPosition,
          rotation,
          avatar,
          avatarHeightScale,
          nickname,
        },
      }));
    };

    socketClient.on(REALTIME_EVENTS.existingClients, handleExistingClients);
    socketClient.on(REALTIME_EVENTS.newUser, handleNewUser);
    socketClient.on(REALTIME_EVENTS.deleteClient, handleDelete);
    socketClient.on(REALTIME_EVENTS.move, handleMove);

    return () => {
      socketClient.off(REALTIME_EVENTS.existingClients, handleExistingClients);
      socketClient.off(REALTIME_EVENTS.newUser, handleNewUser);
      socketClient.off(REALTIME_EVENTS.deleteClient, handleDelete);
      socketClient.off(REALTIME_EVENTS.move, handleMove);
    };
  }, [socketClient]);

  const canEdit = Boolean(
    roomAccess && roomAccess.roomId === spaceId && roomAccess.canEdit === true
  );

  return {
    clients,
    socketClient,
    localClientId: socketClient?.id,
    authState,
    authenticate,
    roomAccess,
    canEdit,
    lastRoomError,
    clearRoomError: () => setLastRoomError(null),
  };
}
