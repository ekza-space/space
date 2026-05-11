import { Suspense, lazy, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import Header from "./header";
import { useSceneSelection } from "./SceneSelector";
import ChatPanel from "./ChatPanel";
import MobileControls from "./MobileControls";
import { VirtualControlsProvider } from "./input/VirtualControlsContext";
import { useIsMobileUi } from "../utils/useIsMobileUi";
import { useWorldChat } from "../features/chat/useWorldChat";
import { useUserProfile } from "../features/profile/useUserProfile";
import { useRealtimeSession } from "../features/realtime/useRealtimeSession";
import { SCENE_CONFIG } from "../features/scenes/sceneConfig";
import RoomDesignerPanel from "../features/world-builder/RoomDesignerPanel";
import { useRoomProgram } from "../features/world-builder/useRoomProgram";
import { ROOM_LOCATION_PRESETS } from "../features/world-builder/locationPresets";
import { REALTIME_EVENTS } from "../realtime/protocol";
import {
  loadRoomBuilderSettings,
  loadRoomLocationPresets,
  saveRoomLocationPresets,
  saveRoomBuilderSettings,
} from "../features/world-builder/storage";
import type { RoomTransformMode } from "../features/world-builder/types";
import type { RoomProgramSyncPayload } from "../realtime/protocol";
import type {
  RouteContext,
  SceneId,
  SelectedSlot,
} from "../world/types";

const ROOM_PROGRAM_EMIT_INTERVAL_MS = 80;

type EkzaProps = {
  routeContext?: RouteContext;
};

const CosmosScene = lazy(() => import("./scenes/CosmosScene"));
const CubeSceneView = lazy(() => import("./scenes/CubeSceneView"));
const SpaceScene = lazy(() => import("./scenes/SpaceScene"));

const sceneFromRoute = (routeContext?: RouteContext): SceneId | null => {
  if (!routeContext || routeContext.type === "default") return null;
  return routeContext.type;
};

export default function Ekza({ routeContext }: EkzaProps) {
  const [activeScene, setActiveScene] = useSceneSelection("space");
  const [selectedSlot, setSelectedSlot] = useState<SelectedSlot | null>(null);
  const [cubeInputValue, setCubeInputValue] = useState("");
  const [visibleLayerCount, setVisibleLayerCount] = useState(1);
  const [cubeLayoutMode, setCubeLayoutMode] = useState<"surface" | "plane">(
    "surface"
  );
  const [undoLimit, setUndoLimit] = useState(
    () => loadRoomBuilderSettings().undoSteps
  );
  const mobileUi = useIsMobileUi();
  const navigate = useNavigate();
  const params = useParams();
  const { charName, charPath } = useUserProfile();
  const spaceId =
    routeContext?.type === "space"
      ? routeContext.id ?? params.spaceId ?? "1"
      : undefined;
  const roomProgram = useRoomProgram(spaceId, { undoSteps: undoLimit });
  const [roomDesignerOpen, setRoomDesignerOpen] = useState(false);
  const [roomTransformMode, setRoomTransformMode] =
    useState<RoomTransformMode>("translate");
  const roomSyncReadyRef = useRef(false);
  const lastAppliedRoomStateAtRef = useRef<number | null>(null);
  const lastSentRoomStateAtRef = useRef<number | null>(null);
  const lastRoomProgramServerRevisionRef = useRef(0);
  const lastRoomProgramEmitAtRef = useRef(0);
  const pendingRoomProgramEmitRef = useRef<number | null>(null);
  const requestedRoomIdRef = useRef<string | null>(null);
  const latestRoomStateRef = useRef(roomProgram.state);
  const { clients, socketClient, localClientId } = useRealtimeSession({
    nickname: charName.trim() || "Unknown",
    avatar: charPath,
    spaceId,
  });
  const {
    chatBubbles,
    chatInput,
    chatInputRef,
    chatLog,
    chatOpen,
    chatTyping,
    handleSendChat,
    setChatInput,
    setChatOpen,
    setChatTyping,
  } = useWorldChat({ socketClient, charName, clients });

  const sceneConfig = SCENE_CONFIG[activeScene] || SCENE_CONFIG.space;
  const [locationPresets] = useState(
    () => {
      const loaded = loadRoomLocationPresets();
      return loaded.length > 0 ? loaded : ROOM_LOCATION_PRESETS;
    }
  );

  useEffect(() => {
    saveRoomLocationPresets(locationPresets);
  }, [locationPresets]);

  useEffect(() => {
    saveRoomBuilderSettings({
      undoSteps: undoLimit,
    });
  }, [undoLimit]);

  useEffect(() => {
    const nextScene = sceneFromRoute(routeContext);
    if (nextScene) setActiveScene(nextScene);
  }, [routeContext, setActiveScene]);

  const handleSceneChange = (scene: SceneId, targetId?: string | number) => {
    setActiveScene(scene);
    if (scene === "space") {
      const id = targetId ?? selectedSlot?.globalId ?? params.spaceId ?? 1;
      navigate(`/space/${id}`, { replace: true });
    } else if (scene === "cosmos") {
      navigate("/cosmos", { replace: true });
    } else if (scene === "cube") {
      navigate("/cube", { replace: true });
    }
  };

  const handleSlotSelect = (slot: SelectedSlot) => {
    setSelectedSlot(slot);
    if (slot.globalId) {
      setCubeInputValue(String(slot.globalId));
    }
  };

  const handleOpenWorld = (targetId?: string | number) => {
    const fallbackId = targetId ?? selectedSlot?.globalId ?? params.spaceId ?? 1;
    handleSceneChange("space", fallbackId);
  };

  const controlsEnabled =
    !chatTyping && !(mobileUi && chatOpen) && !roomDesignerOpen;

  latestRoomStateRef.current = roomProgram.state;

  useEffect(() => {
    if (!roomDesignerOpen) return;

    const isEditableTarget = () => {
      const active = document.activeElement;
      if (!active) return false;
      const tagName = active.tagName.toLowerCase();
      return (
        tagName === "input" ||
        tagName === "textarea" ||
        tagName === "select" ||
        tagName === "button"
      );
    };

    const handleRoomDesignerShortcuts = (event: KeyboardEvent) => {
      if (!roomDesignerOpen || activeScene !== "space") return;
      if (isEditableTarget()) return;

      const key = event.key.toLowerCase();

      if ((event.metaKey || event.ctrlKey) && key === "d") {
        if (!roomProgram.selectedObject) return;
        event.preventDefault();
        roomProgram.duplicateObject(roomProgram.selectedObject.id);
        return;
      }

      if ((event.metaKey || event.ctrlKey) && key === "z" && event.shiftKey) {
        if (!roomProgram.canRedo) return;
        event.preventDefault();
        roomProgram.redo();
        return;
      }

      if ((event.metaKey || event.ctrlKey) && key === "y") {
        if (!roomProgram.canRedo) return;
        event.preventDefault();
        roomProgram.redo();
        return;
      }

      if ((event.metaKey || event.ctrlKey) && key === "z") {
        if (!roomProgram.canUndo) return;
        event.preventDefault();
        roomProgram.undo();
        return;
      }

      if (key === "w") {
        event.preventDefault();
        setRoomTransformMode("translate");
        return;
      }
      if (key === "e") {
        event.preventDefault();
        setRoomTransformMode("rotate");
        return;
      }
      if (key === "r") {
        event.preventDefault();
        setRoomTransformMode("scale");
      }
    };

    window.addEventListener("keydown", handleRoomDesignerShortcuts);
    return () => {
      window.removeEventListener("keydown", handleRoomDesignerShortcuts);
    };
  }, [
    activeScene,
    roomDesignerOpen,
    roomProgram.duplicateObject,
    roomProgram.selectedObject?.id,
    roomProgram.canUndo,
    roomProgram.canRedo,
    roomProgram.undo,
    roomProgram.redo,
  ]);

  useEffect(() => {
    if (!socketClient || !spaceId) return;

    roomSyncReadyRef.current = false;
    requestedRoomIdRef.current = spaceId;
    lastAppliedRoomStateAtRef.current = null;
    lastSentRoomStateAtRef.current = null;
    lastRoomProgramServerRevisionRef.current = 0;
    lastRoomProgramEmitAtRef.current = 0;
    if (pendingRoomProgramEmitRef.current) {
      window.clearTimeout(pendingRoomProgramEmitRef.current);
      pendingRoomProgramEmitRef.current = null;
    }

    const handleRoomProgramState = (payload: RoomProgramSyncPayload) => {
      if (payload.roomId !== spaceId) return;

      roomSyncReadyRef.current = true;
      if (payload.sourceClientId === socketClient.id) return;
      if (
        typeof payload.serverRevision === "number" &&
        payload.serverRevision <= lastRoomProgramServerRevisionRef.current
      ) {
        return;
      }
      if (typeof payload.serverRevision === "number") {
        lastRoomProgramServerRevisionRef.current = payload.serverRevision;
      }

      const currentState = latestRoomStateRef.current;
      const currentUpdatedAt = currentState?.updatedAt ?? 0;
      const isSameState = JSON.stringify(payload.state) === JSON.stringify(currentState);
      if (payload.state.updatedAt < currentUpdatedAt) return;
      if (
        payload.state.updatedAt === currentUpdatedAt &&
        isSameState
      ) {
        return;
      }

      if (isSameState) {
        return;
      }
      lastAppliedRoomStateAtRef.current = payload.state.updatedAt;
      roomProgram.replaceState(payload.state);
    };

    socketClient.on(REALTIME_EVENTS.roomProgramState, handleRoomProgramState);
    socketClient.emit(REALTIME_EVENTS.requestRoomProgram, {
      roomId: spaceId,
      fallbackState: latestRoomStateRef.current,
    });

    return () => {
      if (pendingRoomProgramEmitRef.current) {
        window.clearTimeout(pendingRoomProgramEmitRef.current);
        pendingRoomProgramEmitRef.current = null;
      }
      socketClient.off(
        REALTIME_EVENTS.roomProgramState,
        handleRoomProgramState
      );
    };
  }, [roomProgram.replaceState, socketClient, spaceId]);

  useEffect(() => {
    if (!socketClient || !spaceId) return;
    if (!roomSyncReadyRef.current) return;
    if (requestedRoomIdRef.current !== spaceId) return;

    const updatedAt = roomProgram.state.updatedAt;
    if (lastAppliedRoomStateAtRef.current === updatedAt) {
      lastAppliedRoomStateAtRef.current = null;
      return;
    }
    if (lastSentRoomStateAtRef.current === updatedAt) return;

    const emitRoomProgramUpdate = () => {
      if (!socketClient.connected) return;
      const latestState = latestRoomStateRef.current;
      socketClient.emit(REALTIME_EVENTS.roomProgramUpdate, {
        roomId: spaceId,
        state: latestState,
        serverRevision: lastRoomProgramServerRevisionRef.current,
      });
      lastSentRoomStateAtRef.current = latestState.updatedAt;
      lastRoomProgramEmitAtRef.current = performance.now();
    };

    const elapsed = performance.now() - lastRoomProgramEmitAtRef.current;
    if (elapsed >= ROOM_PROGRAM_EMIT_INTERVAL_MS) {
      if (pendingRoomProgramEmitRef.current) {
        window.clearTimeout(pendingRoomProgramEmitRef.current);
        pendingRoomProgramEmitRef.current = null;
      }
      emitRoomProgramUpdate();
      return;
    }

    if (pendingRoomProgramEmitRef.current) return;
    pendingRoomProgramEmitRef.current = window.setTimeout(() => {
      pendingRoomProgramEmitRef.current = null;
      emitRoomProgramUpdate();
    }, ROOM_PROGRAM_EMIT_INTERVAL_MS - elapsed);
  }, [roomProgram.state, socketClient, spaceId]);

  return (
    <VirtualControlsProvider>
      <>
        <Header activeScene={activeScene} onSceneChange={handleSceneChange} />

        <Suspense fallback={null}>
          {activeScene === "space" && (
            <SpaceScene
              sceneConfig={sceneConfig}
              charName={charName}
              charPath={charPath}
              socketClient={socketClient}
              clients={clients}
              chatBubbles={chatBubbles}
              localClientId={localClientId}
              controlsEnabled={controlsEnabled}
              roomEnvironmentId={roomProgram.state.environmentId}
              roomObjects={roomProgram.state.objects}
              selectedRoomObjectId={roomProgram.selectedObjectId}
              roomTransformMode={roomTransformMode}
              onSelectRoomObject={roomProgram.setSelectedObjectId}
              onUpdateRoomObject={roomProgram.updateObject}
              onTransformObjectCommitStart={roomProgram.beginObjectTransform}
              onTransformObjectCommit={roomProgram.commitTransform}
            />
          )}

          {activeScene === "cosmos" && <CosmosScene sceneConfig={sceneConfig} />}

          {activeScene === "cube" && (
            <CubeSceneView
              sceneConfig={sceneConfig}
              selectedSlot={selectedSlot}
              cubeInputValue={cubeInputValue}
              visibleLayerCount={visibleLayerCount}
              layoutMode={cubeLayoutMode}
              onCubeInputChange={setCubeInputValue}
              onVisibleLayerChange={setVisibleLayerCount}
              onLayoutModeChange={setCubeLayoutMode}
              onSelectSlot={handleSlotSelect}
              onOpenWorld={handleOpenWorld}
              fallbackSpaceId={params.spaceId}
            />
          )}
        </Suspense>

        {mobileUi && !chatOpen && (
          <MobileControls
            controlsEnabled={controlsEnabled}
            chatOpen={chatOpen}
            onOpenChat={() => setChatOpen(true)}
            onFocusChatInput={() => {
              if (!chatOpen) {
                window.setTimeout(() => chatInputRef.current?.focus(), 0);
                return;
              }
              chatInputRef.current?.focus();
            }}
          />
        )}

        <ChatPanel
          open={chatOpen}
          onToggle={() => setChatOpen((prev) => !prev)}
          log={chatLog}
          input={chatInput}
          onInputChange={setChatInput}
          onSend={handleSendChat}
          hasConnection={Boolean(socketClient?.connected)}
          onInputFocusChange={setChatTyping}
          inputRef={chatInputRef}
          layout={mobileUi ? "mobile" : "default"}
        />

        {activeScene === "space" && (
          <RoomDesignerPanel
            open={roomDesignerOpen}
            objectCount={roomProgram.state.objects.length}
            selectedObject={roomProgram.selectedObject}
            environmentId={roomProgram.state.environmentId}
            transformMode={roomTransformMode}
            locationPresets={locationPresets}
            onAddObject={roomProgram.addObject}
            onAddModelFile={roomProgram.addModelFile}
            onDuplicateObject={roomProgram.duplicateObject}
            onClose={() => setRoomDesignerOpen(false)}
            onOpen={() => setRoomDesignerOpen(true)}
            onRemoveObject={roomProgram.removeObject}
            onResetRoom={roomProgram.resetRoom}
            onSaveLocation={roomProgram.saveLocation}
            onSetEnvironment={roomProgram.setEnvironment}
            canUndo={roomProgram.canUndo}
            onUndo={roomProgram.undo}
            canRedo={roomProgram.canRedo}
            onRedo={roomProgram.redo}
            undoSteps={undoLimit}
            onUndoStepsChange={setUndoLimit}
            onTransformModeChange={setRoomTransformMode}
            onUpdateObject={roomProgram.updateObject}
            onApplyPreset={(presetId) => {
              const preset = locationPresets.find(
                (item) => item.id === presetId
              );
              if (!preset) return;
              roomProgram.applyPreset(preset);
            }}
          />
        )}
      </>
    </VirtualControlsProvider>
  );
}
