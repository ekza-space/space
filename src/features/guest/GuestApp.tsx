import { tr } from "../../i18n";
import { type ComponentProps, Suspense, lazy, useCallback, useLayoutEffect, useMemo, useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import MobileControls from "../../components/MobileControls";
import SceneErrorBoundary from "../../components/SceneErrorBoundary";
import { SceneProgress, useScenePhase } from "../../components/scenes/useScenePhase";
import { EngineInputProvider } from "../../engine/input";
import { ExperienceProvider } from "../../experiences/ExperienceHost";
import { REALTIME_EVENTS, type RoomProgramSyncPayload } from "../../realtime/protocol";
import { useIsMobileUi } from "../../utils/useIsMobileUi";
import { DEFAULT_AVATARS, FALLBACK_DEFAULT_AVATAR } from "../avatar/defaultAvatars";
import { useRoomSession } from "../realtime/useRoomSession";
import { SCENE_CONFIG } from "../scenes/sceneConfig";
import { guestDestination, guestRooms } from "./rooms";
import { guestRoster, reviewedRoom } from "./policy";

const SpaceScene = lazy(() => import("../../components/scenes/SpaceScene"));
const rooms = guestRooms(import.meta.env.VITE_SPACE_GUEST_ROOMS ?? "");
const noop = () => {};
const control = "min-h-[44px] rounded-xl border border-white/20 bg-slate-950/90 font-semibold text-white";

// The native WebKit menu can ignore min-height while it draws its own arrow.
function Picker(props: ComponentProps<"select">) {
  return (
    <div className="relative">
      <select {...props} className={control + " block h-11 max-w-[45vw] appearance-none truncate pl-3 pr-8 text-base"} />
      <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2"
        className="pointer-events-none absolute right-2 top-1/2 h-4 w-4 -translate-y-1/2">
        <path d="m4 6 4 4 4-4" />
      </svg>
    </div>
  );
}

export default function GuestApp() {
  const { pathname, search, hash } = useLocation();
  if (!rooms.size) {
    return <main role="alert" className="p-8 text-white">{tr("Guest rooms are unavailable in this build.")}</main>;
  }
  const roomId = guestDestination(pathname, rooms);
  const path = "/space/" + roomId;
  if (pathname !== path || search || hash) return <Navigate to={path} replace />;
  return <GuestWorld roomId={roomId} />;
}

function GuestWorld({ roomId }: { roomId: string }) {
  const mobile = useIsMobileUi();
  const navigate = useNavigate();
  const [avatar, setAvatar] = useState(FALLBACK_DEFAULT_AVATAR);
  const [failedAvatar, setFailedAvatar] = useState<string>();
  const avatarReady = useCallback(() => {
    setFailedAvatar(undefined);
    if (!performance.getEntriesByName("ekza:avatar").length) performance.mark("ekza:avatar");
  }, []);
  const nickname = "Guest";
  const session = useRoomSession({
    spaceId: roomId, nickname, avatar: avatar.url, avatarHeightScale: avatar.heightScale,
  });
  const { socketClient, roomStatus, presenceActive } = session;
  const clients = useMemo(() => guestRoster(session.clients), [session.clients]);
  // Never restore editor storage or present an unapproved snapshot for one frame.
  const [review, setReview] = useState<{ id: string; room: ReturnType<typeof reviewedRoom> }>();
  useLayoutEffect(() => {
    setReview(undefined);
    if (!socketClient) return;
    const receive = (payload: RoomProgramSyncPayload) => {
      if (payload.roomId === roomId) setReview({ id: roomId, room: reviewedRoom(rooms, payload) });
    };
    socketClient.on(REALTIME_EVENTS.roomProgramState, receive);
    return () => { socketClient.off(REALTIME_EVENTS.roomProgramState, receive); };
  }, [roomId, socketClient]);
  const denied = roomStatus === "failed" && session.lastRoomError?.roomId === roomId &&
    ["invalid_room", "forbidden"].includes(session.lastRoomError.code);
  useLayoutEffect(() => {
    if (denied) setReview(undefined);
  }, [denied]);
  const room = denied ? null : review?.id === roomId ? review.room : undefined;
  const online = presenceActive && !!room;
  const retry = ["offline", "failed", "superseded"].includes(roomStatus);
  const unavailable = !room && (room === null || retry);
  const scene = useScenePhase(roomId, unavailable ? "unavailable" : room ? "available" : "waiting");
  const status = room === null ? tr("Room awaiting review") : online ? tr("Online")
    : retry ? tr("Offline") : tr("Connecting…");

  return (
    <EngineInputProvider>
      <ExperienceProvider scope={"guest/" + roomId}>
        {!unavailable && <SceneProgress phase={scene.phase} />}
        <SceneErrorBoundary resetKey={roomId} onFailed={() => scene.report("error")} studioReturnUrl={null}>
          <Suspense fallback={null}>
            <SpaceScene
              roomId={roomId}
              level={room?.level}
              hasRoomSnapshot={!!room}
              reportScene={room ? scene.report : undefined}
              sceneConfig={SCENE_CONFIG.space}
              charName={nickname}
              charPath={avatar.url}
              avatarHeightScale={avatar.heightScale}
              socketClient={socketClient}
              clients={online ? clients : {}}
              chatBubbles={{}}
              localClientId={session.localClientId}
              presenceActive={online}
              presenceEpoch={session.presenceEpoch}
              controlsEnabled={!!room}
              roomEnvironmentId={room?.state.environmentId ?? "studio-grid"}
              roomObjects={room?.state.objects ?? []}
              editingRoom={false}
              selectedRoomObjectId={null}
              roomTransformMode="translate"
              onSelectRoomObject={noop}
              onUpdateRoomObject={noop}
              onAvatarLoadingChange={noop}
              onAvatarReady={avatarReady}
              onAvatarRenderError={setFailedAvatar}
            />
          </Suspense>
        </SceneErrorBoundary>
        <header className="fixed left-[calc(env(safe-area-inset-left)+0.75rem)] right-[calc(env(safe-area-inset-right)+0.75rem)] top-[calc(env(safe-area-inset-top)+0.75rem)] z-[9000] flex flex-wrap items-center justify-between gap-2 text-white">
          <Picker aria-label={tr("Choose space")} value={roomId}
            onChange={event => navigate("/space/" + event.target.value)}>
            {Array.from(rooms.keys(), id => <option value={id} key={id}>{tr("Space #")}{id}</option>)}
          </Picker>
          <Picker aria-label={tr("Choose avatar")} value={avatar.id}
            onChange={event => setAvatar(DEFAULT_AVATARS.find(a => a.id === event.target.value) ?? FALLBACK_DEFAULT_AVATAR)}>
            {DEFAULT_AVATARS.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
          </Picker>
          <div role="status" className="flex w-full flex-wrap items-center gap-2 text-xs font-semibold">
            <span className="rounded-full bg-black/75 px-3 py-2">{status}</span>
            {failedAvatar === avatar.url && <span className="rounded-full bg-black/75 px-3 py-2">{tr("Using a backup avatar")}</span>}
            {retry && <button className={control + " px-3 text-sm"} onClick={session.retryRoom}>{tr("Reconnect")}</button>}
          </div>
        </header>
        {mobile && <MobileControls key={roomId} controlsEnabled={!!room} />}
      </ExperienceProvider>
    </EngineInputProvider>
  );
}
