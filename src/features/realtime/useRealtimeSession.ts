import { useMemo } from "react";
import type { Socket } from "socket.io-client";
import { useWallet } from "@solana/wallet-adapter-react";
import bs58 from "bs58";
import { attachEkzaSocket } from "../ekza/store";
import type { RealtimeSocket } from "../../realtime/protocol";
import { useRoomSession, type RealtimeSessionOptions } from "./useRoomSession";

export type { RealtimeAuthState } from "./useRoomSession";

function attach(socket: RealtimeSocket, url: string) {
  return attachEkzaSocket(socket as unknown as Socket, url);
}

// Only the full site can provide an account session or sign a wallet nonce.
export function useRealtimeSession(options: RealtimeSessionOptions) {
  const { publicKey, signMessage, connected } = useWallet();
  const sign = useMemo(() => signMessage
    ? async (bytes: Uint8Array) => bs58.encode(await signMessage(bytes))
    : undefined, [signMessage]);
  return useRoomSession(options, {
    address: connected && publicKey ? publicKey.toBase58() : null,
    sign,
    attach,
  });
}
