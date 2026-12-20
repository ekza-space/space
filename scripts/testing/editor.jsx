// Browser entry for smoke-room-editors.mjs only. Exercise the real hooks with
// a disposable wallet. Skip WebGL so a background tab can also drive a drag.
import { Profiler, useEffect, useState } from "react";
import { createRoot } from "react-dom/profiling";
import { WalletContext } from "@solana/wallet-adapter-react";
import { useRealtimeSession } from "../../src/features/realtime/useRealtimeSession";
import { useWorldChat } from "../../src/features/chat/useWorldChat";
import RoomDesignerPanel from "../../src/features/world-builder/RoomDesignerPanel";
import ChatPanel from "../../src/components/ChatPanel";
import { useRoomProgram } from "../../src/features/world-builder/useRoomProgram";
import { RoomSyncNotice, useRoomSync } from "../../src/features/world-builder/useRoomSync";

const wallet = {
  connected: true,
  publicKey: { toBase58: () => window.testAddress },
  signMessage: async (bytes) => Uint8Array.from(await window.signNonce([...bytes])),
};

function Editor() {
  const [roomId, go] = useState("1");
  const session = useRealtimeSession({ nickname: "Editor", avatar: "", spaceId: roomId });
  const chat = useWorldChat({
    roomId, socketClient: session.socketClient, enabled: session.presenceActive,
    clients: session.clients, charName: "Editor",
  });
  const program = useRoomProgram(roomId);
  const sync = useRoomSync({
    roomId, socket: session.socketClient, program,
    canEdit: session.canEdit, presenceActive: session.presenceActive,
  });
  useEffect(() => {
    window.editor = {
      go, roomId: program.roomId, version: program.state.version, canUndo: program.canUndo,
      levels: sync.supportsLevels,
      spawnX: program.level.spawn[0],
      solids: program.level.blocks.length,
      startId: program.state.objects.find(o => o.physics === "spawn")?.id,
      legacySave: () => new Promise(resolve => {
        const socket = session.socketClient;
        socket.once("room program state", payload => resolve(payload.rejected));
        socket.emit("room program update", {
          roomId, serverRevision: sync.revision, writerVersion: 2,
          state: { version: 2, environmentId: "studio-grid", objects: [], updatedAt: 1 },
        });
      }),
      peers: Object.keys(session.clients).length,
      messages: chat.chatLog.map(entry => ({ id: entry.messageKey, text: entry.message })),
      sending: chat.sending, failure: chat.chatFailure, input: chat.chatInput,
      positions: () => Object.values(session.clients).map(client => client.motion?.position[0]),
      move: (x) => session.socketClient.emit("move", { position: [x, 1, 0], rotation: 0 }),

      room: session.roomStatus, allowed: session.canEdit, status: sync.status,
      auth: session.authState.status, revision: sync.revision, count: program.state.objects.length,
      x: program.state.objects[0]?.position[0], dragging: program.isTransforming,
      addAtCapacity: () => {
        program.addObject("cube");
        program.duplicateObject("p0");
        program.addModelUrl("https://example.test/cube.glb");
        program.addExperience("a".repeat(64), "Game");
      },
      begin: program.beginObjectTransform,
      preview: (x) => program.updateObject("p0", { position: [x, 1, 0] }, { pushHistory: false }),
      finish: program.commitTransform,
      edit: (x) => program.updateObject("p0", { position: [x, 1, 0] }),
      undo: program.undo, redo: program.redo,
      wrongRoom: () => session.socketClient.timeout(3_000).emitWithAck("chat message", {
        message: "Must stay private", roomId: "2",
      }),
      disconnect: () => session.socketClient.disconnect(),
      reconnect: () => session.socketClient.connect(),
    };
  });
  return <>
    <RoomSyncNotice sync={sync} />
    {roomId === "4" && session.canEdit && (
      <RoomDesignerPanel open persistenceMode="server" sync={sync}
        objects={program.state.objects} version={program.state.version}
        selectedObject={program.selectedObject} onSelectObject={program.setSelectedObjectId}
        environmentId={program.state.environmentId} onSetEnvironment={program.setEnvironment}
        transformMode="translate" onTransformModeChange={() => {}}
        onUpdateObject={program.updateObject} onDuplicateObject={program.duplicateObject}
        onRemoveObject={program.removeObject} onResetRoom={program.resetRoom}
        onAddObject={program.addObject} onAddExperience={program.addExperience}
        onAddModelUrl={program.addModelUrl} onSaveLocation={program.saveLocation}
        canUndo={program.canUndo} onUndo={program.undo} canRedo={program.canRedo} onRedo={program.redo}
        undoSteps={20} onUndoStepsChange={() => {}} onClose={() => {}} onOpen={() => {}}
        locationPresets={[]} onApplyPreset={program.applyPreset} />
    )}
    <ChatPanel open log={chat.chatLog} input={chat.chatInput}
      onToggle={() => {}} onInputChange={chat.setChatInput} onSend={chat.handleSendChat}
      sending={chat.sending} chatFailure={chat.chatFailure} hasConnection={session.presenceActive} inputRef={chat.chatInputRef} />
  </>;
}

window.commits = 0;
createRoot(document.querySelector("#app")).render(
  <Profiler id="room" onRender={() => { window.commits++; }}>
    <WalletContext.Provider value={wallet}><Editor /></WalletContext.Provider>
  </Profiler>
);
