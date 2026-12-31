import { createContext, useContext } from "react";

export const PlayerLinks = createContext<((id: string) => void) | null>(null);

export function PlayerNameLink({
  id,
  name,
  children,
}: {
  id?: string;
  name: string;
  children?: React.ReactNode;
}) {
  const open = useContext(PlayerLinks);
  if (!id || !open) return children ? null : <bdi>{name}</bdi>;
  return (
    <button
      className="player-link"
      title={children ? name : undefined}
      aria-label={children ? name : undefined}
      type="button"
      aria-haspopup="dialog"
      onClick={() => open(id)}
    >
      {children ?? <bdi>{name}</bdi>}
    </button>
  );
}
