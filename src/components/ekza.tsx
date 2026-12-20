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
import { useGameplayBlocked } from "../utils/useGameplayBlocked";
import { useScenePhase, SceneProgress } from "./scenes/useScenePhase";
import { useRoomProgram } from "../features/world-builder/useRoomProgram";
import { ROOM_LOCATION_PRESETS } from "../features/world-builder/locationPresets";
import { useRoomSync, RoomSyncNotice } from "../features/world-builder/useRoomSync";
import {
  loadRoomBuilderSettings,
  loadRoomLocationPresets,
  saveRoomLocationPresets,
  saveRoomBuilderSettings,
} from "../features/world-builder/storage";
import { useSpace, useSpaceProgram } from "../chain/space/useSpaceProgram";
import type { RoomTransformMode } from "../features/world-builder/types";
import type {
  RouteContext,
  SceneId,
  SelectedSlot,
} from "../world/types";

type EkzaProps = {
  routeContext?: RouteContext;
};

const RoomDesignerPanel = lazy(() => import("../features/world-builder/RoomDesignerPanel"));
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
  const scene = useScenePhase(activeScene === "space" ? spaceId : undefined);
  const gameplayBlocked = useGameplayBlocked();
  const spaceIdNumber = spaceId ? Number(spaceId) : null;
  const onChainSpace = useSpace(
    !studio.active && spaceIdNumber && Number.isInteger(spaceIdNumber) && spaceIdNumber > 0
      ? spaceIdNumber
      : null
  );
  const roomProgram = useRoomProgram(spaceId, { undoSteps: undoLimit });
  const { updateSpaceSettings } = useSpaceProgram();
  const [publishState, setPublishState] = useState<PublishState>({ status: "idle" });

  const [roomDesignerOpen, setRoomDesignerOpen] = useState(false);
  const [avatarLoading, setAvatarLoading] = useState(false);
  const [roomTransformMode, setRoomTransformMode] =
    useState<RoomTransformMode>("translate");
  const latestRoomStateRef = useRef(roomProgram.state);
  const {
    clients,
    socketClient,
    localClientId,
    presenceActive,
    presenceEpoch,
    roomStatus,
    retryRoom,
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
  const roomSync = useRoomSync({
    roomId: spaceId,
    socket: socketClient,
    program: roomProgram,
    canEdit: canEdit && !studio.active,
    presenceActive,
  });
  const handlePublish = useCallback(async () => {
    if (!spaceIdNumber || studio.active) return;
    if (!presenceActive || !canEdit || roomSync.status !== "saved") {
      setPublishState({ status: "error", message: "Wait for your room edits to be saved before publishing." });
      return;
    }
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
          serverRevision: roomSync.revision,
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
  }, [spaceIdNumber, updateSpaceSettings, onChainSpace.space?.spaceConfigUri, studio.active,
      presenceActive, canEdit, roomSync.status, roomSync.revision]);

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
    roomId: spaceId,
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
    !experience.active && !gameplayBlocked && !(mobileUi ? chatOpen : chatTyping) && !roomDesignerOpen;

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

  const spaceStatusBar =
    !studio.active && activeScene === "space" && spaceId ? (
      <SpaceStatusBar
        spaceId={spaceId}
        space={onChainSpace.space}
        minted={onChainSpace.minted}
        authState={authState}
        roomStatus={roomStatus}
        onRetryRoom={retryRoom}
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
        <RoomSyncNotice sync={roomSync} />
        {!experience.active && <Header activeScene={activeScene} onSceneChange={handleSceneChange} studioPreview={studio.active} />}
        <StudioAvatarStatus studio={studio} inSpace={activeScene === "space"} />
        {!experience.active && !studio.active && !ekzaState.account && <PurchasedAvatarPanel passport={passport} />}

        {activeScene === "space" && spaceId && <SceneProgress phase={scene.phase} />}
        <SceneErrorBoundary key={spaceId} onFailed={() => scene.report("error")} studioReturnUrl={studio.active ? resolveStudioReturnUrl(import.meta.env.VITE_STUDIO_URL) : undefined}>
        <Suspense fallback={null}>
          {activeScene === "space" && (
            <SpaceScene
              reportScene={scene.report}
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

        {!experience.active && mobileUi && !chatOpen && !roomDesignerOpen && !gameplayBlocked && (
          <MobileControls
            controlsEnabled={controlsEnabled}
            chatOpen={chatOpen}
            onOpenChat={() => setChatOpen(true)}
            onFocusChatInput={() => chatInputRef.current?.focus()}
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
            <Suspense fallback={<div role="status" className="fixed right-4 top-20 text-white">Loading builder…</div>}>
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
            </Suspense>
          )}
      </>
    </EngineInputProvider>
  );
}
