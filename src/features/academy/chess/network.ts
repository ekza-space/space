import { io } from "socket.io-client";
// Keep socket.io out of the local-world bundle. No connection before entering.
export const clubConnection = (url: string) => () =>
  io((url || location.origin).replace(/\/$/, "") + "/chess", {
    autoConnect: false,
    forceNew: true,
    reconnection: false,
    timeout: 7000,
  });
