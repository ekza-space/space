import { createContext, useContext } from "react";

export const PlayerLinks = createContext<((id: string) => void) | null>(null);

export function PlayerNameLink({ id, name }: { id?: string; name: string }) {
  const open = useContext(PlayerLinks);
  if (!id || !open) return <bdi>{name}</bdi>;
  return (
    <button className="player-link" type="button" aria-haspopup="dialog" onClick={() => open(id)}>
      <bdi>{name}</bdi>
    </button>
  );
}
