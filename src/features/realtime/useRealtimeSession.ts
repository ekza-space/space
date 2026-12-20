import { useCallback, useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { attachEkzaSocket } from "../ekza/store";
import { useWallet } from "@solana/wallet-adapter-react";
import bs58 from "bs58";
import { getSocketUrl } from "../../config/appConfig";
import {
  REALTIME_EVENTS,
  type AuthNoncePayload,
  type AuthResultPayload,
  type MoveServerPayload,
  type NewUserPayload,
  type PresenceReadyPayload,
  type PresenceSupersededPayload,
  type RealtimeSocket,
  type RoomAccessPayload,
  type RoomErrorPayload,
} from "../../realtime/protocol";
import type { RemoteClients, Vector3Tuple } from "../../world/types";
import {
  BROWSER_PRESENCE_STORAGE_KEY,
  getOrCreateBrowserPresenceToken,
  withoutOwnSocket,
} from "./presence";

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
  const [localClientId, setLocalClientId] = useState<string | undefined>(undefined);
  const [presenceActive, setPresenceActive] = useState(false);
  const [presenceEpoch, setPresenceEpoch] = useState(0);
  const [browserPresenceToken, setBrowserPresenceToken] = useState(
    getOrCreateBrowserPresenceToken
  );
  const presenceToken = browserPresenceToken;
  const [authState, setAuthState] = useState<RealtimeAuthState>({ status: "idle" });
  const [roomAccess, setRoomAccess] = useState<RoomAccessPayload | null>(null);
  const [lastRoomError, setLastRoomError] = useState<RoomErrorPayload | null>(null);
  const walletAddress = connected && publicKey ? publicKey.toBase58() : null;
  const lastMoveServerSeqRef = useRef<Record<string, number>>({});
  const pendingNonceRef = useRef<AuthNoncePayload | null>(null);
  const signingRef = useRef(false);
  const authAttemptRef = useRef(0);
  const authRequestWalletRef = useRef<string | null>(null);
  const authenticatedWalletRef = useRef<string | null>(null);
  const currentWalletRef = useRef<string | null>(walletAddress);
  const previousWalletRef = useRef<string | null>(walletAddress);
  const joinedSpaceRef = useRef<string | undefined>(undefined);
  const claimCounterRef = useRef(0);
  const pendingClaimRef = useRef<{ roomId: string; claimId: number } | null>(null);
  const pendingSnapshotRef = useRef<RemoteClients | null>(null);
  const pendingReadyRef = useRef<PresenceReadyPayload | null>(null);
  const presenceActiveRef = useRef(false);
  const currentSessionRef = useRef({
    nickname,
    avatar,
    avatarHeightScale,
    presenceToken,
    spaceId,
  });
  currentSessionRef.current = {
    nickname,
    avatar,
    avatarHeightScale,
    presenceToken,
    spaceId,
  };
  currentWalletRef.current = walletAddress;

  const setPresenceStatus = useCallback((active: boolean) => {
    presenceActiveRef.current = active;
    setPresenceActive(active);
  }, []);

  const invalidateAuthAttempt = useCallback(() => {
    authAttemptRef.current += 1;
    signingRef.current = false;
    authRequestWalletRef.current = null;
  }, []);

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key !== BROWSER_PRESENCE_STORAGE_KEY) return;
      // Read the final stored value instead of trusting an intermediate event;
      // this converges tabs that generated their very first token concurrently.
      setBrowserPresenceToken(getOrCreateBrowserPresenceToken());
    };
    window.addEventListener("storage", handleStorage);
    setBrowserPresenceToken(getOrCreateBrowserPresenceToken());
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  useEffect(() => {
    // The server emits its one-shot auth nonce immediately after connect. Keep
    // auto-connect off until the nonce listener below is installed, otherwise
    // a fast local connection can race React's next effect and lose the nonce.
    const socketConnection = (
      serverURL
        ? io(serverURL, {
            autoConnect: false,
            // Connect directly on mobile networks where the polling endpoint
            // rejects cross-origin requests. Keep polling for WebSocket-blocking proxies.
            transports: ["websocket", "polling"],
            tryAllTransports: true,
          })
        : io({ autoConnect: false })
    ) as RealtimeSocket;
    const detachEkza = attachEkzaSocket(socketConnection as unknown as Socket, serverURL);
    setSocketClient(socketConnection);

    return () => {
      detachEkza();
      socketConnection.disconnect();
    };
  }, []);

  const beginRoomClaim = useCallback(
    (roomId: string) => {
      const socket = socketClient;
      if (!socket?.connected || joinedSpaceRef.current === roomId) return;

      const claimId = claimCounterRef.current + 1;
      claimCounterRef.current = claimId;
      joinedSpaceRef.current = roomId;
      pendingClaimRef.current = { roomId, claimId };
      pendingSnapshotRef.current = null;
      pendingReadyRef.current = null;
      lastMoveServerSeqRef.current = {};
      setRoomAccess(null);
      setClients({});
      setPresenceStatus(false);
      socket.emit(REALTIME_EVENTS.joinSpace, {
        roomId,
        presenceToken: currentSessionRef.current.presenceToken,
        claimId,
      });
    },
    [setPresenceStatus, socketClient]
  );

  const cancelRoomClaim = useCallback(
    (roomId: string) => {
      // A stale React effect cleanup must never invalidate a newer claim for
      // another route that focus/visibility handling already started.
      if (
        joinedSpaceRef.current !== roomId &&
        pendingClaimRef.current?.roomId !== roomId
      ) {
        return;
      }
      const claimId = claimCounterRef.current + 1;
      claimCounterRef.current = claimId;
      pendingClaimRef.current = null;
      pendingSnapshotRef.current = null;
      pendingReadyRef.current = null;
      lastMoveServerSeqRef.current = {};
      if (joinedSpaceRef.current === roomId) joinedSpaceRef.current = undefined;
      setClients({});
      setPresenceStatus(false);
      if (socketClient?.connected) {
        socketClient.emit(REALTIME_EVENTS.leaveSpace, { roomId, claimId });
      }
    },
    [setPresenceStatus, socketClient]
  );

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
    if (signingRef.current || authRequestWalletRef.current) return;
    const attempt = authAttemptRef.current + 1;
    authAttemptRef.current = attempt;
    const socketId = socket.id;
    const nonceId = nonce.nonce;
    const requestedWallet = publicKey.toBase58();
    signingRef.current = true;
    setAuthState({ status: "signing" });
    try {
      const signature = await signMessage(new TextEncoder().encode(nonce.message));
      if (
        authAttemptRef.current !== attempt ||
        !socket.connected ||
        socket.id !== socketId ||
        pendingNonceRef.current?.nonce !== nonceId ||
        currentWalletRef.current !== requestedWallet
      ) {
        return;
      }
      authRequestWalletRef.current = requestedWallet;
      socket.emit(REALTIME_EVENTS.auth, {
        pubkey: requestedWallet,
        signature: bs58.encode(signature),
      });
    } catch (error) {
      if (authAttemptRef.current !== attempt) return;
      const reason = error instanceof Error ? error.message : "Signature rejected";
      setAuthState({ status: "rejected", reason });
    } finally {
      if (authAttemptRef.current === attempt) {
        signingRef.current = false;
      }
    }
  }, [connected, publicKey, signMessage, socketClient]);

  useEffect(() => {
    if (!socketClient) return;
    let reclaimTimer: number | undefined;

    const emitCurrentUserData = () => {
      const current = currentSessionRef.current;
      if (!current.nickname && !current.avatar) return;
      socketClient.emit(REALTIME_EVENTS.setUserData, {
        nickname: current.nickname || "Unknown",
        avatar: current.avatar,
        avatarHeightScale: current.avatarHeightScale,
        presenceToken: current.presenceToken,
      });
    };

    const handleConnect = () => {
      const current = currentSessionRef.current;
      joinedSpaceRef.current = undefined;
      pendingClaimRef.current = null;
      pendingSnapshotRef.current = null;
      pendingReadyRef.current = null;
      lastMoveServerSeqRef.current = {};
      setClients({});
      setPresenceStatus(false);
      setLocalClientId(socketClient.id);

      emitCurrentUserData();
      if (current.spaceId) {
        beginRoomClaim(current.spaceId);
      }
    };

    const handleNonce = (payload: AuthNoncePayload) => {
      pendingNonceRef.current = payload;
      authenticatedWalletRef.current = null;
      authRequestWalletRef.current = null;
      setAuthState({ status: "idle" });
      setRoomAccess(null);
    };
    const handleAuthResult = (payload: AuthResultPayload) => {
      const requestedWallet = authRequestWalletRef.current;
      authRequestWalletRef.current = null;
      if (
        payload.ok &&
        payload.wallet &&
        payload.wallet === requestedWallet &&
        payload.wallet === currentWalletRef.current
      ) {
        authenticatedWalletRef.current = payload.wallet;
        setAuthState({ status: "authenticated", wallet: payload.wallet });
      } else if (payload.ok) {
        // The wallet changed while the server was finishing authentication.
        // Reconnect to revoke that stale server-side identity and nonce.
        authenticatedWalletRef.current = null;
        setAuthState({ status: "idle" });
        if (socketClient.connected) {
          socketClient.disconnect();
          socketClient.connect();
        }
      } else {
        authenticatedWalletRef.current = null;
        setAuthState({ status: "rejected", reason: payload.error ?? "auth failed" });
      }
    };
    const handleRoomAccess = (payload: RoomAccessPayload) => {
      if (payload.roomId !== currentSessionRef.current.spaceId) return;
      setRoomAccess(payload);
    };
    const handleRoomError = (payload: RoomErrorPayload) => {
      if (payload.roomId !== currentSessionRef.current.spaceId) return;
      const pendingClaim = pendingClaimRef.current;
      if (
        payload.claimId !== undefined &&
        (!pendingClaim || payload.claimId !== pendingClaim.claimId)
      ) {
        return;
      }
      setLastRoomError(payload);
      if (
        payload.claimId !== undefined &&
        pendingClaim?.roomId === payload.roomId &&
        pendingClaim.claimId === payload.claimId
      ) {
        pendingClaimRef.current = null;
        pendingSnapshotRef.current = null;
        pendingReadyRef.current = null;
        joinedSpaceRef.current = undefined;
        setClients({});
        setPresenceStatus(false);
      }
      console.warn("[realtime] room error", payload);
    };
    const handleConnectError = (error: Error) => {
      invalidateAuthAttempt();
      authenticatedWalletRef.current = null;
      pendingNonceRef.current = null;
      setRoomAccess(null);
      setAuthState({ status: "unavailable" });
      console.warn("[realtime] connection unavailable", error.message);
    };
    const handleDisconnect = () => {
      invalidateAuthAttempt();
      authenticatedWalletRef.current = null;
      pendingNonceRef.current = null;
      joinedSpaceRef.current = undefined;
      pendingClaimRef.current = null;
      pendingSnapshotRef.current = null;
      pendingReadyRef.current = null;
      lastMoveServerSeqRef.current = {};
      setClients({});
      setPresenceStatus(false);
      setLocalClientId(undefined);
      setRoomAccess(null);
      setAuthState({ status: "unavailable" });
    };
    const handlePresenceSuperseded = (payload: PresenceSupersededPayload) => {
      if (payload.roomId !== currentSessionRef.current.spaceId) return;
      joinedSpaceRef.current = undefined;
      pendingClaimRef.current = null;
      pendingSnapshotRef.current = null;
      pendingReadyRef.current = null;
      lastMoveServerSeqRef.current = {};
      setClients({});
      setPresenceStatus(false);
      setRoomAccess(null);

      // If a background tab raced the one the user is actively looking at,
      // immediately let the focused tab reclaim the single browser presence.
      if (document.visibilityState === "visible" && document.hasFocus()) {
        reclaimTimer = window.setTimeout(() => {
          const currentSpace = currentSessionRef.current.spaceId;
          if (currentSpace) beginRoomClaim(currentSpace);
        }, 0);
      }
    };
    const handleFocus = () => {
      const currentSpace = currentSessionRef.current.spaceId;
      if (currentSpace) beginRoomClaim(currentSpace);
    };
    const handleVisibility = () => {
      if (document.visibilityState === "visible") handleFocus();
    };

    socketClient.on("connect", handleConnect);
    socketClient.on(REALTIME_EVENTS.authNonce, handleNonce);
    socketClient.on(REALTIME_EVENTS.authResult, handleAuthResult);
    socketClient.on(REALTIME_EVENTS.roomAccess, handleRoomAccess);
    socketClient.on(REALTIME_EVENTS.roomError, handleRoomError);
    socketClient.on(REALTIME_EVENTS.presenceSuperseded, handlePresenceSuperseded);
    socketClient.on("connect_error", handleConnectError);
    socketClient.on("disconnect", handleDisconnect);
    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      if (reclaimTimer !== undefined) window.clearTimeout(reclaimTimer);
      socketClient.off("connect", handleConnect);
      socketClient.off(REALTIME_EVENTS.authNonce, handleNonce);
      socketClient.off(REALTIME_EVENTS.authResult, handleAuthResult);
      socketClient.off(REALTIME_EVENTS.roomAccess, handleRoomAccess);
      socketClient.off(REALTIME_EVENTS.roomError, handleRoomError);
      socketClient.off(REALTIME_EVENTS.presenceSuperseded, handlePresenceSuperseded);
      socketClient.off("connect_error", handleConnectError);
      socketClient.off("disconnect", handleDisconnect);
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [beginRoomClaim, invalidateAuthAttempt, setPresenceStatus, socketClient]);

  // A Socket.IO connection owns exactly one authenticated wallet identity.
  // If Phantom switches or disconnects, invalidate any pending signature and
  // reconnect only when the old identity had already reached the server.
  useEffect(() => {
    const previousWallet = previousWalletRef.current;
    if (previousWallet === walletAddress) return;
    previousWalletRef.current = walletAddress;

    const serverMayKnowOldWallet = Boolean(
      authRequestWalletRef.current || authenticatedWalletRef.current
    );
    invalidateAuthAttempt();
    authenticatedWalletRef.current = null;
    setRoomAccess(null);
    setAuthState({ status: "idle" });

    if (serverMayKnowOldWallet && socketClient?.connected) {
      socketClient.disconnect();
      socketClient.connect();
    }
  }, [invalidateAuthAttempt, socketClient, walletAddress]);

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
    if (!socketClient?.connected) return;
    if (!nickname && !avatar) return;

    const timer = window.setTimeout(() => {
      socketClient.emit(REALTIME_EVENTS.setUserData, {
        nickname: nickname || "Unknown",
        avatar,
        avatarHeightScale,
        presenceToken,
      });
    }, 120);
    return () => window.clearTimeout(timer);
  }, [avatar, avatarHeightScale, nickname, presenceToken, socketClient]);

  useEffect(() => {
    setRoomAccess(null);
    setLastRoomError(null);
    setClients({});
    setPresenceStatus(false);
    lastMoveServerSeqRef.current = {};

    if (!socketClient || !spaceId) return;
    if (socketClient.connected && joinedSpaceRef.current !== spaceId) {
      beginRoomClaim(spaceId);
    }

    return () => {
      cancelRoomClaim(spaceId);
    };
  }, [beginRoomClaim, cancelRoomClaim, setPresenceStatus, socketClient, spaceId]);

  useEffect(() => {
    if (!socketClient) return;

    const activateConfirmedPresence = () => {
      const claim = pendingClaimRef.current;
      const ready = pendingReadyRef.current;
      const snapshot = pendingSnapshotRef.current;
      if (
        !claim ||
        !ready ||
        snapshot === null ||
        ready.roomId !== claim.roomId ||
        ready.claimId !== claim.claimId ||
        currentSessionRef.current.spaceId !== claim.roomId
      ) {
        return;
      }

      pendingClaimRef.current = null;
      pendingSnapshotRef.current = null;
      pendingReadyRef.current = null;
      lastMoveServerSeqRef.current = {};
      setClients(snapshot);
      setPresenceStatus(true);
      setPresenceEpoch((epoch) => epoch + 1);
    };

    const handleExistingClients = (existingClients: RemoteClients) => {
      if (!pendingClaimRef.current) return;
      lastMoveServerSeqRef.current = {};
      pendingSnapshotRef.current = withoutOwnSocket(existingClients, socketClient.id);
      activateConfirmedPresence();
    };

    const handlePresenceReady = (payload: PresenceReadyPayload) => {
      const claim = pendingClaimRef.current;
      if (
        !claim ||
        payload.roomId !== claim.roomId ||
        payload.claimId !== claim.claimId
      ) {
        return;
      }
      pendingReadyRef.current = payload;
      activateConfirmedPresence();
    };

    const handleNewUser = ({ id, userData }: NewUserPayload) => {
      if (!presenceActiveRef.current || socketClient.id === id) return;
      setClients((prev) => ({
        ...prev,
        [id]: {
          ...(prev[id] ?? {}),
          ...userData,
        },
      }));
    };

    const handleDelete = (id: string) => {
      if (!presenceActiveRef.current) return;
      delete lastMoveServerSeqRef.current[id];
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
      if (!presenceActiveRef.current || !id || socketClient.id === id) return;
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
    socketClient.on(REALTIME_EVENTS.presenceReady, handlePresenceReady);
    socketClient.on(REALTIME_EVENTS.newUser, handleNewUser);
    socketClient.on(REALTIME_EVENTS.deleteClient, handleDelete);
    socketClient.on(REALTIME_EVENTS.move, handleMove);

    return () => {
      socketClient.off(REALTIME_EVENTS.existingClients, handleExistingClients);
      socketClient.off(REALTIME_EVENTS.presenceReady, handlePresenceReady);
      socketClient.off(REALTIME_EVENTS.newUser, handleNewUser);
      socketClient.off(REALTIME_EVENTS.deleteClient, handleDelete);
      socketClient.off(REALTIME_EVENTS.move, handleMove);
    };
  }, [setPresenceStatus, socketClient]);

  // Connect only after both auth and presence listeners above are installed.
  // A localhost server can answer quickly enough to beat a later React effect.
  useEffect(() => {
    socketClient?.connect();
  }, [socketClient]);

  const canEdit = Boolean(
    presenceActive &&
      roomAccess &&
      roomAccess.roomId === spaceId &&
      roomAccess.canEdit === true
  );

  return {
    clients,
    socketClient,
    localClientId,
    presenceActive,
    presenceEpoch,
    authState,
    authenticate,
    roomAccess,
    canEdit,
    lastRoomError,
    clearRoomError: () => setLastRoomError(null),
  };
}
