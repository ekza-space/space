import { Suspense, lazy, useEffect, useState } from "react";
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
import type {
  RouteContext,
  SceneId,
  SelectedSlot,
} from "../world/types";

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
  const [activeScene, setActiveScene] = useSceneSelection("space") as [
    SceneId,
    (scene: SceneId) => void,
  ];
  const [selectedSlot, setSelectedSlot] = useState<SelectedSlot | null>(null);
  const [cubeInputValue, setCubeInputValue] = useState("");
  const [visibleLayerCount, setVisibleLayerCount] = useState(1);
  const [cubeLayoutMode, setCubeLayoutMode] = useState<"surface" | "plane">(
    "surface"
  );
  const mobileUi = useIsMobileUi();
  const navigate = useNavigate();
  const params = useParams();
  const { charName, charPath } = useUserProfile();
  const spaceId =
    routeContext?.type === "space"
      ? routeContext.id ?? params.spaceId ?? "1"
      : undefined;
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

  const controlsEnabled = !chatTyping && !(mobileUi && chatOpen);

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
      </>
    </VirtualControlsProvider>
  );
}
