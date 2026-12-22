import { Suspense, lazy, useCallback, useEffect, useLayoutEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import Header from "./header";
import { ForestSession } from "../features/mushroom-forest/session";
import { TrailSession } from "../features/sky-trail/session";
import { courses, startCourse } from "../features/sky-trail/courses";
import { HallSession } from "../features/portal-hall/navigation";
import { Piece } from "../features/sky-trail/TrailIcons";
import { parseWorld, WorldSession, worldPath } from "../features/orbit-isles/session";
import { useSceneSelection } from "./SceneSelector";
import ChatPanel from "./ChatPanel";
import MobileControls from "./MobileControls";
import SpaceStatusBar from "./SpaceStatusBar";
import SceneErrorBoundary from "./SceneErrorBoundary";
import { ExperienceProvider, ExperienceStage, useExperience } from "../experiences/ExperienceHost";
import { EngineInputProvider } from "../engine/input";
import { useIsMobileUi } from "../utils/useIsMobileUi";
import { useWorldChat } from "../features/chat/useWorldChat";
import { ekza, useEkza } from "../features/ekza/store";
import { useUserProfile } from "../features/profile/useUserProfile";
import { StudioAvatarStatus } from "../features/profile/StudioAvatarStatus";
import AvatarPickerButton from "../features/avatar/AvatarPickerButton";
import { resolveStudioReturnUrl } from "../features/profile/studioAvatarPresentation";
import { useRealtimeSession } from "../features/realtime/useRealtimeSession";
import { SCENE_CONFIG } from "../features/scenes/sceneConfig";
import { useGameplayBlocked } from "../utils/useGameplayBlocked";
import { useScenePhase, SceneProgress } from "./scenes/useScenePhase";
import { useBuilderPanel, BuilderLoadNotice } from "../features/world-builder/BuilderLoader";
import { useRoomProgram } from "../features/world-builder/useRoomProgram";
import { ROOM_LOCATION_PRESETS } from "../features/world-builder/locationPresets";
import { useRoomSync, RoomSyncNotice } from "../features/world-builder/useRoomSync";
import {
  loadRoomBuilderSettings,
  loadRoomLocationPresets,
  saveRoomLocationPresets,
  saveRoomBuilderSettings,
} from "../features/world-builder/storage";
import { useSpace } from "../chain/space/useSpaceProgram";
import type { RoomTransformMode } from "../features/world-builder/types";
import type {
  RouteContext,
  SceneId,
  SelectedSlot,
} from "../world/types";

type EkzaProps = {
  routeContext?: RouteContext;
};

const TrailWorld = lazy(() => import("../features/sky-trail/TrailWorld"));
const TrailHud = lazy(() => import("../features/sky-trail/TrailHud"));
const CourseHud = lazy(() => import("../features/sky-trail/CourseHud"));
const ForestWorld = lazy(() => import("../features/mushroom-forest/ForestWorld"));
const ForestHud = lazy(() => import("../features/mushroom-forest/ForestHud"));
const HallHud = lazy(() => import("../features/portal-hall/HallHud"));
const IslesHud = lazy(() => import("../features/orbit-isles/Hud"));
const IslesWorld = lazy(() => import("../features/orbit-isles/World"));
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
  const { search, pathname, hash, state } = useLocation();
  const spaceId =
    routeContext?.type === "space"
      ? routeContext.id ?? params.spaceId ?? "1"
      : undefined;
  const inSpace = activeScene === "space" && !studio.active && !experience.active;
  const trailOpen = inSpace && (hash === "#build" || hash.startsWith("#trail="));
  const course = inSpace && spaceId === "1" ? courses.find(c => c.hash === hash) : undefined;
  const trail = useMemo(() => !spaceId ? null : course ? startCourse(course, spaceId)
    : trailOpen ? new TrailSession(spaceId) : null, [trailOpen, spaceId, course]);
  useLayoutEffect(() => {
    if (!trail || !hash.startsWith("#trail=") || hash.startsWith("#trail=live-")) return;
    trail.preview(hash.slice(7));
    // Consume a shared copy once. Reloading after a remix restores the new draft.
    navigate({ pathname, search, hash: "#build" }, { replace: true });
  }, [trail, pathname, search, hash, navigate]);
  const strictAvatar = studio.active || Boolean(ekzaState.selected) || Boolean(passport.selected);
  const slot = inSpace ? parseWorld(hash)?.slot : undefined;
  const isles = useMemo(() => slot ? new WorldSession(slot) : null, [slot]);
  const inForest = inSpace && spaceId === "1" && hash === "#forest";
  const forest = useMemo(() => inForest ? new ForestSession() : null, [inForest]);
  const showRoom = !experience.active && !trail && !isles && !forest;
  const scene = useScenePhase(activeScene === "space" ? spaceId : undefined);
  const gameplayBlocked = useGameplayBlocked();
  const spaceIdNumber = spaceId ? Number(spaceId) : null;
  const onChainSpace = useSpace(
    !studio.active && spaceIdNumber && Number.isInteger(spaceIdNumber) && spaceIdNumber > 0
      ? spaceIdNumber
      : null
  );
  // A temporary display name for other guests and chat. Never use an
  // account, wallet, socket id or persistent browser id for the suffix.
  const [guest] = useState(() => "Guest " + (1000 + Math.floor(Math.random() * 9000)));
  const nickname = charName.trim() || (spaceId === "1" ? guest : "Unknown");
  const roomProgram = useRoomProgram(spaceId, { undoSteps: undoLimit });
  const [roomDesignerRequested, setRoomDesignerRequested] = useState(false);
  const [avatarLoading, setAvatarLoading] = useState(false);
  const [roomTransformMode, setRoomTransformMode] =
    useState<RoomTransformMode>("translate");
  useLayoutEffect(() => {
    setRoomDesignerRequested(false);
    setRoomTransformMode("translate");
  }, [spaceId]);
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
    nickname,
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
  // Keep the room builder usable as a local draft while developing without
  // the realtime server. Server sync still requires canEdit,
  // and import.meta.env.DEV is compiled to false in production builds.
  const canUseRoomDesigner = !studio.active && (canEdit || import.meta.env.DEV);
  const roomDesignerOpen = roomDesignerRequested && showRoom && canUseRoomDesigner && activeScene === "space";
  const { Panel: RoomDesignerPanel, failed: builderFailed } = useBuilderPanel(roomDesignerOpen);
  const editingRoom = roomDesignerOpen && !!RoomDesignerPanel;
  const {
    chatBubbles,
    chatFailure,
    sending,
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
    charName: nickname,
    clients,
    enabled: presenceActive,
    roomId: spaceId,
  });

  const sceneConfig = SCENE_CONFIG[activeScene] || SCENE_CONFIG.space;

  const openRoomDesigner = useCallback(() => {
    chatInputRef.current?.blur();
    setChatTyping(false);
    setChatOpen(false);
    setRoomDesignerRequested(true);
  }, [chatInputRef, setChatOpen, setChatTyping]);
  const openTrail = () => {
    chatInputRef.current?.blur();
    setChatTyping(false);
    setChatOpen(false);
    navigate({ pathname, search, hash: "#build" }, { replace: true });
  };
  const closeTrail = () => navigate({ pathname, search }, { replace: true, state });
  const canStartTrail = inSpace && spaceId && showRoom && !roomDesignerOpen && !gameplayBlocked && !chatOpen;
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
    if (roomDesignerRequested && !roomDesignerOpen) setRoomDesignerRequested(false);
  }, [roomDesignerRequested, roomDesignerOpen]);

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

  const inHall = inSpace && showRoom && !roomDesignerOpen && spaceId === "1" &&
    roomProgram.roomId === spaceId && roomProgram.state.environmentId === "cosmic-grass" &&
    !roomProgram.state.objects.length;
  const hall = useMemo(() => new HallSession(), [inHall]);
  const hallView = useSyncExternalStore(hall.subscribe, hall.snapshot);
  const mapOpen = inHall && hallView.map;
  const controlsEnabled =
    showRoom && !mapOpen && !gameplayBlocked && !(mobileUi || inHall ? chatOpen : chatTyping) && !roomDesignerOpen;


  useEffect(() => {
    if (!editingRoom) return;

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
      if (!editingRoom || activeScene !== "space") return;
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
    editingRoom,
    roomProgram.duplicateObject,
    roomProgram.selectedObject?.id,
    roomProgram.canUndo,
    roomProgram.canRedo,
    roomProgram.undo,
    roomProgram.redo,
  ]);

  const roomDetails =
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
        placement={mobileUi && !inHall ? "mobile" : "stack"}
      />
    ) : null;

  const spaceStatusBar = inHall ? null : roomDetails;
  const chatPanel = (
    <ChatPanel
      open={chatOpen}
      onToggle={() => setChatOpen((prev) => !prev)}
      log={chatLog}
      input={chatInput}
      onInputChange={setChatInput}
      onSend={handleSendChat}
      chatFailure={chatFailure}
      sending={sending}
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
        {!trail && !isles && !forest && <RoomSyncNotice sync={roomSync} />}
        {canStartTrail && !inHall && (
          <button type="button" aria-label="Build a world" className="space-world-entry"
            onClick={() => navigate({pathname, search, hash: worldPath(1)}, {replace: true})}>
            <svg width="23" height="23" viewBox="0 0 28 28" aria-hidden="true">
              <path d="m2 12 12-6 12 6-12 6z" fill="#fff1bd"/>
              <path d="m2 12 12 6v8L2 20z" fill="#8d61cf"/><path d="m26 12-12 6v8l12-6z" fill="#cb96ff"/>
              <path d="m15 1 1.6 5 4.4 1.5L16.6 9 15 14l-1.6-5L9 7.5 13.4 6Z" fill="white"/>
            </svg>Build world
          </button>
        )}
        {canStartTrail && !inHall && (
          <button type="button" aria-label="Build a trail" onClick={openTrail}
            className="space-trail-entry fixed z-[8949] flex min-h-[44px] items-center gap-1.5 rounded-full border border-emerald-100/60 bg-[#86ffdc] px-3 text-xs font-extrabold text-[#102939] shadow-lg active:scale-95">
            <span className="[&_svg]:h-6 [&_svg]:w-6"><Piece tool="grass" /></span>
            Build trail
          </button>
        )}
        {inHall && <Suspense fallback={null}>
          <HallHud session={hall} enabled={canStartTrail === true} mobile={mobileUi}
            go={(to, room = "1") => navigate({ pathname: "/space/" + room, search: room === spaceId ? search : "", hash: to },
              { replace: true, state: room !== "1" ? { fromHall: true } : null })} />
        </Suspense>}
        {showRoom && spaceId && spaceId !== "1" && state?.fromHall && canStartTrail &&
          <button className="hall-return" onClick={() => navigate("/space/1", { replace: true })}>← Portal Hall</button>}
        {forest && <Suspense fallback={null}>
          <ForestHud session={forest} enabled={!gameplayBlocked} leave={closeTrail}
            run={() => navigate({ pathname, search, hash: "#run=pines" }, { replace: true })} />
        </Suspense>}
        {course && trail && <Suspense fallback={null}>
          <CourseHud name={course.name} session={trail} leave={closeTrail} enabled={!gameplayBlocked}/>
        </Suspense>}
        {!course && trail && <Suspense fallback={null}>
          <TrailHud key={spaceId} session={trail} leave={closeTrail} enabled={!gameplayBlocked} />
        </Suspense>}
        {isles && <Suspense fallback={null}>
          <IslesHud key={isles.slot} session={isles} leave={closeTrail} enabled={!gameplayBlocked}/>
        </Suspense>}
        {showRoom && !mapOpen && <Header hall={inHall} hallDetails={inHall ? roomDetails : undefined}
          online={inHall && presenceActive ? Object.keys(clients).length + 1 : 0} activeScene={activeScene} onSceneChange={handleSceneChange} studioPreview={studio.active} />}
        <StudioAvatarStatus studio={studio} inSpace={activeScene === "space"} />
        {showRoom && !mapOpen && !studio.active && <AvatarPickerButton hall={inHall} current={charPath} passport={ekzaState.account ? undefined : passport} />}

        {activeScene === "space" && spaceId && <SceneProgress phase={scene.phase} />}
        <SceneErrorBoundary resetKey={spaceId} onFailed={() => scene.report("error")} studioReturnUrl={studio.active ? resolveStudioReturnUrl(import.meta.env.VITE_STUDIO_URL) : undefined}>
        <Suspense fallback={null}>
          {activeScene === "space" && (
            <SpaceScene
              roomId={spaceId}
              hall={inHall ? hall : undefined}
              worldKey={forest ? "forest" : isles ? "world/" + isles.slot : course?.hash ?? (trail ? "trail/" + spaceId : "standalone")}
              workshop={experience.standalone && experience.instanceId && experience.releaseId
                ? <ExperienceStage instanceId={experience.instanceId} releaseId={experience.releaseId}/>
                : forest ? <ForestWorld session={forest} avatar={charPath} strictAvatar={strictAvatar}
                    avatarHeightScale={avatarHeightScale} enabled={!gameplayBlocked}/>
                : isles ? <IslesWorld key={"world-" + isles.slot} session={isles} avatar={charPath}
                strictAvatar={strictAvatar} avatarHeightScale={avatarHeightScale} enabled={!gameplayBlocked}/> :
                trail && <TrailWorld key={spaceId} session={trail} avatar={charPath} strictAvatar={strictAvatar}
                avatarHeightScale={avatarHeightScale} enabled={!gameplayBlocked} />}
              level={roomProgram.roomId === spaceId ? roomProgram.level : undefined}
              hasRoomSnapshot={roomSync.revision !== undefined}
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
              roomObjects={roomProgram.roomId === (spaceId ?? "default") ? roomProgram.state.objects : []}
              editingRoom={editingRoom}
              selectedRoomObjectId={editingRoom ? roomProgram.selectedObjectId : null}
              roomTransformMode={roomTransformMode}
              onSelectRoomObject={canUseRoomDesigner ? roomProgram.setSelectedObjectId : () => {}}
              onUpdateRoomObject={canUseRoomDesigner ? roomProgram.updateObject : () => {}}
              onTransformObjectCommitStart={roomProgram.beginObjectTransform}
              onTransformObjectCommit={roomProgram.commitTransform}
              onAvatarLoadingChange={setAvatarLoading}
              strictAvatar={strictAvatar}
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

        {showRoom && mobileUi && spaceStatusBar}

        {showRoom && avatarLoading && !studio.active && (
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

        {showRoom && !mapOpen && mobileUi && !chatOpen && !roomDesignerOpen && !gameplayBlocked && (
          <MobileControls
            key={spaceId}
            controlsEnabled={controlsEnabled}
            onOpenChat={() => setChatOpen(true)}
            onFocusChatInput={() => chatInputRef.current?.focus()}
          />
        )}

        {showRoom && !mapOpen && (mobileUi ? (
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

        {roomDesignerOpen && !RoomDesignerPanel && (
          <BuilderLoadNotice failed={builderFailed} onClose={() => setRoomDesignerRequested(false)} />
        )}
        {roomDesignerOpen && RoomDesignerPanel && (
          <RoomDesignerPanel
            persistenceMode={canEdit ? "server" : "local"}
            objects={roomProgram.state.objects}
            sync={roomSync}
            version={roomProgram.state.version}
            onSelectObject={roomProgram.setSelectedObjectId}
            selectedObject={roomProgram.selectedObject}
            environmentId={roomProgram.state.environmentId}
            transformMode={roomTransformMode}
            locationPresets={locationPresets}
            onAddObject={roomProgram.addObject}
            onAddModelUrl={roomProgram.addModelUrl}
            onAddExperience={roomProgram.addExperience}
            onDuplicateObject={roomProgram.duplicateObject}
            onClose={() => setRoomDesignerRequested(false)}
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
            onApplyPreset={roomProgram.applyPreset}
          />
        )}
      </>
    </EngineInputProvider>
  );
}
