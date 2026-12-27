import { useEffect, useSyncExternalStore, useMemo } from "react";
import { SeatContext, type SeatProps } from "./Seats";
import { OrbitFinish } from "../avatar/OrbitFinish";
import { Visitors } from "./chess/Visitors";
import { match } from "./chess/match";
import type { Academy, Room } from "./session";
import World from "./World";
import { Occupant } from "./Occupant";

type Props = { session: Academy; room: Room; avatar: string; club: boolean };
export default function OnlineWorld({ session, room, avatar, club }: Props) {
  const { roster, focus, xr } = useSyncExternalStore(session.subscribe, session.snapshot);
  const connect = !!session.connectClub;
  useEffect(() => {
    if (club && connect && match(session).snapshot().view === "study") match(session).enter();
  }, [club, connect, session]);
  const Seat = useMemo(
    () =>
      function Guest(props: SeatProps) {
        return <Occupant {...props} avatar={avatar} session={session} />;
      },
    [session, avatar],
  );
  const others = Object.keys(roster?.peers ?? {})
    .filter((id) => id !== roster?.id)
    .sort();
  return (
    <SeatContext.Provider value={Seat}>
      <OrbitFinish.Provider value={room === "chess" ? "#897b64" : null}>
        <World room={room} session={session} avatar={avatar} />
        {room === "chess" && <Visitors match={match(session)} avatar={avatar} />}
      </OrbitFinish.Provider>
      {room === "math" && !focus && (
        <>
          {(!xr ? [undefined, ...others] : others).slice(0, 12).map((id, i) => {
            const col = i % 4,
              row = Math.floor(i / 4);
            const x = (col % 2 === 0 ? -1 : 1) * (col < 2 ? 1.021 : 1.881);
            return (
              <Seat
                key={id ?? "self"}
                id={id}
                at={[x, 0.44, 2.56 + row * 1.58]}
                yaw={-x * 0.064}
                size={0.88}
              />
            );
          })}
        </>
      )}
    </SeatContext.Provider>
  );
}
