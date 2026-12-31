import { studentPlace } from "./theatre/places";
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
      <OrbitFinish.Provider value={room === "chess" ? "#897b64" : room === "math" ? "#baa17d" : null}>
        <World room={room} session={session} avatar={avatar} />
        {room === "chess" && <Visitors match={match(session)} avatar={avatar} />}
        {room === "math" &&
          !focus &&
          (!xr ? [undefined, ...others] : others)
            .slice(0, 12)
            .map((id, i) => <Seat key={id ?? "self"} id={id} {...studentPlace(i)} size={0.88} />)}
      </OrbitFinish.Provider>
    </SeatContext.Provider>
  );
}
