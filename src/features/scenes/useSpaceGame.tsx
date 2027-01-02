import { courses as kidsCourses } from "../kids/courses";
import { KidsSession, kidsRoute } from "../kids/session";
import { omoba } from "../game-portals/portal";
import { Terrace, lifeRoom } from "../life/shared";
import { Life } from "../life/session";
import { Garden } from "../garden/session";
import {Education} from "../teachers/education";
import {Facility} from "../compute-room/session";
import { tr } from "../../i18n";
import { lazy, useEffect, useMemo, useLayoutEffect } from "react";
import type { RoomStatus } from "../realtime/roomPresence";
import type { PlayerPoseCallback } from "../realtime/useRealtimeMovementPublisher";
import { parseGame } from "../arcade/catalog";
import { ArcadeSession } from "../arcade/session";
import { homeRoute } from "../my-space/model";
import { parsePlanet } from "../planets/model";
import { PlanetSession } from "../planets/session";
import { gameRoute } from "../game-portals/route";
import { ForestSession } from "../mushroom-forest/session";
import { courses, startCourse } from "../sky-trail/courses";

import { Academy, academyRoom } from "../academy/session";

import { Classroom } from "../teachers/session";
const GamePortal = lazy(() => import("../game-portals/GamePortal"));
const TerraceWorld = lazy(() => import("../life/TerraceWorld"));
const TerraceHud = lazy(() => import("../life/TerraceHud"));
const LifeWorld = lazy(() => import("../life/World"));
const LifeHud = lazy(() => import("../life/Hud"));
const GardenWorld = lazy(() => import("../garden/World"));
const GardenHud = lazy(() => import("../garden/Hud"));
const ComputeWorld=lazy(()=>import("../compute-room/World"));
const ComputeHud=lazy(()=>import("../compute-room/Hud"));
const TeacherPanel = lazy(() => import("../teachers/Panel"));
const Agora = lazy(() => import("../teachers/Agora"));
const AcademyHud = lazy(() => import("../academy/Hud"));
const AcademyWorld = lazy(() => import("../academy/OnlineWorld"));
const HomeEntrance = lazy(() => import("../my-space/HomeEntrance"));
const PlanetHud = lazy(() => import("../planets/Hud"));
const PlanetWorld = lazy(() => import("../planets/World"));
const ArcadeWorld = lazy(() => import("../arcade/ArcadeWorld"));
const ArcadeHud = lazy(() => import("../arcade/ArcadeHud"));
const TrailWorld = lazy(() => import("../sky-trail/TrailWorld"));
const CourseHud = lazy(() => import("../sky-trail/CourseHud"));
const PublishedGame = lazy(() => import("../game-portals/PublishedGame"));
const KidsWorld = lazy(() => import("../kids/World"));
const KidsHud = lazy(() => import("../kids/Hud"));
const ForestWorld = lazy(() => import("../mushroom-forest/ForestWorld"));
const ForestHud = lazy(() => import("../mushroom-forest/ForestHud"));

type Props = {
  accountId?:string;
  room?: string;
  hash: string;
  duelKey?: string;
  go: (hash: string) => void;
  avatar: string;
  nickname: string;
  avatarHeightScale?: number;
  strictAvatar: boolean;
  enabled: boolean;
};

export type GamePresence = { status: RoomStatus; players: number; retry: () => void };

// The host mounts one HUD and one world from the same session. A game
// never needs to import another game's rules or control the room socket.
export function useSpaceGame({ accountId, room, hash, go, duelKey, nickname, ...player }: Props) {
  const planetId = room === "1" ? parsePlanet(hash) : undefined;
  const home = room === "1" && import.meta.env.MODE !== "guest" ? homeRoute(hash) : undefined;
  const friend = home?.kind === "friend";
  const invite = home?.kind === "visit" || (friend && accountId) ? home.invite : undefined;
  const planet = useMemo(() => {
    if (invite) return new PlanetSession(1, invite, friend);
    return planetId !== undefined ? new PlanetSession(planetId) : null;
  }, [planetId, invite, friend]);
  const id = parseGame(hash, room);
  const arcade = useMemo(() => (id ? new ArcadeSession(id) : null), [id]);
  useEffect(() => {
    if (!arcade) return;
    void arcade.load();
    return () => arcade.cancel();
  }, [arcade]);

  const multiplayerLife = room === "1" && hash === "#life" && import.meta.env.MODE !== "guest";
  const terrace = useMemo(() => multiplayerLife ? new Terrace() : null, [multiplayerLife]);
  const lifeOpen = room === "1" && (hash === "#life-solo" || (!multiplayerLife && hash === "#life"));
  const life = useMemo(() => lifeOpen ? new Life() : null, [lifeOpen]);
  const kids = kidsRoute(hash, room);
  const onIsland = kids !== undefined;
  const island = useMemo(() => onIsland ? new KidsSession() : null, [onIsland]);
  const release = room === "1" ? gameRoute(hash) : null;
  const forestOpen = room === "1" && hash === "#forest";
  const forest = useMemo(() => (forestOpen ? new ForestSession() : null), [forestOpen]);
  const course = room === "1" ? courses.find((c) => c.hash === hash) : undefined;
  const trail = useMemo(() => course && room ? startCourse(course, room) : null, [room, course]);

  const controls = { leave: () => go(""), enabled: player.enabled };
  const publication = /^#garden=([a-f0-9]{32})$/.exec(hash)?.[1];
  const inGarden = room === "1" && (hash === "#garden" || hash === "#kepos" || !!publication);
  const pool = useMemo(() => inGarden ? new Education("garden") : null, [inGarden]);
  const garden = useMemo(
    () => pool ? new Garden(accountId ? "member:" + accountId : "guest", pool, go) : null,
    [pool, accountId, go],
  );
  useEffect(() => garden?.start(), [garden]);
  useEffect(() => garden?.visit(publication), [garden, publication]);
  const guide = room === "1" && hash === "#compute-guide";
  const compute = room === "1" && (hash === "#compute" || guide);
  const contributor = useMemo(() => guide ? new Education("agora") : null, [guide]);
  const facility = useMemo(() => compute ? new Facility() : null, [compute]);
  useEffect(() => facility?.connect(), [facility]);
  const studio = academyRoom(room, hash);
  const topic = room === "1" && hash === "#agora" ? "agora" : studio === "math" || studio === "piano" ? studio : null;
  const teacher = useMemo(() => topic ? new Classroom(topic) : null, [topic]);
  const inAcademy = !!studio;
  const academy = useMemo(() => {
    if (!inAcademy) return null;
    const instance = new Academy();
    instance.partyKey = duelKey;
    return instance;
  }, [inAcademy, duelKey]);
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
  if (island && kids) {
    const returnGate = "Kids" as const;
    if (kids === "hub") return {
      key: "kids", returnGate,
      hud: () => <KidsHud session={island} go={go} enabled={player.enabled} />,
      world: <KidsWorld session={island} {...player} />,
    };
    // Unmount the 3D canvas and controller while a full-screen exercise is active.
    const leave = () => go("#kids");

    return {
      key: hash, returnGate, external: true,
      hud: (_presence: GamePresence, report: (phase: "ready" | "loading") => void) =>
        <PublishedGame key={hash} report={report} nickname="" leave={leave}
          route={{ id: typeof kids === "object" ? kids.app : kidsCourses[kids].id }}
          childPortal={{ back: tr("В Ekza Kids") }} />,
      world: null,
    };
  }
  if (room === "1" && hash === "#omoba" && import.meta.env.MODE !== "guest") return {
    key: omoba.id, returnGate: omoba.returnGate, external: true,
    hud: (_presence: GamePresence, report: (phase: "ready" | "loading") => void) =>
      <GamePortal report={report} game={omoba} avatar={player.avatar} nickname={nickname} leave={controls.leave}/>,
    world: null,
  };
  if (terrace) return {
    key: "terrace", terrace, arrive: terrace.arrive, presenceId: lifeRoom, returnGate: "Math" as const,
    hud: (presence:GamePresence) => <TerraceHud life={terrace} {...controls} presence={presence} solo={() => go("#life-solo")}/>,
    world: (onMovement:PlayerPoseCallback) => <TerraceWorld life={terrace} {...player} nickname={nickname} onMovement={onMovement}/>,
  };
  if (life) return {
    key: "life", returnGate: "Math" as const,
    hud: () => <LifeHud life={life} {...controls} leave={() => go(import.meta.env.MODE === "guest" ? "" : "#life")}/>,
    world: <LifeWorld life={life} enabled={player.enabled}/>,
  };
  if (garden) return {
    key:"garden", returnGate:"Isles" as const, contributor:garden.pool, presenceId:"1/academy/garden",
    hud: (presence:GamePresence) => <GardenHud nickname={nickname} key={(accountId || "")+(publication || "")} garden={garden} {...controls} players={presence.players}/>,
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
      returnGate: ({ math: "Math", radar: "Reef", duel: "Math", chess: "Chess", museum: "Chess", piano: "Piano" } as const)[studio],
      hud: () => <><AcademyHud session={academy} room={studio} {...controls} teacherButton={teacher &&
        <button aria-label={tr("Виртуальный учитель")} title={tr("Виртуальный учитель")} onClick={() => teacher.open()}>AI</button>} />
        {teacher && <TeacherPanel key={teacher.topic} teacher={teacher} {...controls}/>}</>,
      world: <AcademyWorld session={academy} room={studio} avatar={player.avatar} club={hash === "#club"} />,
    };
  if (home && !invite) return {
    key: "my-space", external: true,
    hud: (_presence: GamePresence, report: (phase: "ready" | "loading") => void) =>
      <HomeEntrance friend={friend} invalid={home.kind === "invalid"} go={go} report={report} />,
    world: null,
  };
  if (planet) {
    return {
      key: hash,
      planet,
      presenceId: invite ? (friend ? "1/visit/" : "1/home/") + invite : planet.id ? "1/planet/" + planet.id : undefined,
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
  if (release) return {
    key: release.id,
    external: true,
    returnGate: release.id === "nightshift" ? "Nightshift" as const : undefined,
    hud: (_presence: GamePresence, report: (phase: "ready" | "loading") => void) =>
      <PublishedGame key={hash} report={report} route={release} nickname={nickname} openBirds={() => go("#birds")}
        leave={() => go(release.id === "nightshift" ? "" : "#games")} />,
    world: null,
  };
  if (forest)
    return {
      key: "forest",
      returnGate: "Forest" as const,
      hud: () => <ForestHud session={forest} {...controls} run={() => go("#run=pines")} />,
      world: <ForestWorld session={forest} leave={controls.leave} {...player} />,
    };
  if (trail && course)
    return {
      key: course.hash,
      hud: () => <CourseHud name={course.name} session={trail} {...controls} />,
      world: <TrailWorld key={room} session={trail} {...player} />,
    };
  return null;
}
