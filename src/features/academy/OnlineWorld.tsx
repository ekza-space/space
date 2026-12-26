import { useEffect, useSyncExternalStore, useMemo } from "react";
import { SeatContext, type SeatProps } from "./Seats";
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
      <World room={room} session={session} avatar={avatar} />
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
      {room === "piano" &&
        !focus &&
        others.slice(0, 6).map((id, i) => {
          const x = (i % 2 === 0 ? 1.59 : -2.42) + (i % 2 === 0 ? 1 : -1) * Math.floor(i / 2) * 0.99;
          const z = (i % 2 === 0 ? -0.63 : 1.55) + Math.floor(i / 2) * 0.75;
          return (
            <Seat key={id} id={id} at={[x, 0, z]} yaw={Math.atan2(x, z - 0.6)} size={0.91} standing label />
          );
        })}
    </SeatContext.Provider>
  );
}
