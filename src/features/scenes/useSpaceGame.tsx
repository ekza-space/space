import { Garden } from "../garden/session";
import {Education} from "../teachers/education";
import {Facility} from "../compute-room/session";
import { tr } from "../../i18n";
import { lazy, useEffect, useMemo, useLayoutEffect, useSyncExternalStore } from "react";
import type { RoomStatus } from "../realtime/roomPresence";
import type { PlayerPoseCallback } from "../realtime/useRealtimeMovementPublisher";
import { parseGame } from "../arcade/catalog";
import { ArcadeSession } from "../arcade/session";
import { parsePlanet } from "../planets/model";
import { PlanetSession } from "../planets/session";
import { nightInvite } from "../multiplayer/invite";
import { Nightshift } from "../nightshift/session";
import { ForestSession } from "../mushroom-forest/session";
import { parseWorld, PERSONAL_CANVAS, SANDBOX, WorldSession } from "../orbit-isles/session";
import { courses, startCourse } from "../sky-trail/courses";
import { TrailSession } from "../sky-trail/session";

import { Academy, academyRoom } from "../academy/session";

import { Classroom } from "../teachers/session";
const GardenWorld = lazy(() => import("../garden/World"));
const GardenHud = lazy(() => import("../garden/Hud"));
const ComputeWorld=lazy(()=>import("../compute-room/World"));
const ComputeHud=lazy(()=>import("../compute-room/Hud"));
const TeacherPanel = lazy(() => import("../teachers/Panel"));
const Agora = lazy(() => import("../teachers/Agora"));
const AcademyHud = lazy(() => import("../academy/Hud"));
const AcademyWorld = lazy(() => import("../academy/OnlineWorld"));
const PlanetHud = lazy(() => import("../planets/Hud"));
const PlanetWorld = lazy(() => import("../planets/World"));
const ArcadeWorld = lazy(() => import("../arcade/ArcadeWorld"));
const ArcadeHud = lazy(() => import("../arcade/ArcadeHud"));
const TrailWorld = lazy(() => import("../sky-trail/TrailWorld"));
const TrailHud = lazy(() => import("../sky-trail/TrailHud"));
const CourseHud = lazy(() => import("../sky-trail/CourseHud"));
const NightWorld = lazy(() => import("../nightshift/NightWorld"));
const NightHud = lazy(() => import("../nightshift/NightHud"));
const ForestWorld = lazy(() => import("../mushroom-forest/ForestWorld"));
const ForestHud = lazy(() => import("../mushroom-forest/ForestHud"));
const IslesHud = lazy(() => import("../orbit-isles/Hud"));
const IslesWorld = lazy(() => import("../orbit-isles/World"));

type Props = {
  accountId?:string;
  room?: string;
  hash: string;
  go: (hash: string) => void;
  avatar: string;
  nickname: string;
  avatarHeightScale?: number;
  strictAvatar: boolean;
  enabled: boolean;
};

const noSession = () => () => {};
export type GamePresence = { status: RoomStatus; players: number; retry: () => void };

// The host mounts one HUD and one world from the same session. A game
// never needs to import another game's rules or control the room socket.
export function useSpaceGame({ accountId, room, hash, go, nickname, ...player }: Props) {
  const planetId = room === "1" ? parsePlanet(hash) : undefined;
  const planet = useMemo(() => planetId !== undefined ? new PlanetSession(planetId) : null, [planetId]);
  const id = parseGame(hash, room);
  const arcade = useMemo(() => (id ? new ArcadeSession(id) : null), [id]);
  useEffect(() => {
    if (!arcade) return;
    void arcade.load();
    return () => arcade.cancel();
  }, [arcade]);

  const nightOpen = room === "1" && (hash === "#nightshift" || !!nightInvite(hash));
  const night = useMemo(() => nightOpen ? new Nightshift() : null, [nightOpen]);
  const forestOpen = room === "1" && hash === "#forest";
  const forest = useMemo(() => (forestOpen ? new ForestSession() : null), [forestOpen]);
  const route = room ? parseWorld(hash) : null;
  const slot = route?.slot;
  const publicSandbox = room === "1" && hash === SANDBOX;
  const isles = useMemo(() => (room && slot ? new WorldSession(slot, publicSandbox) : null), [room, slot, publicSandbox]);
  // Opening a copy removes its token from the URL after loading. Stay solo
  // until the player explicitly returns to their own world.
  const preview = useSyncExternalStore(isles?.subscribe ?? noSession, () => !!isles?.snapshot().shared);
  const trailOpen = hash === "#build" || hash.startsWith("#trail=");
  const course = room === "1" ? courses.find((c) => c.hash === hash) : undefined;
  const trail = useMemo(
    () => (!room ? null : course ? startCourse(course, room) : trailOpen ? new TrailSession(room) : null),
    [room, course, trailOpen],
  );
  useLayoutEffect(() => {
    if (!trail || !hash.startsWith("#trail=") || hash.startsWith("#trail=live-")) return;
    trail.preview(hash.slice(7));
    go("#build");
  }, [hash, trail, go]);

  const controls = { leave: () => go(""), enabled: player.enabled };
  const publication = /^#garden=([a-f0-9]{32})$/.exec(hash)?.[1];
  const inGarden = room === "1" && (hash === "#garden" || hash === "#kepos" || !!publication);
  const pool = useMemo(() => inGarden ? new Education("garden") : null, [inGarden]);
  const garden = useMemo(() => pool ? new Garden(accountId ? "member:"+accountId : "guest",pool,publication,go) : null,[pool,accountId,publication,go]);
  useEffect(() => garden?.start(), [garden]);
  const guide = room === "1" && hash === "#compute-guide";
  const compute = room === "1" && (hash === "#compute" || guide);
  const contributor = useMemo(() => guide ? new Education("agora") : null, [guide]);
  const facility = useMemo(() => compute ? new Facility() : null, [compute]);
  useEffect(() => facility?.connect(), [facility]);
  const studio = academyRoom(room, hash);
  const topic = room === "1" && hash === "#agora" ? "agora" : studio === "math" || studio === "piano" ? studio : null;
  const teacher = useMemo(() => topic ? new Classroom(topic) : null, [topic]);
  const inAcademy = !!studio;
  const academy = useMemo(() => inAcademy ? new Academy() : null, [inAcademy]);
  useLayoutEffect(() => {
    if (academy) {
      academy.go = go;
      academy.nickname = nickname || "";
    }
  }, [academy, go, nickname]);
  useEffect(() => () => {
    academy?.chess?.library?.close();
    if (academy?.chess) academy.chess.library = undefined;
  }, [academy]);
  if (garden) return {
    key:"garden", contributor:garden.pool, presenceId:"1/academy/garden",
    hud: (presence:GamePresence) => <GardenHud key={(accountId || "")+(publication || "")} garden={garden} {...controls} players={presence.players}/>,
    world: (onMovement: PlayerPoseCallback) => <GardenWorld garden={garden} {...player} nickname={nickname} onMovement={onMovement}/>,
  };
  if (facility) return {
    key:"compute", contributor, presenceId:"1/academy/compute",
    hud: () => <ComputeHud facility={facility} {...controls} contribute={()=>go("#agora")} guide={contributor} closeGuide={()=>go("#compute")}/>,
    world: (onMovement: PlayerPoseCallback) => <ComputeWorld facility={facility} {...controls} enabled={controls.enabled && !guide} onMovement={onMovement}/>,
  };
  if (teacher?.topic === "agora") return {
    key: "agora", teacher, presenceId: "1/academy/agora", returnGate:"Agora" as const,
    hud: (presence:GamePresence) => <TeacherPanel teacher={teacher} {...controls} players={presence.players}/>,
    world: (onMovement: PlayerPoseCallback) => <Agora teacher={teacher} {...player} nickname={nickname} onMovement={onMovement}/>,
  };
  if (academy && studio)
    return {
      key: "academy", teacher,
      academy,
      presenceId: import.meta.env.MODE === "guest" ? undefined : "1/academy/" + (studio === "radar" || studio === "duel" ? "math" : studio),
      returnGate: ({ math: "Math", radar: "Math", duel: "Math", chess: "Chess", museum: "Chess", piano: "Piano" } as const)[studio],
      hud: () => <><AcademyHud session={academy} room={studio} {...controls} teacherButton={teacher &&
        <button aria-label={tr("Виртуальный учитель")} title={tr("Виртуальный учитель")} onClick={() => teacher.open()}>AI</button>} />
        {teacher && <TeacherPanel key={teacher.topic} teacher={teacher} {...controls}/>}</>,
      world: <AcademyWorld session={academy} room={studio} avatar={player.avatar} club={hash === "#club"} />,
    };
  if (planet) {
    return {
      key: hash,
      planet,
      presenceId: planet.id ? "1/planet/" + planet.id : undefined,
      arrive: planet.arrive,
      hud: (presence: GamePresence) => (
        <PlanetHud key={hash} session={planet} go={go} presence={presence} enabled={player.enabled} />
      ),
      world: (onMovement: PlayerPoseCallback) => (
        <PlanetWorld key={hash} session={planet} nickname={nickname} onMovement={onMovement} {...player} />
      ),
    };
  }
  if (arcade)
    return {
      key: hash,
      hud: () => <ArcadeHud key={arcade.id} session={arcade} {...controls} library={() => go("#games")} />,
      world: <ArcadeWorld key={arcade.id} session={arcade} {...player} />,
    };
  if (night)
    return {
      key: "nightshift",
      returnGate: "Nightshift" as const,
      hud: () => <NightHud key={hash} session={night} nickname={nickname} hash={hash} {...controls} />,
      world: <NightWorld session={night} enabled={player.enabled} />,
    };
  if (forest)
    return {
      key: "forest",
      returnGate: "Forest" as const,
      hud: () => <ForestHud session={forest} {...controls} run={() => go("#run=pines")} />,
      world: <ForestWorld session={forest} leave={controls.leave} {...player} />,
    };
  if (isles) {
    const key = publicSandbox ? "sandbox" : "world/" + isles.slot;
    const presenceId = preview || route?.link || hash === PERSONAL_CANVAS ? undefined : room + "/world/" + isles.slot;
    return {
      key,
      returnGate: room === "1" ? "Isles" as const : undefined,
      sandbox: publicSandbox ? isles : undefined,
      presenceId,
      arrive: isles.arrive,
      hud: (presence: GamePresence) => <IslesHud key={key} session={isles} presence={presence} {...controls} />,
      world: (onMovement: PlayerPoseCallback) => (
        <IslesWorld key={key} session={isles} nickname={presenceId ? nickname : ""} onMovement={onMovement} {...player} />
      ),
    };
  }
  if (trail)
    return {
      key: course?.hash ?? "trail/" + room,
      hud: () => course ? (
        <CourseHud name={course.name} session={trail} {...controls} />
      ) : (
        <TrailHud key={room} session={trail} {...controls} />
      ),
      world: <TrailWorld key={room} session={trail} {...player} />,
    };
  return null;
}
