import { useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useFrame } from "@react-three/fiber";
import { dispose, halo } from "../kit";
import { Group } from "three";
import { Character } from "../../../components/character";
import type { PlayerAnimationState } from "../../../engine/types";
import { PlayerLinks } from "../../profile/PlayerLinks";
import { useRealtimeMovementPublisher } from "../../realtime/useRealtimeMovementPublisher";
import { ORBIT_AVATAR } from "../../avatar/defaultAvatars";
import type { Match } from "./match";

// Kept in OnlineWorld so that the offline chess board never needs a socket or avatar loader.
export function Visitors({ match, avatar }: { match: Match; avatar: string }) {
  useSyncExternalStore(match.subscribe, match.snapshot);
  return match.walking ? <Walkers match={match} avatar={avatar} /> : null;
}

function Walkers({ match, avatar }: { match: Match; avatar: string }) {
  const { session, floor } = match;
  const { roster } = useSyncExternalStore(session.subscribe, session.snapshot);
  const local = useRef<Group>(null);
  const shade = useMemo(() => {
    const group = new Group();
    halo(group, [0, 0.002, 0], 1.65, 1.03, "#251d10", 0.81, true);
    return group;
  }, []);
  useEffect(() => () => dispose(shade), [shade]);
  const [motion, animate] = useState<PlayerAnimationState>("idle");
  const publish = useRealtimeMovementPublisher(roster?.online ? session.academySocket : undefined);
  const profile = useContext(PlayerLinks);
  const seated = new Set(match.snapshot().tables.flatMap((t) => [t.white?.id, t.black?.id]));
  const visitors = Object.entries(roster?.peers ?? {}).filter(([id]) => id !== roster?.id && !seated.has(id));
  const walkers = visitors.flatMap(([, peer]) =>
    peer.motion?.position.some((n) => n !== 0) ? [peer.motion] : [],
  );
  useFrame((_, dt) => {
    if (!match.walking || !local.current) return;
    const next = floor.step(dt, walkers);
    if (next !== motion) animate(next);
    local.current.position.set(floor.x, 0.026, floor.z);
    local.current.rotation.y = floor.yaw;
    match.proximity(floor.nearest());
    publish({ position: [floor.x, 0.026, floor.z], rotationY: floor.yaw, sprint: next === "run" });
  }, -1);
  return (
    <>
      <group ref={local} name="club-walker">
        <primitive object={shade} />
        <Character playerName="" animationState={motion} charPath={avatar} avatarScale={0.62} />
      </group>
      {visitors.map(([id, peer], i) => {
        const pos = peer.motion?.position;
        // Waiting clients and people in study mode have no walking pose yet.
        const moving = pos && pos.some((coordinate) => coordinate !== 0);
        return (
          <Character
            key={id}
            charPath={peer.avatar || ORBIT_AVATAR.url}
            isLocalPlayer={false}
            avatarScale={0.62}
            avatarHeightScale={peer.avatarHeightScale}
            position={moving ? pos : [(i % 2 ? 1 : -1) * (2.1 + (i % 5) * 0.51), 0.026, 2.1 + (i % 3)]}
            motion={moving ? peer.motion : undefined}
            rotationY={Math.PI}
            playerName={peer.nickname || ""}
            nameScale={0.17}
            onProfile={profile ? () => profile(id) : undefined}
          />
        );
      })}
    </>
  );
}
