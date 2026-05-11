import { useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import { getSocketUrl } from "../../config/appConfig";
import {
  REALTIME_EVENTS,
  type MoveServerPayload,
  type NewUserPayload,
  type RealtimeSocket,
} from "../../realtime/protocol";
import type { RemoteClients, Vector3Tuple } from "../../world/types";

type RealtimeSessionOptions = {
  nickname: string;
  avatar: string;
  spaceId?: string;
};

const serverURL = getSocketUrl();

const toVector3Tuple = (position: unknown): Vector3Tuple | undefined => {
  if (!Array.isArray(position) || position.length < 3) return undefined;
  const [x, y, z] = position.map(Number);
  if (![x, y, z].every(Number.isFinite)) return undefined;
  return [x, y, z];
};

export function useRealtimeSession({
  nickname,
  avatar,
  spaceId,
}: RealtimeSessionOptions) {
  const [socketClient, setSocketClient] = useState<RealtimeSocket | null>(null);
  const [clients, setClients] = useState<RemoteClients>({});
  const lastMoveServerSeqRef = useRef<Record<string, number>>({});

  useEffect(() => {
    const socketConnection = (
      serverURL ? io(serverURL) : io()
    ) as RealtimeSocket;
    setSocketClient(socketConnection);

    return () => {
      socketConnection.disconnect();
    };
  }, []);

  useEffect(() => {
    if (!socketClient) return;
    if (!nickname && !avatar) return;

    socketClient.emit(REALTIME_EVENTS.setUserData, {
      nickname: nickname || "Unknown",
      avatar,
    });
  }, [avatar, nickname, socketClient]);

  useEffect(() => {
    if (!socketClient || !spaceId) return;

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

  return {
    clients,
    socketClient,
    localClientId: socketClient?.id,
  };
}
