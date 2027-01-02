import { useEffect } from "react";
import { io } from "socket.io-client";
import { getSocketUrl } from "../../config/appConfig";
import { attachEkzaSocket, ekza, useEkza } from "./store";

export { computeRequest } from "./store";

// Reuse the same verified Ekza sign-in as Space. No room join, wallet,
// avatar downloads or publishing of this browser as a player.
export function useComputeSession() {
  const { account, connected } = useEkza();
  useEffect(() => {
    const server = getSocketUrl();
    const socket = io(server || window.location.origin, {
      autoConnect: false, transports: ["websocket", "polling"], forceNew: true,
    });
    const detach = attachEkzaSocket(socket, server, { identityOnly: true });
    socket.connect();
    return () => {
      detach();
      socket.disconnect();
    };
  }, []);
  return {
    connected,
    accountId: account?.account.id,
    displayName: account?.account.displayName || account?.account.username,
    signOut: () => { void ekza.logout(); },
  };
}
