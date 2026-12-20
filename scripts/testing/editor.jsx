// Browser entry for smoke-room-editors.mjs only. Exercise the real hooks with
// a disposable wallet. Skip WebGL so a background tab can also drive a drag.
import { useEffect } from "react";
import { createRoot } from "react-dom/client";
import { WalletContext } from "@solana/wallet-adapter-react";
import { useRealtimeSession } from "../../src/features/realtime/useRealtimeSession";
import { useRoomProgram } from "../../src/features/world-builder/useRoomProgram";
import { RoomSyncNotice, useRoomSync } from "../../src/features/world-builder/useRoomSync";

const wallet = {
  connected: true,
  publicKey: { toBase58: () => window.testAddress },
  signMessage: async (bytes) => Uint8Array.from(await window.signNonce([...bytes])),
};

function Editor() {
  const roomId = "1";
  const session = useRealtimeSession({ nickname: "Editor", avatar: "", spaceId: roomId });
  const program = useRoomProgram(roomId);
  const sync = useRoomSync({
    roomId, socket: session.socketClient, program,
    canEdit: session.canEdit, presenceActive: session.presenceActive,
  });
  useEffect(() => {
    window.editor = {
      room: session.roomStatus, allowed: session.canEdit, status: sync.status,
      auth: session.authState.status, revision: sync.revision, count: program.state.objects.length,
      x: program.state.objects[0]?.position[0], dragging: program.isTransforming,
      begin: program.beginObjectTransform,
      preview: (x) => program.updateObject("p0", { position: [x, 1, 0] }, { pushHistory: false }),
      finish: program.commitTransform,
      edit: (x) => program.updateObject("p0", { position: [x, 1, 0] }),
      undo: program.undo, redo: program.redo,
      disconnect: () => session.socketClient.disconnect(),
      reconnect: () => session.socketClient.connect(),
    };
  });
  return <RoomSyncNotice sync={sync} />;
}

createRoot(document.querySelector("#app")).render(
  <WalletContext.Provider value={wallet}><Editor /></WalletContext.Provider>
);
