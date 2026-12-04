import { Suspense, lazy, useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import Header from "./header";
import { useSceneSelection } from "./SceneSelector";
import ChatPanel from "./ChatPanel";
import MobileControls from "./MobileControls";
import SpaceStatusBar, { type PublishState } from "./SpaceStatusBar";
import SceneErrorBoundary from "./SceneErrorBoundary";
import { ExperienceProvider, useExperience } from "../experiences/ExperienceHost";
import { EngineInputProvider } from "../engine/input";
import { useIsMobileUi } from "../utils/useIsMobileUi";
import { useWorldChat } from "../features/chat/useWorldChat";
import { ekza, useEkza } from "../features/ekza/store";
import { useUserProfile } from "../features/profile/useUserProfile";
import { StudioAvatarStatus } from "../features/profile/StudioAvatarStatus";
import { PurchasedAvatarPanel } from "../features/avatar/PurchasedAvatarPanel";
import { resolveStudioReturnUrl } from "../features/profile/studioAvatarPresentation";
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
import { useSpace, useSpaceProgram } from "../chain/space/useSpaceProgram";
import type { RoomTransformMode } from "../features/world-builder/types";
import type { RoomProgramSyncPayload } from "../realtime/protocol";
import type {
  RouteContext,
  SceneId,
  SelectedSlot,
} from "../world/types";

const ROOM_PROGRAM_EMIT_INTERVAL_MS = 120;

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
  const { spaceId } = useParams();
  const scope = routeContext?.type === "space" ? `space/${routeContext.id ?? spaceId ?? "1"}` : "preview";
  return (
    <ExperienceProvider scope={scope}>
      <EkzaWorld routeContext={routeContext} />
    </ExperienceProvider>
  );
}

function EkzaWorld({ routeContext }: EkzaProps) {
  const experience = useExperience();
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
  const ekzaState = useEkza();
  const { charName, charPath, networkAvatarUrl, avatarHeightScale, studio, passport } = useUserProfile();
  const { search } = useLocation();
  const spaceId =
    routeContext?.type === "space"
      ? routeContext.id ?? params.spaceId ?? "1"
      : undefined;
  const spaceIdNumber = spaceId ? Number(spaceId) : null;
  const onChainSpace = useSpace(
    !studio.active && spaceIdNumber && Number.isInteger(spaceIdNumber) && spaceIdNumber > 0
      ? spaceIdNumber
      : null
  );
  const roomProgram = useRoomProgram(spaceId, { undoSteps: undoLimit });
  const { updateSpaceSettings } = useSpaceProgram();
  const [publishState, setPublishState] = useState<PublishState>({ status: "idle" });

  // Publish the current layout: pin it to IPFS (server holds the Pinata key and
  // unpins the previous CID) then anchor the returned ipfs:// uri in the space's
  // on-chain space_config_uri. The realtime server stays the live layer; this is
  // the durable, portable, on-chain snapshot.
  const handlePublish = useCallback(async () => {
    if (!spaceIdNumber || studio.active) return;
    setPublishState({ status: "publishing" });
    try {
      // In dev the API lives on the deployed origin; in prod it is same-origin.
      const apiBase =
        (import.meta.env.VITE_API_BASE as string | undefined)?.trim() ||
        (import.meta.env.PROD ? "" : "https://space.ekza.io");
      const prevUri = onChainSpace.space?.spaceConfigUri || undefined;
      const res = await fetch(`${apiBase}/api/publish`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          spaceId: spaceIdNumber,
          state: latestRoomStateRef.current,
          writerVersion: 2,
          prevUri,
        }),
      });
      if (!res.ok) {
        const detail = await res.json().catch(() => ({}));
        throw new Error(detail.error || `publish endpoint ${res.status}`);
      }
      const { uri } = await res.json();
      await updateSpaceSettings(spaceIdNumber, { spaceConfigUri: uri });
      onChainSpace.reload();
      setPublishState({ status: "done", uri });
    } catch (error) {
      setPublishState({
        status: "error",
        message: error instanceof Error ? error.message : String(error),
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spaceIdNumber, updateSpaceSettings, onChainSpace.space?.spaceConfigUri, studio.active]);
  const [roomDesignerOpen, setRoomDesignerOpen] = useState(false);
  const [avatarLoading, setAvatarLoading] = useState(false);
  const [roomTransformMode, setRoomTransformMode] =
    useState<RoomTransformMode>("translate");
  // Revision of the last state the server confirmed for this room. Every
  // update we send is stamped with it; the server rejects anything stale.
  const serverRevisionRef = useRef(0);
  const roomSyncReadyRef = useRef(false);
  const lastAppliedRoomStateAtRef = useRef<number | null>(null);
  const lastSentRoomStateAtRef = useRef<number | null>(null);
  const lastRoomProgramEmitAtRef = useRef(0);
  const pendingRoomProgramEmitRef = useRef<number | null>(null);
  const requestedRoomIdRef = useRef<string | null>(null);
  const latestRoomStateRef = useRef(roomProgram.state);
  const {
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
    clearRoomError,
  } = useRealtimeSession({
    nickname: charName.trim() || "Unknown",
    avatar: networkAvatarUrl,
    avatarHeightScale,
    spaceId,
  });
  // Keep the room builder usable as a local draft while developing without
  // the realtime server. Server sync and publishing still require canEdit,
  // and import.meta.env.DEV is compiled to false in production builds.
  const canUseRoomDesigner = !studio.active && (canEdit || import.meta.env.DEV);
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
  } = useWorldChat({
    socketClient,
    charName,
    clients,
    enabled: presenceActive,
  });

  const sceneConfig = SCENE_CONFIG[activeScene] || SCENE_CONFIG.space;

  const openRoomDesigner = useCallback(() => {
    chatInputRef.current?.blur();
    setChatTyping(false);
    setChatOpen(false);
    setRoomDesignerOpen(true);
  }, [chatInputRef, setChatOpen, setChatTyping]);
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

  // Lost edit rights (wallet disconnected, NFT sold) → close the editor.
  // Local development deliberately keeps a non-synced draft editor available.
  useEffect(() => {
    if (!canUseRoomDesigner && roomDesignerOpen) setRoomDesignerOpen(false);
  }, [canUseRoomDesigner, roomDesignerOpen]);

  const handleSceneChange = (scene: SceneId, targetId?: string | number) => {
    setActiveScene(scene);
    const previewSearch = studio.active ? search : "";
    if (scene === "space") {
      const id = targetId ?? selectedSlot?.globalId ?? params.spaceId ?? 1;
      navigate(`/space/${id}${previewSearch}`, { replace: true });
    } else if (scene === "cosmos") {
      navigate(`/cosmos${previewSearch}`, { replace: true });
    } else if (scene === "cube") {
      navigate(`/cube${previewSearch}`, { replace: true });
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
    !experience.active && !chatTyping && !(mobileUi && chatOpen) && !roomDesignerOpen;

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

  // Inbound room state. The server is the source of truth: we adopt whatever
  // it sends (including rejections, which carry the current state) and track
  // its revision so our next write is based on it.
  useEffect(() => {
    if (!socketClient || !spaceId) return;

    roomSyncReadyRef.current = false;
    requestedRoomIdRef.current = spaceId;
    serverRevisionRef.current = 0;
    lastAppliedRoomStateAtRef.current = null;
    lastSentRoomStateAtRef.current = null;
    lastRoomProgramEmitAtRef.current = 0;
    if (pendingRoomProgramEmitRef.current) {
      window.clearTimeout(pendingRoomProgramEmitRef.current);
      pendingRoomProgramEmitRef.current = null;
    }

    const handleRoomProgramState = (payload: RoomProgramSyncPayload) => {
      if (payload.roomId !== spaceId) return;

      roomSyncReadyRef.current = true;
      if (payload.rejected) {
        console.warn("[room] update rejected by server:", payload.rejected);
      }
      if (payload.serverRevision < serverRevisionRef.current && !payload.rejected) {
        return;
      }
      serverRevisionRef.current = payload.serverRevision;

      // Our own write echoed back: nothing to apply, revision is already bumped.
      if (payload.sourceClientId === socketClient.id && !payload.rejected) return;

      const currentState = latestRoomStateRef.current;
      if (JSON.stringify(payload.state) === JSON.stringify(currentState)) return;

      lastAppliedRoomStateAtRef.current = payload.state.updatedAt;
      roomProgram.replaceState(payload.state);
    };

    socketClient.on(REALTIME_EVENTS.roomProgramState, handleRoomProgramState);

    return () => {
      if (pendingRoomProgramEmitRef.current) {
        window.clearTimeout(pendingRoomProgramEmitRef.current);
        pendingRoomProgramEmitRef.current = null;
      }
      socketClient.off(REALTIME_EVENTS.roomProgramState, handleRoomProgramState);
    };
  }, [roomProgram.replaceState, socketClient, spaceId]);

  // Outbound room state: only after the server told us the current revision,
  // and only when it told us we may edit. Throttled.
  useEffect(() => {
    if (!socketClient || !spaceId) return;
    if (requestedRoomIdRef.current !== spaceId) return;
    if (!roomSyncReadyRef.current || !canEdit) return;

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
        writerVersion: 2,
        serverRevision: serverRevisionRef.current,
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
  }, [canEdit, roomProgram.state, socketClient, spaceId]);

  const spaceStatusBar =
    !studio.active && activeScene === "space" && spaceId ? (
      <SpaceStatusBar
        spaceId={spaceId}
        space={onChainSpace.space}
        minted={onChainSpace.minted}
        authState={authState}
        roomAccess={roomAccess}
        canEdit={canEdit}
        canOpenEditor={canUseRoomDesigner}
        editorOpen={roomDesignerOpen}
        lastRoomError={lastRoomError}
        onDismissError={clearRoomError}
        onSignIn={authenticate}
        onOpenEditor={openRoomDesigner}
        onMint={() => navigate(`/mint?space=${spaceId}`)}
        onPublish={handlePublish}
        publishState={publishState}
        placement={mobileUi ? "mobile" : "stack"}
      />
    ) : null;

  const chatPanel = (
    <ChatPanel
      open={chatOpen}
      onToggle={() => setChatOpen((prev) => !prev)}
      log={chatLog}
      input={chatInput}
      onInputChange={setChatInput}
      onSend={handleSendChat}
      hasConnection={Boolean(socketClient?.connected && presenceActive)}
      onInputFocusChange={setChatTyping}
      inputRef={chatInputRef}
      layout={mobileUi ? "mobile" : "default"}
      embedded={!mobileUi}
    />
  );

  return (
    <EngineInputProvider>
      <>
        {!experience.active && <Header activeScene={activeScene} onSceneChange={handleSceneChange} studioPreview={studio.active} />}
        <StudioAvatarStatus studio={studio} inSpace={activeScene === "space"} />
        {!experience.active && !studio.active && !ekzaState.account && <PurchasedAvatarPanel passport={passport} />}

        <SceneErrorBoundary studioReturnUrl={studio.active ? resolveStudioReturnUrl(import.meta.env.VITE_STUDIO_URL) : undefined}>
        <Suspense fallback={null}>
          {activeScene === "space" && (
            <SpaceScene
              sceneConfig={sceneConfig}
              charName={charName}
              charPath={charPath}
              avatarHeightScale={avatarHeightScale}
              socketClient={socketClient}
              clients={clients}
              chatBubbles={chatBubbles}
              localClientId={localClientId}
              presenceActive={presenceActive}
              presenceEpoch={presenceEpoch}
              controlsEnabled={controlsEnabled}
              roomEnvironmentId={roomProgram.state.environmentId}
              roomObjects={roomProgram.state.objects}
              editingRoom={canUseRoomDesigner && roomDesignerOpen}
              selectedRoomObjectId={canUseRoomDesigner && roomDesignerOpen ? roomProgram.selectedObjectId : null}
              roomTransformMode={roomTransformMode}
              onSelectRoomObject={canUseRoomDesigner ? roomProgram.setSelectedObjectId : () => {}}
              onUpdateRoomObject={canUseRoomDesigner ? roomProgram.updateObject : () => {}}
              onTransformObjectCommitStart={roomProgram.beginObjectTransform}
              onTransformObjectCommit={roomProgram.commitTransform}
              onAvatarLoadingChange={setAvatarLoading}
              strictAvatar={studio.active || Boolean(ekzaState.selected) || Boolean(passport.selected)}
              onAvatarReady={studio.active ? studio.onRenderReady : ekzaState.selected ? ekza.ready : passport.selected ? passport.onRenderReady : undefined}
              onAvatarRenderError={studio.active ? studio.onRenderError : ekzaState.selected ? ekza.renderError : passport.selected ? passport.onRenderError : undefined}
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
        </SceneErrorBoundary>

        {!experience.active && mobileUi && spaceStatusBar}

        {!experience.active && avatarLoading && !studio.active && (
          <div
            className={[
              "pointer-events-none fixed left-1/2 z-[9600] -translate-x-1/2",
              mobileUi && roomDesignerOpen &&
                "top-[calc(env(safe-area-inset-top)+0.75rem)]",
              mobileUi && !roomDesignerOpen &&
                "bottom-[calc(env(safe-area-inset-bottom)+9rem)]",
              !mobileUi && "top-[calc(env(safe-area-inset-top)+4.75rem)]",
            ]
              .filter(Boolean)
              .join(" ")}
            role="status"
            aria-live="polite"
          >
            <div className="flex items-center gap-2 whitespace-nowrap rounded-full border border-cyan-200/25 bg-black/90 px-3 py-2 text-xs font-semibold text-white shadow-xl backdrop-blur">
              <span
                className="h-3 w-3 animate-spin rounded-full border-2 border-white/25 border-t-cyan-300"
                aria-hidden="true"
              />
              Loading avatar…
            </div>
          </div>
        )}

        {!experience.active && mobileUi && !chatOpen && !roomDesignerOpen && (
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

        {!experience.active && (mobileUi ? (
          chatPanel
        ) : (
          <div
            data-ekza-hud-stack
            className="fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-[max(0.75rem,env(safe-area-inset-left))] z-[2050] flex w-[min(92vw,22rem)] flex-col gap-2"
          >
            {chatPanel}
            {spaceStatusBar}
          </div>
        ))}

        {!experience.active && activeScene === "space" &&
          canUseRoomDesigner &&
          (!mobileUi || roomDesignerOpen) && (
            <RoomDesignerPanel
              open={roomDesignerOpen}
              persistenceMode={canEdit ? "server" : "local"}
              objectCount={roomProgram.state.objects.length}
              selectedObject={roomProgram.selectedObject}
              environmentId={roomProgram.state.environmentId}
              transformMode={roomTransformMode}
              locationPresets={locationPresets}
              onAddObject={roomProgram.addObject}
              onAddModelUrl={roomProgram.addModelUrl}
              onAddExperience={roomProgram.addExperience}
              onDuplicateObject={roomProgram.duplicateObject}
              onClose={() => setRoomDesignerOpen(false)}
              onOpen={openRoomDesigner}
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
    </EngineInputProvider>
  );
}
