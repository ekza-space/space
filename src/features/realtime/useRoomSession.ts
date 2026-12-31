import { tr } from "../../i18n";
import { useCallback, useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import { getSocketUrl } from "../../config/appConfig";
import {
  REALTIME_EVENTS,
  type AuthNoncePayload,
  type AuthResultPayload,
  type RealtimeSocket,
  type RoomAccessPayload,
  type RoomErrorPayload,
} from "../../realtime/protocol";
import { bindRoomPresence, type RoomStatus } from "./roomPresence";
import type { RemoteClients, Vector3Tuple } from "../../world/types";
import {
  BROWSER_PRESENCE_STORAGE_KEY,
  createPresenceToken,
  getOrCreateBrowserPresenceToken,
} from "./presence";

export type RealtimeSessionOptions = {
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

/**
 * Socket session + wallet authentication.
 *
 * Auth flow: server sends `auth nonce { message }` on connect; when a wallet
 * with `signMessage` is connected we sign it and emit `auth`. The server
 * answers with `auth result` and, once in a room, `room access` which is the
 * authoritative "may this user edit" flag.
 */
export function useRoomSession({
  nickname,
  avatar,
  avatarHeightScale,
  spaceId,
}: RealtimeSessionOptions, identity?: {
  address: string | null;
  sign?: (bytes: Uint8Array) => Promise<string>;
  attach: (socket: RealtimeSocket, url: string) => () => void;
}) {
  const { address: walletAddress = null, sign, attach } = identity ?? {};
  const [socketClient, setSocketClient] = useState<RealtimeSocket | null>(null);
  const [clients, setClients] = useState<RemoteClients>({});
  const [localClientId, setLocalClientId] = useState<string | undefined>(undefined);
  const [presence, setPresence] = useState<{
    roomId?: string;
    status: RoomStatus;
    arrivalPeers?: (Vector3Tuple | undefined)[];
  }>({ status: "connecting" });
  const roomStatus = presence.roomId === spaceId ? presence.status : "connecting";
  const presenceActive = roomStatus === "online";
  const roomBinding = useRef<ReturnType<typeof bindRoomPresence> | null>(null);
  const retryRoom = useCallback(() => roomBinding.current?.retry(), []);
  const [presenceEpoch, setPresenceEpoch] = useState(0);
  // Only the separate, reviewed guest build uses browser-wide handoff.
  // Space shares an account across tabs, never a room presence.
  const [presenceToken, setPresenceToken] = useState(
    attach ? createPresenceToken : getOrCreateBrowserPresenceToken
  );
  const [authState, setAuthState] = useState<RealtimeAuthState>({ status: "idle" });
  const [roomAccess, setRoomAccess] = useState<RoomAccessPayload | null>(null);
  const [lastRoomError, setLastRoomError] = useState<RoomErrorPayload | null>(null);
  const pendingNonceRef = useRef<AuthNoncePayload | null>(null);
  const signingRef = useRef(false);
  const authAttemptRef = useRef(0);
  const authRequestWalletRef = useRef<string | null>(null);
  const authenticatedWalletRef = useRef<string | null>(null);
  const currentWalletRef = useRef<string | null>(walletAddress);
  const previousWalletRef = useRef<string | null>(walletAddress);
  const claimCounterRef = useRef(0);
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

  const invalidateAuthAttempt = useCallback(() => {
    authAttemptRef.current += 1;
    signingRef.current = false;
    authRequestWalletRef.current = null;
  }, []);

  useEffect(() => {
    if (attach) return;
    const handleStorage = (event: StorageEvent) => {
      if (event.key !== BROWSER_PRESENCE_STORAGE_KEY) return;
      // Read the final stored value instead of trusting an intermediate event;
      // this converges tabs that generated their very first token concurrently.
      setPresenceToken(getOrCreateBrowserPresenceToken());
    };
    window.addEventListener("storage", handleStorage);
    setPresenceToken(getOrCreateBrowserPresenceToken());
    return () => window.removeEventListener("storage", handleStorage);
  }, [attach]);

  useEffect(() => {
    // The server emits its one-shot auth nonce immediately after connect. Keep
    // auto-connect off until the nonce listener below is installed, otherwise
    // a fast local connection can race React's next effect and lose the nonce.
    // Guest builds only speak to the isolated read-only process. Never
    // retry through the full site's socket when that endpoint is offline.
    const path = attach ? "/socket.io" : "/guest/socket.io";
    const socketConnection = (
      serverURL
        ? io(serverURL, {
            path, autoConnect: false,
            // Connect directly on mobile networks where the polling endpoint
            // rejects cross-origin requests. Keep polling for WebSocket-blocking proxies.
            transports: ["websocket", "polling"],
            tryAllTransports: true,
          })
        : io({ path, autoConnect: false })
    ) as RealtimeSocket;
    const detachEkza = attach?.(socketConnection, serverURL);
    setSocketClient(socketConnection);

    return () => {
      detachEkza?.();
      socketConnection.disconnect();
    };
  }, [attach]);

  // Sign the current nonce with the connected wallet and send it.
  const authenticate = useCallback(async () => {
    const socket = socketClient;
    const nonce = pendingNonceRef.current;
    if (!socket?.connected || !nonce) {
      setAuthState({ status: "unavailable" });
      socket?.connect();
      return;
    }
    if (!walletAddress || !sign) {
      setAuthState({ status: "unavailable" });
      return;
    }
    if (signingRef.current || authRequestWalletRef.current) return;
    const attempt = authAttemptRef.current + 1;
    authAttemptRef.current = attempt;
    const socketId = socket.id;
    const nonceId = nonce.nonce;
    const requestedWallet = walletAddress;
    signingRef.current = true;
    setAuthState({ status: "signing" });
    try {
      const signature = await sign(new TextEncoder().encode(nonce.message));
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
        signature,
      });
    } catch (error) {
      if (authAttemptRef.current !== attempt) return;
      const reason = error instanceof Error ? error.message : tr("Signature rejected");
      setAuthState({ status: "rejected", reason });
    } finally {
      if (authAttemptRef.current === attempt) {
        signingRef.current = false;
      }
    }
  }, [walletAddress, sign, socketClient]);

  const pendingProfile = useRef<number | undefined>(undefined);
  const emitCurrentUserData = useCallback(() => {
    window.clearTimeout(pendingProfile.current);
    const current = currentSessionRef.current;
    if (!socketClient?.connected || (!current.nickname && !current.avatar)) return;
    socketClient.emit(REALTIME_EVENTS.setUserData, {
      nickname: current.nickname || tr("Unknown"),
      avatar: current.avatar,
      avatarHeightScale: current.avatarHeightScale,
      presenceToken: current.presenceToken,
    });
  }, [socketClient]);

  useEffect(() => {
    if (!socketClient) return;

    // Only retry the current look. A queued URL may belong to a signed-out user.
    const handleProfileDeferred = (delay: number) => {
      if (!Number.isFinite(delay)) return;
      window.clearTimeout(pendingProfile.current);
      pendingProfile.current = window.setTimeout(emitCurrentUserData, Math.max(120, Math.min(delay, 10000)) + 50);
    };

    const handleConnect = () => {
      setLocalClientId(socketClient.id);
      emitCurrentUserData();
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
    const handleConnectError = (error: Error) => {
      invalidateAuthAttempt();
      authenticatedWalletRef.current = null;
      pendingNonceRef.current = null;
      setRoomAccess(null);
      setAuthState({ status: "unavailable" });
      console.warn("[realtime] connection unavailable", error.message);
    };
    const handleDisconnect = () => {
      window.clearTimeout(pendingProfile.current);
      invalidateAuthAttempt();
      authenticatedWalletRef.current = null;
      pendingNonceRef.current = null;
      setLocalClientId(undefined);
      setRoomAccess(null);
      setAuthState({ status: "unavailable" });
    };
    socketClient.on("connect", handleConnect);
    socketClient.on(REALTIME_EVENTS.profileDeferred, handleProfileDeferred);
    socketClient.on(REALTIME_EVENTS.authNonce, handleNonce);
    socketClient.on(REALTIME_EVENTS.authResult, handleAuthResult);
    socketClient.on(REALTIME_EVENTS.roomAccess, handleRoomAccess);
    socketClient.on("connect_error", handleConnectError);
    socketClient.on("disconnect", handleDisconnect);
    return () => {
      window.clearTimeout(pendingProfile.current);
      socketClient.off("connect", handleConnect);
      socketClient.off(REALTIME_EVENTS.profileDeferred, handleProfileDeferred);
      socketClient.off(REALTIME_EVENTS.authNonce, handleNonce);
      socketClient.off(REALTIME_EVENTS.authResult, handleAuthResult);
      socketClient.off(REALTIME_EVENTS.roomAccess, handleRoomAccess);
      socketClient.off("connect_error", handleConnectError);
      socketClient.off("disconnect", handleDisconnect);
    };
  }, [emitCurrentUserData, invalidateAuthAttempt, socketClient]);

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
    if (!walletAddress) {
      if (authState.status === "authenticated") setAuthState({ status: "idle" });
      return;
    }
    if (authState.status !== "idle") return;
    if (!pendingNonceRef.current) return;
    void authenticate();
  }, [authState, authenticate, walletAddress]);

  useEffect(() => {
    if (!socketClient?.connected) return;
    if (!nickname && !avatar) return;

    const timer = window.setTimeout(emitCurrentUserData, 120);
    return () => window.clearTimeout(timer);
  }, [avatar, avatarHeightScale, emitCurrentUserData, nickname, presenceToken, socketClient]);

  useEffect(() => {
    setRoomAccess(null);
    setLastRoomError(null);
    setClients({});
    if (!socketClient || !spaceId) {
      setPresence({ status: "connecting" });
      return;
    }
    const binding = bindRoomPresence({
      socket: socketClient, roomId: spaceId, presenceToken,
      nextClaim: () => ++claimCounterRef.current,
      clients: setClients,
      error: setLastRoomError,
      status(status, initial) {
        const arrivalPeers = initial && Object.values(initial).map(peer => peer.position);
        setPresence({ roomId: spaceId, status, arrivalPeers });
        if (status === "online") {
          performance.clearMarks("ekza:online");
          performance.mark("ekza:online");
          setPresenceEpoch((epoch) => epoch + 1);
        } else {
          setRoomAccess(null);
        }
      },
    });
    roomBinding.current = binding;
    return () => {
      roomBinding.current = null;
      binding.dispose();
    };
  }, [socketClient, spaceId, presenceToken]);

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
    clients: presenceActive ? clients : {},
    arrivalPeers: presenceActive ? presence.arrivalPeers : undefined,
    roomStatus,
    retryRoom,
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
